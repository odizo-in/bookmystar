import { Request, Response, NextFunction } from 'express';
import { razorpayService } from '../integrations/payments/razorpay';
import { prisma } from '../config/prisma';
import { ENV } from '../config/env';
import { getMongoDb, ObjectId } from '../config/mongoDirect';
import { emailService } from '../integrations/notifications/email';

export class PaymentController {
  async verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { orderId, paymentId, signature } = req.body;

      const mongoDb = await getMongoDb();
      const paymentDoc = await mongoDb.collection('Payment').findOne({ orderId });
      if (!paymentDoc) {
        res.status(404).json({ success: false, message: 'Payment order not found.' });
        return;
      }

      const bookingDoc = await mongoDb.collection('Booking').findOne({ _id: paymentDoc.bookingId });
      if (!bookingDoc) {
        res.status(404).json({ success: false, message: 'Associated booking not found.' });
        return;
      }

      if (req.user?.role !== 'ADMIN' && bookingDoc.fanId?.toString() !== req.user?.profileId) {
        res.status(403).json({ success: false, message: 'Unauthorized to verify this payment.' });
        return;
      }

      const isDummyDevKey =
        ENV.NODE_ENV !== 'production' &&
        ENV.RAZORPAY.KEY_SECRET === 'rzp_secret_dummy_replace_with_actual' &&
        signature === 'dev_sandbox_verified';

      const isValid = isDummyDevKey || razorpayService.verifyPaymentSignature({
        orderId,
        paymentId,
        signature,
      });

      if (!isValid) {
        res.status(400).json({
          success: false,
          message: 'Payment verification failed: Invalid cryptographic signature.',
        });
        return;
      }

      const now = new Date();
      const alreadyPaid = paymentDoc.status === 'PAID';

      await mongoDb.collection('Payment').updateOne(
        { _id: paymentDoc._id },
        { $set: { paymentId, signature, status: 'PAID', updatedAt: now } }
      );

      await mongoDb.collection('Booking').updateOne(
        { _id: bookingDoc._id },
        { $set: { paymentStatus: 'PAID', transactionId: paymentId, updatedAt: now } }
      );

      if (!alreadyPaid) {
        await mongoDb.collection('FanProfile').updateOne(
          { _id: new ObjectId(bookingDoc.fanId) },
          { $inc: { totalSpent: bookingDoc.amount || 0, bookingsCount: 1 } }
        );
        await mongoDb.collection('CreatorWallet').updateOne(
          { creatorId: new ObjectId(bookingDoc.creatorId) },
          {
            $inc: {
              escrowBalance: bookingDoc.creatorEarnings || 0,
              totalEarned: bookingDoc.creatorEarnings || 0,
            },
          },
          { upsert: true }
        );

        // Non-blocking confirmation email
        try {
          const [fanProfile, creatorProfile] = await Promise.all([
            mongoDb.collection('FanProfile').findOne({ _id: new ObjectId(bookingDoc.fanId) }),
            mongoDb.collection('CreatorProfile').findOne({ _id: new ObjectId(bookingDoc.creatorId) }),
          ]);
          const fanUser = fanProfile?.userId
            ? await mongoDb.collection('User').findOne({ _id: new ObjectId(fanProfile.userId) })
            : null;
          if (fanUser?.email) {
            emailService.sendBookingConfirmation(
              fanUser.email,
              bookingDoc.bookingRef,
              creatorProfile?.name || 'Creator',
              bookingDoc.scheduledDate,
              bookingDoc.scheduledTime
            ).catch(() => {});
          }
        } catch {}
      }

      res.status(200).json({
        success: true,
        message: 'Payment verified successfully.',
        data: { ...paymentDoc, paymentId, status: 'PAID' },
      });
    } catch (error) {
      next(error);
    }
  }

  async getInvoice(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { bookingRef } = req.params;
      const invoice = await prisma.invoice.findFirst({
        where: { booking: { bookingRef } },
        include: {
          booking: true,
          fan: true,
          creator: true,
        },
      });

      if (!invoice) {
        res.status(404).json({ success: false, message: 'Invoice not found.' });
        return;
      }

      if (
        req.user?.role !== 'ADMIN' &&
        invoice.fanId !== req.user?.profileId &&
        invoice.creatorId !== req.user?.profileId
      ) {
        res.status(403).json({ success: false, message: 'Unauthorized to view this invoice.' });
        return;
      }

      res.status(200).json({ success: true, data: invoice });
    } catch (error) {
      next(error);
    }
  }

  async handleWebhook(req: Request, res: Response, next?: any): Promise<void> {
    try {
      const signature = req.headers['x-razorpay-signature'] as string;
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);

      const isValid = razorpayService.verifyWebhookSignature(rawBody, signature);
      if (!isValid) {
        res.status(400).send('Invalid webhook signature');
        return;
      }

      const event = req.body.event;
      const payloadEntity = req.body?.payload?.payment?.entity;
      const mongoDb = await getMongoDb();

      if (event === 'payment.captured' && payloadEntity?.order_id) {
        const paymentDoc = await mongoDb.collection('Payment').findOne({ orderId: payloadEntity.order_id });
        if (paymentDoc && paymentDoc.status !== 'PAID') {
          const now = new Date();
          await mongoDb.collection('Payment').updateOne(
            { _id: paymentDoc._id },
            { $set: { paymentId: payloadEntity.id, status: 'PAID', updatedAt: now } }
          );
          const bookingDoc = await mongoDb.collection('Booking').findOne({ _id: paymentDoc.bookingId });
          if (bookingDoc) {
            await mongoDb.collection('Booking').updateOne(
              { _id: bookingDoc._id },
              { $set: { paymentStatus: 'PAID', bookingStatus: 'CONFIRMED', transactionId: payloadEntity.id, updatedAt: now } }
            );
            await mongoDb.collection('CreatorWallet').updateOne(
              { creatorId: new ObjectId(bookingDoc.creatorId) },
              { $inc: { escrowBalance: bookingDoc.creatorEarnings || 0, totalEarned: bookingDoc.creatorEarnings || 0 } },
              { upsert: true }
            );
          }
        }
      } else if (event === 'refund.processed' && payloadEntity?.order_id) {
        const paymentDoc = await mongoDb.collection('Payment').findOne({ orderId: payloadEntity.order_id });
        if (paymentDoc) {
          const now = new Date();
          await mongoDb.collection('Payment').updateOne({ _id: paymentDoc._id }, { $set: { status: 'REFUNDED', updatedAt: now } });
          await mongoDb.collection('Booking').updateOne(
            { _id: paymentDoc.bookingId },
            { $set: { paymentStatus: 'REFUNDED', bookingStatus: 'CANCELLED', updatedAt: now } }
          );
        }
      }

      res.status(200).json({ status: 'ok' });
    } catch (error) {
      if (typeof next === 'function') {
        next(error);
      } else {
        res.status(500).json({ status: 'error' });
      }
    }
  }
}

export const paymentController = new PaymentController();

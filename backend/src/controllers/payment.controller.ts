import { Request, Response, NextFunction } from 'express';
import { razorpayService } from '../integrations/payments/razorpay';
import { prisma } from '../config/prisma';

export class PaymentController {
  async verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { bookingId, orderId, paymentId, signature } = req.body;

      const isValid = razorpayService.verifyPaymentSignature({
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

      // Update payment record in database
      const payment = await prisma.payment.update({
        where: { orderId },
        data: {
          paymentId,
          signature,
          status: 'PAID',
        },
      });

      res.status(200).json({
        success: true,
        message: 'Payment verified successfully.',
        data: payment,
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

      res.status(200).json({ success: true, data: invoice });
    } catch (error) {
      next(error);
    }
  }

  async handleWebhook(req: Request, res: Response): Promise<void> {
    const signature = req.headers['x-razorpay-signature'] as string;
    const bodyStr = JSON.stringify(req.body);

    const isValid = razorpayService.verifyWebhookSignature(bodyStr, signature);
    if (!isValid) {
      res.status(400).send('Invalid webhook signature');
      return;
    }

    const event = req.body.event;
    console.log(`[Razorpay Webhook] Received event: ${event}`);

    res.status(200).json({ status: 'ok' });
  }
}

export const paymentController = new PaymentController();

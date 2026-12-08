import { prisma, PayoutStatus } from '../config/prisma';
import { getMongoDb, ObjectId } from '../config/mongoDirect';

export class PayoutService {
  /**
   * Creator requests payout
   */
  async requestPayout(creatorId: string, amount: number, method: string, destination: string) {
    const wallet = await prisma.creatorWallet.findUnique({
      where: { creatorId },
    });

    if (!wallet || wallet.availableBalance < amount) {
      throw new Error(`Insufficient available balance. Current balance is ₹${wallet?.availableBalance || 0}.`);
    }

    const settings = await prisma.commissionSettings.findFirst();
    const minPayout = settings?.minPayoutAmount || 500;
    if (amount < minPayout) {
      throw new Error(`Minimum withdrawal amount is ₹${minPayout}.`);
    }

    const payoutRef = `PAY-${Math.floor(10000 + Math.random() * 90000)}`;
    const mongoDb = await getMongoDb();
    const now = new Date();
    const creatorObjId = new ObjectId(creatorId);

    // Atomically deduct available balance only if sufficient funds remain
    const walletUpdate = await mongoDb.collection('CreatorWallet').updateOne(
      { creatorId: creatorObjId, availableBalance: { $gte: amount } },
      { $inc: { availableBalance: -amount }, $set: { updatedAt: now } }
    );
    if (walletUpdate.modifiedCount === 0) {
      throw new Error(`Insufficient available balance. Current balance is ₹${wallet?.availableBalance || 0}.`);
    }

    const doc = {
      payoutRef,
      creatorId: creatorObjId,
      amount,
      method,
      destination,
      status: PayoutStatus.PENDING,
      requestedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    const insertRes = await mongoDb.collection('PayoutRequest').insertOne(doc);
    return { id: insertRes.insertedId.toString(), ...doc };
  }

  /**
   * Get payouts for creator
   */
  async getCreatorPayouts(creatorId: string) {
    return await prisma.payoutRequest.findMany({
      where: { creatorId },
      orderBy: { requestedAt: 'desc' },
    });
  }

  /**
   * Admin approves/rejects payout
   */
  async updatePayoutStatus(payoutId: string, status: PayoutStatus, utrRef?: string, rejectionReason?: string) {
    const mongoDb = await getMongoDb();
    const payoutObjId = new ObjectId(payoutId);
    const now = new Date();

    const payout = await mongoDb.collection('PayoutRequest').findOne({ _id: payoutObjId });
    if (!payout) {
      throw new Error('Payout request not found.');
    }

    if (payout.status !== PayoutStatus.PENDING) {
      throw new Error(`Payout is already in ${payout.status} state.`);
    }

    // Atomically claim PENDING -> target status
    const claimRes = await mongoDb.collection('PayoutRequest').updateOne(
      { _id: payoutObjId, status: PayoutStatus.PENDING },
      {
        $set: {
          status,
          ...(utrRef ? { utrRef } : {}),
          ...(rejectionReason ? { rejectionReason } : {}),
          processedAt: now,
          updatedAt: now,
        },
      }
    );

    if (claimRes.modifiedCount === 0) {
      throw new Error('Payout status was already updated.');
    }

    if (status === PayoutStatus.REJECTED) {
      await mongoDb.collection('CreatorWallet').updateOne(
        { creatorId: payout.creatorId },
        { $inc: { availableBalance: payout.amount }, $set: { updatedAt: now } }
      );
    } else if (status === PayoutStatus.PROCESSED || status === PayoutStatus.APPROVED) {
      await mongoDb.collection('CreatorWallet').updateOne(
        { creatorId: payout.creatorId },
        { $inc: { withdrawnAmount: payout.amount }, $set: { updatedAt: now } }
      );
    }

    return await mongoDb.collection('PayoutRequest').findOne({ _id: payoutObjId });
  }
}

export const payoutService = new PayoutService();

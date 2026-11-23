import { prisma } from '../config/prisma';
import { PayoutStatus } from '../config/prisma';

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

    return await prisma.$transaction(async (tx) => {
      // Deduct available balance
      await tx.creatorWallet.update({
        where: { creatorId },
        data: {
          availableBalance: { decrement: amount },
        },
      });

      const payout = await tx.payoutRequest.create({
        data: {
          payoutRef,
          creatorId,
          amount,
          method,
          destination,
          status: PayoutStatus.PENDING,
        },
      });

      return payout;
    });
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
    return await prisma.$transaction(async (tx) => {
      const payout = await tx.payoutRequest.findUnique({
        where: { id: payoutId },
      });

      if (!payout) {
        throw new Error('Payout request not found.');
      }

      if (payout.status !== PayoutStatus.PENDING) {
        throw new Error(`Payout is already in ${payout.status} state.`);
      }

      if (status === PayoutStatus.REJECTED) {
        // Refund back to available balance
        await tx.creatorWallet.update({
          where: { creatorId: payout.creatorId },
          data: {
            availableBalance: { increment: payout.amount },
          },
        });
      } else if (status === PayoutStatus.PROCESSED || status === PayoutStatus.APPROVED) {
        await tx.creatorWallet.update({
          where: { creatorId: payout.creatorId },
          data: {
            withdrawnAmount: { increment: payout.amount },
          },
        });
      }

      const updated = await tx.payoutRequest.update({
        where: { id: payoutId },
        data: {
          status,
          utrRef,
          rejectionReason,
          processedAt: new Date(),
        },
      });

      return updated;
    });
  }
}

export const payoutService = new PayoutService();

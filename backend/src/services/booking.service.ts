import { prisma } from '../config/prisma';
import { lockManager } from '../config/redis';
import { CONSTANTS } from '../config/constants';
import { razorpayService } from '../integrations/payments/razorpay';
import { CallType, BookingStatus, PaymentStatus, EscrowStatus } from '../config/prisma';

export class BookingService {
  /**
   * Acquire a 10-minute temporary lock on a creator's slot
   */
  async lockSlot(data: {
    creatorId: string;
    scheduledDate: string;
    scheduledTime: string;
    fanId: string;
  }) {
    const lockKey = `slot_lock:${data.creatorId}:${data.scheduledDate}:${data.scheduledTime}`;

    // 1. Check if an active booking already exists
    const existingBooking = await prisma.booking.findFirst({
      where: {
        creatorId: data.creatorId,
        scheduledDate: data.scheduledDate,
        scheduledTime: data.scheduledTime,
        bookingStatus: { in: ['CONFIRMED', 'COMPLETED'] },
      },
    });

    if (existingBooking) {
      throw new Error('This time slot has already been permanently booked by another fan.');
    }

    // 2. Try Redis Lock
    const acquired = await lockManager.acquireLock(lockKey, data.fanId, CONSTANTS.SLOT_LOCK_MINUTES * 60);
    if (!acquired) {
      throw new Error('This slot is currently held in checkout by another customer. Please choose another time.');
    }

    // 3. Persist in Database SlotLocks table
    const expiresAt = new Date(Date.now() + CONSTANTS.SLOT_LOCK_MINUTES * 60 * 1000);
    await prisma.bookingSlotLock.upsert({
      where: {
        creatorId_date_timeSlot: {
          creatorId: data.creatorId,
          date: data.scheduledDate,
          timeSlot: data.scheduledTime,
        },
      },
      create: {
        creatorId: data.creatorId,
        date: data.scheduledDate,
        timeSlot: data.scheduledTime,
        lockedByFanId: data.fanId,
        expiresAt,
      },
      update: {
        lockedByFanId: data.fanId,
        expiresAt,
      },
    });

    return {
      locked: true,
      expiresAt,
      remainingMinutes: CONSTANTS.SLOT_LOCK_MINUTES,
    };
  }

  /**
   * Release slot lock
   */
  async releaseSlotLock(creatorId: string, date: string, time: string, fanId: string) {
    const lockKey = `slot_lock:${creatorId}:${date}:${time}`;
    await lockManager.releaseLock(lockKey, fanId);
    await prisma.bookingSlotLock.deleteMany({
      where: {
        creatorId,
        date,
        timeSlot: time,
        lockedByFanId: fanId,
      },
    });
    return true;
  }

  /**
   * Calculate booking financials
   */
  async calculatePrice(creatorId: string, callType: 'VIDEO' | 'VOICE', durationMinutes: number) {
    const pricing = await prisma.callPricing.findUnique({
      where: { creatorId },
    });

    if (!pricing) {
      throw new Error('Creator pricing configuration not found.');
    }

    let baseRate = 499;
    if (callType === 'VIDEO') {
      if (durationMinutes === 10) baseRate = pricing.video10;
      else if (durationMinutes === 15) baseRate = pricing.video15;
      else if (durationMinutes === 30) baseRate = pricing.video30;
      else if (durationMinutes === 60) baseRate = pricing.video60;
    } else {
      if (durationMinutes === 10) baseRate = pricing.voice10;
      else if (durationMinutes === 15) baseRate = pricing.voice15;
      else if (durationMinutes === 30) baseRate = pricing.voice30;
      else if (durationMinutes === 60) baseRate = pricing.voice60;
    }

    // Settings
    const settings = await prisma.commissionSettings.findFirst();
    const commissionPercent = settings?.commissionRatePercent || CONSTANTS.DEFAULT_COMMISSION_PERCENT;
    const gstPercent = settings?.gstRatePercent || CONSTANTS.DEFAULT_GST_PERCENT;

    const gstAmount = Math.round((baseRate * gstPercent) / 100);
    const totalAmount = baseRate + gstAmount;
    const commissionAmount = Math.round((baseRate * commissionPercent) / 100);
    const creatorEarnings = baseRate - commissionAmount;

    return {
      baseRate,
      gstAmount,
      totalAmount,
      commissionAmount,
      creatorEarnings,
    };
  }

  /**
   * Create Booking and initialize Razorpay Order
   */
  async createBooking(data: {
    fanId: string;
    creatorId: string;
    callType: 'VIDEO' | 'VOICE';
    durationMinutes: number;
    scheduledDate: string;
    scheduledTime: string;
    paymentMethod?: string;
    notes?: string;
  }) {
    // 1. Calculate Financials
    const financials = await this.calculatePrice(data.creatorId, data.callType, data.durationMinutes);
    const bookingRef = `BMS-${Math.floor(10000 + Math.random() * 90000)}`;

    // 2. Initialize Razorpay Order
    const razorpayOrder = await razorpayService.createOrder({
      amountINR: financials.totalAmount,
      receipt: bookingRef,
      notes: {
        bookingRef,
        fanId: data.fanId,
        creatorId: data.creatorId,
      },
    });

    // 3. Create Booking record in PENDING state
    const booking = await prisma.$transaction(async (tx) => {
      const createdBooking = await tx.booking.create({
        data: {
          bookingRef,
          fanId: data.fanId,
          creatorId: data.creatorId,
          callType: data.callType as CallType,
          durationMinutes: data.durationMinutes,
          scheduledDate: data.scheduledDate,
          scheduledTime: data.scheduledTime,
          amount: financials.totalAmount,
          gstAmount: financials.gstAmount,
          commissionAmount: financials.commissionAmount,
          creatorEarnings: financials.creatorEarnings,
          bookingStatus: BookingStatus.CONFIRMED,
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: data.paymentMethod || 'upi',
          meetingLink: `https://bookmystar.in/call/room-${bookingRef.toLowerCase()}`,
          notes: data.notes,
          payment: {
            create: {
              orderId: razorpayOrder.id,
              amount: financials.totalAmount,
              currency: 'INR',
              method: data.paymentMethod || 'upi',
              status: PaymentStatus.PAID,
            },
          },
          escrow: {
            create: {
              creatorId: data.creatorId,
              fanId: data.fanId,
              grossAmount: financials.totalAmount,
              commissionRate: CONSTANTS.DEFAULT_COMMISSION_PERCENT,
              commissionAmount: financials.commissionAmount,
              netCreatorAmount: financials.creatorEarnings,
              status: EscrowStatus.HELD,
            },
          },
          invoice: {
            create: {
              invoiceRef: `INV-${bookingRef}`,
              fanId: data.fanId,
              creatorId: data.creatorId,
              subtotal: financials.baseRate,
              gstAmount: financials.gstAmount,
              totalAmount: financials.totalAmount,
            },
          },
          callSession: {
            create: {
              roomName: `room-${bookingRef.toLowerCase()}`,
            },
          },
        },
      });

      // Update fan totals
      await tx.fanProfile.update({
        where: { id: data.fanId },
        data: {
          totalSpent: { increment: financials.totalAmount },
          bookingsCount: { increment: 1 },
        },
      });

      // Update creator wallet escrow balance
      await tx.creatorWallet.upsert({
        where: { creatorId: data.creatorId },
        create: {
          creatorId: data.creatorId,
          escrowBalance: financials.creatorEarnings,
          totalEarned: financials.creatorEarnings,
        },
        update: {
          escrowBalance: { increment: financials.creatorEarnings },
          totalEarned: { increment: financials.creatorEarnings },
        },
      });

      return createdBooking;
    });

    return {
      booking,
      razorpayOrder: {
        id: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
      },
    };
  }

  /**
   * Get bookings for a fan
   */
  async getFanBookings(fanId: string) {
    return await prisma.booking.findMany({
      where: { fanId },
      orderBy: { createdAt: 'desc' },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
            category: true,
          },
        },
        invoice: true,
        review: true,
      },
    });
  }

  /**
   * Get bookings for a creator
   */
  async getCreatorBookings(creatorId: string) {
    return await prisma.booking.findMany({
      where: { creatorId },
      orderBy: { createdAt: 'desc' },
      include: {
        fan: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
        invoice: true,
        callSession: true,
      },
    });
  }
}

export const bookingService = new BookingService();

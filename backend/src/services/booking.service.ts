import { prisma } from '../config/prisma';
import { lockManager } from '../config/redis';
import { CONSTANTS } from '../config/constants';
import { razorpayService } from '../integrations/payments/razorpay';
import { CallType, BookingStatus, PaymentStatus, EscrowStatus } from '../config/prisma';
import { broadcastBookingCreatedEvent } from '../sockets/call.socket';
import { getMongoDb, ObjectId } from '../config/mongoDirect';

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
   * Helper to resolve creator profile by ObjectId, handle, name, or demo ID
   */
  async resolveCreatorProfile(creatorIdOrHandle: string) {
    if (!creatorIdOrHandle) return null;

    // 1. Direct MongoDB ObjectId match
    if (typeof creatorIdOrHandle === 'string' && /^[0-9a-fA-F]{24}$/.test(creatorIdOrHandle)) {
      const byId = await prisma.creatorProfile.findUnique({
        where: { id: creatorIdOrHandle },
        include: { callPricing: true },
      });
      if (byId) return byId;
    }

    const cleanHandle = creatorIdOrHandle.replace(/^@/, '').toLowerCase().trim();

    // 2. Match by handle or name
    const byHandleOrName = await prisma.creatorProfile.findFirst({
      where: {
        OR: [
          { handle: { equals: cleanHandle, mode: 'insensitive' } },
          { name: { contains: creatorIdOrHandle, mode: 'insensitive' } },
        ],
      },
      include: { callPricing: true },
    });
    if (byHandleOrName) return byHandleOrName;

    // 3. Known demo creator fallbacks
    if (creatorIdOrHandle === 'inf-1' || cleanHandle === 'vortex_esports' || cleanHandle.includes('vortex') || creatorIdOrHandle.toLowerCase().includes('vikram')) {
      const vortex = await prisma.creatorProfile.findFirst({
        where: {
          OR: [{ handle: 'vortex_esports' }, { name: { contains: 'Vikram' } }],
        },
        include: { callPricing: true },
      });
      if (vortex) return vortex;
    }

    if (creatorIdOrHandle === 'inf-2' || cleanHandle === 'ananya_acoustics' || cleanHandle.includes('ananya')) {
      const ananya = await prisma.creatorProfile.findFirst({
        where: {
          OR: [{ handle: 'ananya_acoustics' }, { name: { contains: 'Ananya' } }],
        },
        include: { callPricing: true },
      });
      if (ananya) return ananya;
    }

    // 4. Default to top verified creator
    return await prisma.creatorProfile.findFirst({
      include: { callPricing: true },
    });
  }

  /**
   * Helper to resolve fan profile by ObjectId, email, name, or demo ID
   */
  async resolveFanProfile(fanIdOrEmail?: string, optionalData?: { name?: string; email?: string; phone?: string }) {
    if (fanIdOrEmail && typeof fanIdOrEmail === 'string' && /^[0-9a-fA-F]{24}$/.test(fanIdOrEmail)) {
      const byId = await prisma.fanProfile.findUnique({
        where: { id: fanIdOrEmail },
        include: { user: true },
      });
      if (byId) return byId;
    }

    const searchEmail = optionalData?.email || (fanIdOrEmail?.includes('@') ? fanIdOrEmail : undefined);
    if (searchEmail) {
      const byEmail = await prisma.fanProfile.findFirst({
        where: { user: { email: { equals: searchEmail.toLowerCase().trim(), mode: 'insensitive' } } },
        include: { user: true },
      });
      if (byEmail) return byEmail;
    }

    if (fanIdOrEmail && fanIdOrEmail !== 'usr-1') {
      const byName = await prisma.fanProfile.findFirst({
        where: { name: { contains: fanIdOrEmail, mode: 'insensitive' } },
        include: { user: true },
      });
      if (byName) return byName;
    }

    // Fallback to primary seeded fan (Aarav Sharma) or first available
    const primaryFan = await prisma.fanProfile.findFirst({
      where: { user: { email: 'aarav.sharma@gmail.com' } },
      include: { user: true },
    });
    if (primaryFan) return primaryFan;

    return await prisma.fanProfile.findFirst({
      include: { user: true },
    });
  }

  /**
   * Calculate booking financials
   */
  async calculatePrice(creatorId: string, callType: 'VIDEO' | 'VOICE', durationMinutes: number) {
    const creator = await this.resolveCreatorProfile(creatorId);
    if (!creator) {
      throw new Error('Creator profile not found.');
    }

    let pricing = creator.callPricing;
    if (!pricing) {
      pricing = await prisma.callPricing.create({
        data: {
          creatorId: creator.id,
          video10: 499,
          video15: 699,
          video30: 1299,
          video60: 2598,
          voice10: 199,
          voice15: 299,
          voice30: 549,
          voice60: 1098,
          videoEnabled: true,
          voiceEnabled: true,
        },
      });
    }

    let baseRate = 499;
    const dur = durationMinutes || 15;
    if (callType === 'VIDEO') {
      if (dur <= 10) baseRate = pricing.video10;
      else if (dur <= 15) baseRate = pricing.video15;
      else if (dur <= 30) baseRate = pricing.video30;
      else baseRate = pricing.video60;
    } else {
      if (dur <= 10) baseRate = pricing.voice10;
      else if (dur <= 15) baseRate = pricing.voice15;
      else if (dur <= 30) baseRate = pricing.voice30;
      else baseRate = pricing.voice60;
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
    fanId?: string;
    creatorId: string;
    callType: 'VIDEO' | 'VOICE';
    durationMinutes: number;
    scheduledDate: string;
    scheduledTime: string;
    paymentMethod?: string;
    notes?: string;
    userName?: string;
    userEmail?: string;
    userPhone?: string;
    amount?: number;
  }) {
    // 1. Resolve Creator & Fan Profiles
    const creator = await this.resolveCreatorProfile(data.creatorId);
    if (!creator) {
      throw new Error('Creator profile not found.');
    }

    const fan = await this.resolveFanProfile(data.fanId, {
      name: data.userName,
      email: data.userEmail,
      phone: data.userPhone,
    });
    if (!fan) {
      throw new Error('Fan profile not found.');
    }

    // 2. Calculate Financials
    const financials = await this.calculatePrice(creator.id, data.callType, data.durationMinutes);
    const finalAmount = data.amount && data.amount > 0 ? data.amount : financials.totalAmount;
    const finalCommission = Math.round(finalAmount * 0.15);
    const finalCreatorEarnings = finalAmount - finalCommission;

    const bookingRef = `BMS-${Math.floor(10000 + Math.random() * 90000)}`;

    // 3. Initialize Razorpay Order
    let razorpayOrder: any = { id: `order_${bookingRef.toLowerCase()}_${Date.now()}`, amount: finalAmount, currency: 'INR' };
    try {
      razorpayOrder = await razorpayService.createOrder({
        amountINR: finalAmount,
        receipt: bookingRef,
        notes: {
          bookingRef,
          fanId: fan.id,
          creatorId: creator.id,
        },
      });
    } catch {
      // Keep fallback mock order in dev
    }

    // 4. Create Booking record directly in MongoDB (universal standalone & replica set support)
    const mongoDb = await getMongoDb();
    const bookingObjectId = new ObjectId();
    const fanObjectId = new ObjectId(fan.id);
    const creatorObjectId = new ObjectId(creator.id);
    const now = new Date();

    const bookingDoc = {
      _id: bookingObjectId,
      bookingRef,
      fanId: fanObjectId,
      creatorId: creatorObjectId,
      callType: (data.callType || 'VIDEO').toUpperCase(),
      durationMinutes: data.durationMinutes || 15,
      scheduledDate: data.scheduledDate,
      scheduledTime: data.scheduledTime,
      amount: finalAmount,
      gstAmount: financials.gstAmount,
      commissionAmount: finalCommission,
      creatorEarnings: finalCreatorEarnings,
      bookingStatus: 'CONFIRMED',
      paymentStatus: 'PAID',
      paymentMethod: data.paymentMethod || 'upi',
      transactionId: `TXN-UPI-${Math.floor(1000000 + Math.random() * 9000000)}`,
      meetingLink: `https://bookmystar.in/call/room-${bookingRef.toLowerCase()}`,
      notes: data.notes || null,
      createdAt: now,
      updatedAt: now,
    };

    await mongoDb.collection('Booking').insertOne(bookingDoc);

    // Enriched booking for return and websocket emission
    const enrichedBooking = {
      id: bookingObjectId.toString(),
      ...bookingDoc,
      fan: {
        id: fan.id,
        name: fan.name,
        avatar: fan.avatar,
        bio: fan.bio,
        user: {
          id: (fan as any).user?.id || '',
          email: (fan as any).user?.email || data.userEmail || 'fan@bookmystar.in',
          phone: (fan as any).user?.phone || data.userPhone || '+91 98201 44810',
        },
      },
      creator: {
        id: creator.id,
        name: creator.name,
        handle: creator.handle,
        avatar: creator.avatar,
        category: creator.category,
      },
    };

    // 5. Create auxiliary records individually
    try {
      await mongoDb.collection('Payment').insertOne({
        _id: new ObjectId(),
        bookingId: bookingObjectId,
        orderId: razorpayOrder.id,
        amount: finalAmount,
        currency: 'INR',
        method: data.paymentMethod || 'upi',
        status: 'PAID',
        createdAt: now,
        updatedAt: now,
      });
    } catch {}

    try {
      await mongoDb.collection('EscrowTransaction').insertOne({
        _id: new ObjectId(),
        bookingId: bookingObjectId,
        creatorId: creatorObjectId,
        fanId: fanObjectId,
        grossAmount: finalAmount,
        commissionRate: CONSTANTS.DEFAULT_COMMISSION_PERCENT,
        commissionAmount: finalCommission,
        netCreatorAmount: finalCreatorEarnings,
        status: 'HELD',
        createdAt: now,
        updatedAt: now,
      });
    } catch {}

    try {
      await mongoDb.collection('Invoice').insertOne({
        _id: new ObjectId(),
        bookingId: bookingObjectId,
        invoiceRef: `INV-${bookingRef}`,
        fanId: fanObjectId,
        creatorId: creatorObjectId,
        subtotal: financials.baseRate,
        gstAmount: financials.gstAmount,
        totalAmount: finalAmount,
        createdAt: now,
        updatedAt: now,
      });
    } catch {}

    try {
      await mongoDb.collection('CallSession').insertOne({
        _id: new ObjectId(),
        bookingId: bookingObjectId,
        roomName: `room-${bookingRef.toLowerCase()}`,
        createdAt: now,
        updatedAt: now,
      });
    } catch {}

    // Update fan totals
    try {
      await mongoDb.collection('FanProfile').updateOne(
        { _id: fanObjectId },
        {
          $inc: {
            totalSpent: finalAmount,
            bookingsCount: 1,
          },
        }
      );
    } catch {}

    // Update creator wallet escrow balance
    try {
      await mongoDb.collection('CreatorWallet').updateOne(
        { creatorId: creatorObjectId },
        {
          $inc: {
            escrowBalance: finalCreatorEarnings,
            totalEarned: finalCreatorEarnings,
          },
        },
        { upsert: true }
      );
    } catch {}

    // 5. Broadcast to connected WebSocket subscribers in real time
    try {
      broadcastBookingCreatedEvent(enrichedBooking);
    } catch (e) {
      console.warn('[BookingService] Failed to broadcast WebSocket event:', e);
    }

    return {
      booking: enrichedBooking,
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
    const fan = await this.resolveFanProfile(fanId);
    const targetFanId = fan ? fan.id : fanId;

    return await prisma.booking.findMany({
      where: { fanId: targetFanId },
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
        fan: {
          select: {
            id: true,
            name: true,
            avatar: true,
            bio: true,
            user: {
              select: {
                id: true,
                email: true,
                phone: true,
              },
            },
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
    const creator = await this.resolveCreatorProfile(creatorId);
    const targetCreatorId = creator ? creator.id : creatorId;

    return await prisma.booking.findMany({
      where: { creatorId: targetCreatorId },
      orderBy: { createdAt: 'desc' },
      include: {
        fan: {
          select: {
            id: true,
            name: true,
            avatar: true,
            bio: true,
            user: {
              select: {
                id: true,
                email: true,
                phone: true,
              },
            },
          },
        },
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
        callSession: true,
      },
    });
  }
}

export const bookingService = new BookingService();

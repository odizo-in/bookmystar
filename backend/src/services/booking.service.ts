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

    const mongoDb = await getMongoDb();
    const cleanHandle = creatorIdOrHandle.replace(/^@/, '').toLowerCase().trim();

    // 1. Direct MongoDB ObjectId match (check both _id and userId)
    if (typeof creatorIdOrHandle === 'string' && /^[0-9a-fA-F]{24}$/.test(creatorIdOrHandle)) {
      const objId = new ObjectId(creatorIdOrHandle);
      const byId = await mongoDb.collection('CreatorProfile').findOne({
        $or: [{ _id: objId }, { userId: objId }]
      } as any);
      if (byId) {
        return {
          id: byId._id.toString(),
          userId: byId.userId?.toString(),
          name: byId.name,
          handle: byId.handle,
          avatar: byId.avatar,
          category: byId.category || 'General',
          callPricing: byId.callPricing,
        };
      }
    }

    // 2. Demo creator mappings
    const DEMO_MAP: Record<string, string> = {
      'inf-1': 'vortex_esports',
      'inf-2': 'ananya_acoustics',
      'inf-3': 'kabir_techpulse',
      'inf-4': 'mira_glow',
      'inf-5': 'rannvijay_fit',
      'inf-6': 'zoya_standup',
    };

    const targetHandle = DEMO_MAP[creatorIdOrHandle.toLowerCase()] || cleanHandle;

    // 3. Match by handle or name
    const byHandleOrName = await mongoDb.collection('CreatorProfile').findOne({
      $or: [
        { handle: { $regex: new RegExp(`^@?${targetHandle}$`, 'i') } },
        { handle: { $regex: new RegExp(`^@?${cleanHandle}$`, 'i') } },
        { name: { $regex: new RegExp(creatorIdOrHandle, 'i') } },
      ],
    });

    if (byHandleOrName) {
      return {
        id: byHandleOrName._id.toString(),
        userId: byHandleOrName.userId?.toString(),
        name: byHandleOrName.name,
        handle: byHandleOrName.handle,
        avatar: byHandleOrName.avatar,
        category: byHandleOrName.category || 'General',
        callPricing: byHandleOrName.callPricing,
      };
    }

    // 4. Default fallback: return first verified creator
    const fallback = await mongoDb.collection('CreatorProfile').findOne({ isVerified: true }) ||
                     await mongoDb.collection('CreatorProfile').findOne({});
    if (fallback) {
      return {
        id: fallback._id.toString(),
        userId: fallback.userId?.toString(),
        name: fallback.name,
        handle: fallback.handle,
        avatar: fallback.avatar,
        category: fallback.category || 'General',
        callPricing: fallback.callPricing,
      };
    }

    return null;
  }

  /**
   * Helper to resolve fan profile by ObjectId, email, name, or demo ID
   */
  async resolveFanProfile(fanIdOrEmail?: any, optionalData?: { name?: string; email?: string; phone?: string }) {
    const mongoDb = await getMongoDb();
    const fanStr = fanIdOrEmail ? String(fanIdOrEmail) : '';

    // 1. Direct MongoDB ObjectId match (check both _id and userId)
    if (fanStr && /^[0-9a-fA-F]{24}$/.test(fanStr)) {
      const objId = new ObjectId(fanStr);
      const byId = await mongoDb.collection('FanProfile').findOne({
        $or: [{ _id: objId }, { userId: objId }]
      } as any);
      if (byId) {
        const user = byId.userId ? await mongoDb.collection('User').findOne({ _id: typeof byId.userId === 'string' ? new ObjectId(byId.userId) : byId.userId }) : null;
        return {
          id: byId._id.toString(),
          userId: byId.userId?.toString(),
          name: byId.name,
          avatar: byId.avatar,
          bio: byId.bio,
          user: user ? { id: user._id.toString(), email: user.email, phone: user.phone } : null,
        };
      }
    }

    const searchEmail = optionalData?.email || (typeof fanIdOrEmail === 'string' && fanIdOrEmail.includes('@') ? fanIdOrEmail : undefined);
    if (searchEmail) {
      const user = await mongoDb.collection('User').findOne({
        email: { $regex: new RegExp(`^${searchEmail.toLowerCase().trim()}$`, 'i') }
      });
      if (user) {
        const fan = await mongoDb.collection('FanProfile').findOne({
          $or: [{ userId: user._id }, { userId: user._id.toString() }]
        });
        if (fan) {
          return {
            id: fan._id.toString(),
            userId: user._id.toString(),
            name: fan.name || optionalData?.name || user.name || 'Verified Fan',
            avatar: fan.avatar,
            bio: fan.bio,
            user: { id: user._id.toString(), email: user.email, phone: user.phone },
          };
        }
      }
    }

    if (fanIdOrEmail && fanIdOrEmail !== 'usr-1') {
      const byName = await mongoDb.collection('FanProfile').findOne({
        name: { $regex: new RegExp(fanIdOrEmail, 'i') }
      });
      if (byName) {
        return {
          id: byName._id.toString(),
          userId: byName.userId?.toString(),
          name: byName.name,
          avatar: byName.avatar,
          bio: byName.bio,
          user: null,
        };
      }
    }

    // Fallback to primary seeded fan (Aarav Sharma) or first available
    const primaryUser = await mongoDb.collection('User').findOne({ email: 'aarav.sharma@gmail.com' });
    if (primaryUser) {
      const primaryFan = await mongoDb.collection('FanProfile').findOne({
        $or: [{ userId: primaryUser._id }, { userId: primaryUser._id.toString() }]
      });
      if (primaryFan) {
        return {
          id: primaryFan._id.toString(),
          userId: primaryUser._id.toString(),
          name: primaryFan.name || optionalData?.name || 'Aarav Sharma',
          avatar: primaryFan.avatar,
          bio: primaryFan.bio,
          user: { id: primaryUser._id.toString(), email: primaryUser.email, phone: primaryUser.phone },
        };
      }
    }

    const firstFan = await mongoDb.collection('FanProfile').findOne({});
    if (firstFan) {
      return {
        id: firstFan._id.toString(),
        userId: firstFan.userId?.toString(),
        name: firstFan.name || optionalData?.name || 'Verified Fan',
        avatar: firstFan.avatar,
        bio: firstFan.bio,
        user: null,
      };
    }

    return null;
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
      const mongoDb = await getMongoDb();
      const existingPricing = await mongoDb.collection('CallPricing').findOne({
        $or: [{ creatorId: new ObjectId(creator.id) }, { creatorId: creator.id }]
      } as any);

      if (existingPricing) {
        pricing = existingPricing;
      } else {
        const newPricingDoc = {
          _id: new ObjectId(),
          creatorId: new ObjectId(creator.id),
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
          updatedAt: new Date()
        };
        await mongoDb.collection('CallPricing').insertOne(newPricingDoc as any);
        pricing = newPricingDoc;
      }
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
      bookingStatus: 'PENDING',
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
    if (!fan) {
      return [];
    }

    const mongoDb = await getMongoDb();
    const fanObjectId = new ObjectId(fan.id);

    const bookings = await mongoDb
      .collection('Booking')
      .find({
        $or: [
          { fanId: fanObjectId },
          { fanId: fan.id },
          { fanId: fan.id.toString() },
          ...(fan.userId ? [{ fanId: new ObjectId(fan.userId) }, { fanId: fan.userId }] : [])
        ],
      })
      .sort({ createdAt: -1 })
      .toArray();

    // Populate creator profiles
    const creatorIds = bookings.map(b => b.creatorId).filter(Boolean);
    const creators = await mongoDb
      .collection('CreatorProfile')
      .find({
        $or: [
          { _id: { $in: creatorIds.map((cid: any) => typeof cid === 'string' && /^[0-9a-fA-F]{24}$/.test(cid) ? new ObjectId(cid) : cid) } },
          { _id: { $in: creatorIds.map((cid: any) => cid.toString()) } }
        ]
      })
      .toArray();
    const creatorMap = new Map(creators.map(c => [c._id.toString(), c]));

    return bookings.map(b => {
      const c = creatorMap.get(b.creatorId?.toString());
      return {
        id: b._id.toString(),
        bookingRef: b.bookingRef,
        fanId: b.fanId?.toString(),
        creatorId: b.creatorId?.toString(),
        callType: b.callType,
        durationMinutes: b.durationMinutes,
        scheduledDate: b.scheduledDate,
        scheduledTime: b.scheduledTime,
        amount: b.amount,
        gstAmount: b.gstAmount || 0,
        commissionAmount: b.commissionAmount || 0,
        creatorEarnings: b.creatorEarnings || 0,
        bookingStatus: b.bookingStatus,
        paymentStatus: b.paymentStatus,
        paymentMethod: b.paymentMethod,
        transactionId: b.transactionId,
        meetingLink: b.meetingLink,
        notes: b.notes,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        fan: {
          id: fan.id,
          name: fan.name,
          avatar: fan.avatar,
          bio: fan.bio,
        },
        creator: {
          id: c?._id.toString() || b.creatorId?.toString(),
          name: c?.name || 'Creator',
          handle: c?.handle || '',
          avatar: c?.avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
          category: c?.category || 'General',
        },
      };
    });
  }

  /**
   * Get bookings for a creator
   */
  async getCreatorBookings(creatorId: string) {
    const creator = await this.resolveCreatorProfile(creatorId);
    if (!creator) {
      return [];
    }

    const mongoDb = await getMongoDb();
    const creatorObjectId = new ObjectId(creator.id);

    // Find all bookings matching this creator
    const bookings = await mongoDb
      .collection('Booking')
      .find({
        $or: [
          { creatorId: creatorObjectId },
          { creatorId: creator.id },
          { creatorId: creator.id.toString() },
          ...(creator.userId ? [{ creatorId: new ObjectId(creator.userId) }, { creatorId: creator.userId }] : [])
        ],
      })
      .sort({ createdAt: -1 })
      .toArray();

    // Populate fan and creator details for every booking
    const fanIds = bookings.map(b => b.fanId).filter(Boolean);
    const fans = await mongoDb
      .collection('FanProfile')
      .find({
        $or: [
          { _id: { $in: fanIds.map((fid: any) => typeof fid === 'string' && /^[0-9a-fA-F]{24}$/.test(fid) ? new ObjectId(fid) : fid) } },
          { _id: { $in: fanIds.map((fid: any) => fid.toString()) } }
        ]
      })
      .toArray();
    const fanMap = new Map(fans.map(f => [f._id.toString(), f]));

    // Also get User records for emails/phones
    const userIds = fans.map(f => f.userId).filter(Boolean);
    const users = await mongoDb
      .collection('User')
      .find({
        $or: [
          { _id: { $in: userIds.map((uid: any) => typeof uid === 'string' && /^[0-9a-fA-F]{24}$/.test(uid) ? new ObjectId(uid) : uid) } },
          { _id: { $in: userIds.map((uid: any) => uid.toString()) } }
        ]
      })
      .toArray();
    const userMap = new Map(users.map(u => [u._id.toString(), u]));

    return bookings.map(b => {
      const f = fanMap.get(b.fanId?.toString());
      const u = f ? userMap.get(f.userId?.toString()) : null;

      return {
        id: b._id.toString(),
        bookingRef: b.bookingRef,
        fanId: b.fanId?.toString(),
        creatorId: b.creatorId?.toString(),
        callType: b.callType,
        durationMinutes: b.durationMinutes,
        scheduledDate: b.scheduledDate,
        scheduledTime: b.scheduledTime,
        amount: b.amount,
        gstAmount: b.gstAmount || 0,
        commissionAmount: b.commissionAmount || 0,
        creatorEarnings: b.creatorEarnings || 0,
        bookingStatus: b.bookingStatus,
        paymentStatus: b.paymentStatus,
        paymentMethod: b.paymentMethod,
        transactionId: b.transactionId,
        meetingLink: b.meetingLink,
        notes: b.notes,
        createdAt: b.createdAt,
        updatedAt: b.updatedAt,
        fan: {
          id: f?._id.toString() || b.fanId?.toString(),
          name: f?.name || 'Verified Fan',
          avatar: f?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
          bio: f?.bio || '',
          user: {
            id: u?._id.toString() || '',
            email: u?.email || 'fan@bookmystar.in',
            phone: u?.phone || '+91 98201 44810',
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
    });
  }

  /**
   * Accept a booking by creator
   */
  async acceptBooking(bookingIdOrRef: string, creatorId?: string) {
    const mongoDb = await getMongoDb();

    const query: any = /^[0-9a-fA-F]{24}$/.test(bookingIdOrRef)
      ? { _id: new ObjectId(bookingIdOrRef) }
      : { bookingRef: bookingIdOrRef };

    const booking = await mongoDb.collection('Booking').findOne(query);
    if (!booking) {
      throw new Error('Booking not found.');
    }

    // Validate creator ownership if creatorId provided
    if (creatorId) {
      const creator = await this.resolveCreatorProfile(creatorId);
      if (creator) {
        const expectedCreatorId = creator.id.toString();
        const actualCreatorId = booking.creatorId?.toString();
        if (actualCreatorId && actualCreatorId !== expectedCreatorId && actualCreatorId !== creator.userId) {
          throw new Error('Unauthorized: You can only accept bookings assigned to your profile.');
        }
      }
    }

    // Validate state transition
    const currentStatus = (booking.bookingStatus || '').toLowerCase();
    if (currentStatus === 'accepted' || currentStatus === 'confirmed') {
      throw new Error('Booking has already been accepted.');
    }
    if (currentStatus === 'rejected') {
      throw new Error('Cannot accept a rejected booking.');
    }
    if (currentStatus === 'cancelled') {
      throw new Error('Cannot accept a cancelled booking.');
    }
    if (currentStatus === 'completed') {
      throw new Error('Cannot accept an already completed booking.');
    }

    const now = new Date();
    await mongoDb.collection('Booking').updateOne(
      { _id: booking._id },
      {
        $set: {
          bookingStatus: 'ACCEPTED',
          updatedAt: now,
        },
      }
    );

    const updatedBooking = { ...booking, id: booking._id.toString(), bookingStatus: 'ACCEPTED', updatedAt: now };

    try {
      broadcastBookingCreatedEvent(updatedBooking);
    } catch {}

    return { success: true, booking: updatedBooking, message: 'Booking accepted successfully.' };
  }

  /**
   * Reject a booking by creator
   */
  async rejectBooking(bookingIdOrRef: string, creatorId?: string, reason?: string) {
    const mongoDb = await getMongoDb();

    const query: any = /^[0-9a-fA-F]{24}$/.test(bookingIdOrRef)
      ? { _id: new ObjectId(bookingIdOrRef) }
      : { bookingRef: bookingIdOrRef };

    const booking = await mongoDb.collection('Booking').findOne(query);
    if (!booking) {
      throw new Error('Booking not found.');
    }

    if (creatorId) {
      const creator = await this.resolveCreatorProfile(creatorId);
      if (creator) {
        const expectedCreatorId = creator.id.toString();
        const actualCreatorId = booking.creatorId?.toString();
        if (actualCreatorId && actualCreatorId !== expectedCreatorId && actualCreatorId !== creator.userId) {
          throw new Error('Unauthorized: You can only reject bookings assigned to your profile.');
        }
      }
    }

    const currentStatus = (booking.bookingStatus || '').toLowerCase();
    if (currentStatus === 'rejected') {
      throw new Error('Booking has already been rejected.');
    }
    if (currentStatus === 'completed') {
      throw new Error('Cannot reject an already completed booking.');
    }

    const now = new Date();
    const rejectionReason = reason || 'Creator is unable to accept the call at this scheduled time.';

    await mongoDb.collection('Booking').updateOne(
      { _id: booking._id },
      {
        $set: {
          bookingStatus: 'REJECTED',
          rejectionReason,
          updatedAt: now,
        },
      }
    );

    const updatedBooking = {
      ...booking,
      id: booking._id.toString(),
      bookingStatus: 'REJECTED',
      rejectionReason,
      updatedAt: now,
    };

    try {
      broadcastBookingCreatedEvent(updatedBooking);
    } catch {}

    return { success: true, booking: updatedBooking, message: 'Booking rejected.' };
  }

  /**
   * General booking status updater
   */
  async updateBookingStatus(bookingIdOrRef: string, status: string, reason?: string) {
    const mongoDb = await getMongoDb();
    const query: any = /^[0-9a-fA-F]{24}$/.test(bookingIdOrRef)
      ? { _id: new ObjectId(bookingIdOrRef) }
      : { bookingRef: bookingIdOrRef };

    const now = new Date();
    const normalizedStatus = status.toUpperCase();

    await mongoDb.collection('Booking').updateOne(
      query,
      {
        $set: {
          bookingStatus: normalizedStatus,
          ...(reason ? { rejectionReason: reason } : {}),
          updatedAt: now,
        },
      }
    );

    const updated = await mongoDb.collection('Booking').findOne(query);
    return { success: true, booking: updated };
  }
}

export const bookingService = new BookingService();

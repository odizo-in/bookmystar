import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { VerificationStatus, UserStatus, Role } from '../config/prisma';
import { HttpError } from '../middleware/error.middleware';
import { getMongoDb, ObjectId } from '../config/mongoDirect';

export class AdminService {
  /**
   * Log an administrative action to the immutable audit log
   */
  async logAction(adminId: string, action: string, targetType: string, targetId?: string, details?: string, ipAddress?: string) {
    try {
      return await prisma.auditLog.create({
        data: {
          adminId,
          action,
          targetType,
          targetId,
          details,
          ipAddress: ipAddress || '127.0.0.1',
        },
      });
    } catch (err) {
      console.error('[AuditLog] Failed to record admin action:', err);
      return null;
    }
  }

  /**
   * Executive Dashboard Overview Metrics
   */
  async getDashboardOverview() {
    const [
      totalUsers,
      totalCreators,
      totalBookings,
      completedBookings,
      escrowSum,
      commissionSum,
      openGrievances,
      recentBookings,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'FAN' } }),
      prisma.creatorProfile.count({ where: { isVerified: true } }),
      prisma.booking.count(),
      prisma.booking.count({ where: { bookingStatus: 'COMPLETED' } }),
      prisma.escrowTransaction.aggregate({
        _sum: { netCreatorAmount: true },
        where: { status: 'HELD' },
      }),
      prisma.booking.aggregate({
        _sum: { commissionAmount: true, amount: true },
        where: { bookingStatus: { in: ['CONFIRMED', 'COMPLETED'] } },
      }),
      prisma.grievance.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
      prisma.booking.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          fan: { select: { name: true } },
          creator: { select: { name: true } },
        },
      }),
      prisma.auditLog.findMany({
        take: 6,
        orderBy: { timestamp: 'desc' },
        include: { admin: { select: { email: true } } },
      }),
    ]);

    const grossMerchandiseValue = commissionSum._sum.amount || 0;
    const platformCommissionRevenue = commissionSum._sum.commissionAmount || 0;
    const escrowInCustody = escrowSum._sum.netCreatorAmount || 0;

    return {
      metrics: {
        grossMerchandiseValue,
        platformCommissionRevenue,
        escrowInCustody,
        totalCompletedSessions: completedBookings,
        totalFans: totalUsers,
        activeVerifiedCreators: totalCreators,
        totalBookings,
        openGrievancesCount: openGrievances,
      },
      recentBookings,
      recentAuditLogs,
    };
  }

  /**
   * Users Directory
   */
  async listUsers(role?: 'FAN' | 'CREATOR' | 'ADMIN', search?: string) {
    const where: any = {};
    if (role) where.role = role;
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { fanProfile: { name: { contains: search, mode: 'insensitive' } } },
        { creatorProfile: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        fanProfile: true,
        creatorProfile: true,
      },
    });
    return users.map(({ passwordHash: _ph, ...safeUser }) => safeUser);
  }

  /**
   * Update User Status (ACTIVE, SUSPENDED, DEACTIVATED)
   */
  async updateUserStatus(adminId: string, userId: string, status: UserStatus, reason?: string) {
    const mongoDb = await getMongoDb();
    let targetUser: any = null;

    if (/^[0-9a-fA-F]{24}$/.test(userId)) {
      const oid = new ObjectId(userId);
      targetUser = await mongoDb.collection('User').findOne({ _id: oid });
      if (!targetUser) {
        const fan = await mongoDb.collection('FanProfile').findOne({ _id: oid });
        if (fan?.userId) {
          const fanUserOid = typeof fan.userId === 'string' ? new ObjectId(fan.userId) : fan.userId;
          targetUser = await mongoDb.collection('User').findOne({ _id: fanUserOid });
        }
      }
    }

    if (!targetUser) {
      throw new HttpError('User not found.', 404);
    }

    await mongoDb.collection('User').updateOne(
      { _id: targetUser._id },
      { $set: { status, updatedAt: new Date() } }
    );

    await this.logAction(adminId, `USER_STATUS_CHANGE_${status}`, 'USER', targetUser._id.toString(), `Reason: ${reason || 'N/A'}`);
    return { ...targetUser, id: targetUser._id.toString(), status };
  }

  /**
   * Creators Directory with KYC details
   */
  async listCreatorsWithKyc(statusFilter?: VerificationStatus) {
    const where: any = {};
    if (statusFilter) {
      where.verificationStatus = statusFilter;
    }

    return await prisma.creatorProfile.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { email: true, phone: true, status: true } },
        kycRecord: true,
        callPricing: true,
        wallet: true,
      },
    });
  }

  /**
   * Approve or Reject Creator KYC (using direct MongoDB to support standalone & replica-set MongoDB)
   */
  async verifyCreatorKyc(adminId: string, creatorId: string, status: 'APPROVED' | 'REJECTED', rejectionReason?: string) {
    const mongoDb = await getMongoDb();
    const isApproved = status === 'APPROVED';
    const nextStatus = isApproved ? VerificationStatus.APPROVED : VerificationStatus.REJECTED;
    const now = new Date();

    const creatorFilter: any = /^[0-9a-fA-F]{24}$/.test(creatorId)
      ? { _id: new ObjectId(creatorId) }
      : { handle: creatorId.replace(/^@/, '') };

    const existingCreator = await mongoDb.collection('CreatorProfile').findOne(creatorFilter);
    if (!existingCreator) {
      throw new HttpError('Creator profile not found.', 404);
    }

    await mongoDb.collection('CreatorProfile').updateOne(
      { _id: existingCreator._id },
      {
        $set: {
          isVerified: isApproved,
          verificationStatus: nextStatus,
          updatedAt: now,
        },
      }
    );

    await mongoDb.collection('CreatorKYC').updateOne(
      { creatorId: existingCreator._id },
      {
        $set: {
          status: nextStatus,
          reviewedBy: adminId,
          reviewedAt: now,
          rejectionReason: rejectionReason || null,
          updatedAt: now,
        },
        $setOnInsert: {
          creatorId: existingCreator._id,
          idDocType: 'PAN',
          idDocUrl: existingCreator.idDocUrl || '',
          idDocName: existingCreator.idDocName || '',
          submittedAt: now,
        },
      },
      { upsert: true }
    );

    await this.logAction(
      adminId,
      `CREATOR_KYC_${status}`,
      'CREATOR',
      existingCreator._id.toString(),
      `KYC outcome: ${status}. ${rejectionReason ? `Reason: ${rejectionReason}` : ''}`
    );

    return {
      ...existingCreator,
      id: existingCreator._id.toString(),
      isVerified: isApproved,
      verificationStatus: nextStatus,
    };
  }

  /**
   * Bookings Master Ledger
   */
  async listAllBookings() {
    return await prisma.booking.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        fan: { select: { name: true, userId: true } },
        creator: { select: { name: true, handle: true, category: true } },
        invoice: true,
        payment: true,
        escrow: true,
      },
    });
  }

  /**
   * Payments & Escrow Ledger
   */
  async listPaymentsAndEscrow() {
    const [payments, escrows, payouts] = await Promise.all([
      prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          booking: {
            include: {
              fan: { select: { name: true } },
              creator: { select: { name: true } },
            },
          },
        },
      }),
      prisma.escrowTransaction.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          creator: { select: { name: true } },
          booking: { select: { bookingRef: true } },
        },
      }),
      prisma.payoutRequest.findMany({
        orderBy: { requestedAt: 'desc' },
        include: {
          creator: { select: { name: true, handle: true } },
        },
      }),
    ]);

    return { payments, escrows, payouts };
  }

  /**
   * Commission Settings
   */
  async getSettings() {
    let settings = await prisma.commissionSettings.findFirst();
    if (!settings) {
      settings = await prisma.commissionSettings.create({
        data: {
          commissionRatePercent: 15.0,
          minPayoutAmount: 500.0,
          gstRatePercent: 18.0,
          requireVerificationForBooking: true,
        },
      });
    }
    return settings;
  }

  async updateSettings(adminId: string, data: {
    commissionRatePercent?: number;
    minPayoutAmount?: number;
    gstRatePercent?: number;
    requireVerificationForBooking?: boolean;
  }) {
    const current = await this.getSettings();
    const updated = await prisma.commissionSettings.update({
      where: { id: current.id },
      data,
    });

    await this.logAction(adminId, 'SETTINGS_UPDATE', 'SYSTEM', current.id, JSON.stringify(data));
    return updated;
  }

  /**
   * Grievance Desk
   */
  async listAllGrievances() {
    return await prisma.grievance.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        submitter: { select: { email: true, role: true } },
        booking: { select: { bookingRef: true, amount: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { email: true, role: true } } },
        },
      },
    });
  }

  /**
   * Moderation Items (Flagged reviews & content)
   */
  async listFlaggedContent() {
    return await prisma.review.findMany({
      where: { isFlagged: true },
      orderBy: { createdAt: 'desc' },
      include: {
        fan: { select: { name: true } },
        creator: { select: { name: true } },
      },
    });
  }

  async moderateReview(adminId: string, reviewId: string, isHidden: boolean, actionReason?: string) {
    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: { isHidden },
    });

    await this.logAction(adminId, isHidden ? 'REVIEW_HIDDEN' : 'REVIEW_UNHIDDEN', 'REVIEW', reviewId, actionReason);
    return updated;
  }

  /**
   * Broadcast Announcements
   */
  async createAnnouncement(adminId: string, title: string, message: string, targetAudience: string) {
    const ann = await prisma.announcement.create({
      data: {
        title,
        message,
        targetAudience,
        senderId: adminId,
      },
    });

    await this.logAction(adminId, 'ANNOUNCEMENT_BROADCAST', 'ANNOUNCEMENT', ann.id, `Title: ${title}`);
    return ann;
  }

  async listAnnouncements() {
    return await prisma.announcement.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Immutable Audit Logs
   */
  async listAuditLogs() {
    return await prisma.auditLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 100,
      include: {
        admin: { select: { email: true } },
      },
    });
  }

  /**
   * Refund a Booking and update Payment / Escrow
   */
  async refundBooking(adminId: string, bookingId: string, reason: string) {
    const booking = await prisma.booking.findFirst({
      where: { OR: [{ id: bookingId }, { bookingRef: bookingId }] },
      include: { payment: true, escrow: true },
    });
    if (!booking) throw new HttpError('Booking not found.', 404);
    if (booking.paymentStatus === 'REFUNDED') {
      throw new HttpError('Booking has already been refunded.', 400);
    }

    const refundRef = `REF-${Math.floor(100000 + Math.random() * 900000)}`;
    if (booking.payment) {
      await prisma.refund.create({
        data: {
          bookingId: booking.id,
          paymentId: booking.payment.id,
          amount: booking.amount,
          reason,
          status: 'REFUNDED',
        },
      });
      await prisma.payment.update({
        where: { id: booking.payment.id },
        data: { status: 'REFUNDED' },
      });
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { bookingStatus: 'CANCELLED', paymentStatus: 'REFUNDED' },
    });

    if (booking.escrow && booking.escrow.status === 'HELD') {
      await prisma.escrowTransaction.update({
        where: { id: booking.escrow.id },
        data: { status: 'REFUNDED', releaseDate: new Date() },
      });
      await prisma.creatorWallet.updateMany({
        where: { creatorId: booking.creatorId },
        data: { escrowBalance: { decrement: booking.escrow.netCreatorAmount } },
      });
    }

    await this.logAction(adminId, 'PROCESS_REFUND', 'BOOKING', booking.bookingRef, `Refund ${refundRef}: ${reason}`);
    return { booking: updated, refundRef };
  }

  /**
   * Moderate Creator Gallery Media
   */
  async moderateMedia(adminId: string, mediaId: string, isVisible: boolean, reason?: string) {
    if (!isVisible) {
      await prisma.creatorMedia.deleteMany({ where: { id: mediaId } });
    }
    await this.logAction(adminId, isVisible ? 'MEDIA_APPROVED' : 'MEDIA_REMOVED', 'CREATOR_MEDIA', mediaId, reason);
    return { id: mediaId, isVisible };
  }

  /**
   * Admin Staff & RBAC Directory
   */
  async listStaff() {
    return await prisma.user.findMany({
      where: { role: Role.ADMIN },
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, status: true, createdAt: true },
    });
  }

  async createStaff(adminId: string, data: { email: string; password: string }) {
    const cleanEmail = data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) throw new HttpError('An account with this email already exists.', 409);

    const passwordHash = await bcrypt.hash(data.password, 10);
    const created = await prisma.user.create({
      data: { email: cleanEmail, passwordHash, role: Role.ADMIN, status: UserStatus.ACTIVE },
      select: { id: true, email: true, status: true, createdAt: true },
    });

    await this.logAction(adminId, 'CREATE_ADMIN_STAFF', 'USER', created.id, `Provisioned admin ${cleanEmail}`);
    return created;
  }
}

export const adminService = new AdminService();

import { prisma } from '../config/prisma';
import { VerificationStatus, UserStatus } from '../config/prisma';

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

    return await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        fanProfile: true,
        creatorProfile: true,
      },
    });
  }

  /**
   * Update User Status (ACTIVE, SUSPENDED, DEACTIVATED)
   */
  async updateUserStatus(adminId: string, userId: string, status: UserStatus, reason?: string) {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status },
    });

    await this.logAction(adminId, `USER_STATUS_CHANGE_${status}`, 'USER', userId, `Reason: ${reason || 'N/A'}`);
    return updated;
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
   * Approve or Reject Creator KYC
   */
  async verifyCreatorKyc(adminId: string, creatorId: string, status: 'APPROVED' | 'REJECTED', rejectionReason?: string) {
    return await prisma.$transaction(async (tx) => {
      const isApproved = status === 'APPROVED';

      const updatedCreator = await tx.creatorProfile.update({
        where: { id: creatorId },
        data: {
          isVerified: isApproved,
          verificationStatus: isApproved ? VerificationStatus.APPROVED : VerificationStatus.REJECTED,
        },
      });

      await tx.creatorKYC.upsert({
        where: { creatorId },
        create: {
          creatorId,
          idDocType: 'PAN',
          idDocUrl: '',
          idDocName: '',
          status: isApproved ? VerificationStatus.APPROVED : VerificationStatus.REJECTED,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason,
        },
        update: {
          status: isApproved ? VerificationStatus.APPROVED : VerificationStatus.REJECTED,
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason,
        },
      });

      await this.logAction(
        adminId,
        `CREATOR_KYC_${status}`,
        'CREATOR',
        creatorId,
        `KYC outcome: ${status}. ${rejectionReason ? `Reason: ${rejectionReason}` : ''}`
      );

      return updatedCreator;
    });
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
}

export const adminService = new AdminService();

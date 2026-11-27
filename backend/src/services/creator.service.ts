import { prisma } from '../config/prisma';
import { VerificationStatus } from '../config/prisma';

export class CreatorService {
  /**
   * Update profile info
   */
  async updateProfile(creatorId: string, data: {
    name?: string;
    avatar?: string;
    bio?: string;
    category?: string;
    dob?: string;
    age?: number;
    social?: { instagram?: string; youtube?: string; twitter?: string; linkedin?: string };
  }) {
    const updateData: any = {};
    if (data.name) updateData.name = data.name;
    if (data.avatar) updateData.avatar = data.avatar;
    if (data.bio !== undefined) updateData.bio = data.bio;
    if (data.category) updateData.category = data.category;
    if (data.dob) updateData.dob = data.dob;
    if (data.age) updateData.age = data.age;

    return await prisma.creatorProfile.update({
      where: { id: creatorId },
      data: {
        ...updateData,
        ...(data.social && {
          socialLinks: {
            upsert: {
              create: data.social,
              update: data.social,
            },
          },
        }),
      },
      include: {
        socialLinks: true,
        callPricing: true,
      },
    });
  }

  /**
   * Update Call Pricing
   */
  async updatePricing(creatorId: string, pricingData: any) {
    return await prisma.callPricing.upsert({
      where: { creatorId },
      create: {
        creatorId,
        ...pricingData,
      },
      update: pricingData,
    });
  }

  /**
   * Update Availability
   */
  async updateAvailability(creatorId: string, slots: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    isActive: boolean;
  }>) {
    await prisma.creatorAvailability.deleteMany({
      where: { creatorId },
    });

    const created = await Promise.all(
      slots.map((s) =>
        prisma.creatorAvailability.create({
          data: {
            creatorId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
            isActive: s.isActive,
          },
        })
      )
    );

    return created;
  }

  /**
   * Submit KYC document
   */
  async submitKyc(creatorId: string, docData: {
    idDocType: string;
    idDocUrl: string;
    idDocName: string;
  }) {
    const kyc = await prisma.creatorKYC.upsert({
      where: { creatorId },
      create: {
        creatorId,
        idDocType: docData.idDocType,
        idDocUrl: docData.idDocUrl,
        idDocName: docData.idDocName,
        status: VerificationStatus.PENDING,
      },
      update: {
        idDocType: docData.idDocType,
        idDocUrl: docData.idDocUrl,
        idDocName: docData.idDocName,
        status: VerificationStatus.PENDING,
        rejectionReason: null,
        submittedAt: new Date(),
      },
    });

    await prisma.creatorProfile.update({
      where: { id: creatorId },
      data: {
        verificationStatus: VerificationStatus.PENDING,
        idDocName: docData.idDocName,
        idDocUrl: docData.idDocUrl,
      },
    });

    return kyc;
  }

  /**
   * Add portfolio media item
   */
  async addMedia(creatorId: string, data: { title: string; description?: string; url: string; type: 'IMAGE' | 'VIDEO' }) {
    return await prisma.creatorMedia.create({
      data: {
        creatorId,
        title: data.title,
        description: data.description,
        url: data.url,
        type: data.type,
      },
    });
  }

  /**
   * Delete portfolio media item
   */
  async deleteMedia(creatorId: string, mediaId: string) {
    await prisma.creatorMedia.deleteMany({
      where: { id: mediaId, creatorId },
    });
    return { deleted: true };
  }

  /**
   * Get Creator Studio Overview Metrics
   */
  async getStudioStats(creatorId: string) {
    const [profile, wallet, bookings, upcomingBookings] = await Promise.all([
      prisma.creatorProfile.findUnique({
        where: { id: creatorId },
        include: { callPricing: true, kycRecord: true, socialLinks: true },
      }),
      prisma.creatorWallet.findUnique({
        where: { creatorId },
      }),
      prisma.booking.count({
        where: { creatorId, bookingStatus: 'COMPLETED' },
      }),
      prisma.booking.findMany({
        where: {
          creatorId,
          bookingStatus: 'CONFIRMED',
        },
        orderBy: [{ scheduledDate: 'asc' }, { scheduledTime: 'asc' }],
        take: 5,
        include: {
          fan: { select: { name: true, avatar: true } },
        },
      }),
    ]);

    return {
      profile,
      wallet: wallet || {
        totalEarned: 0,
        escrowBalance: 0,
        availableBalance: 0,
        withdrawnAmount: 0,
      },
      completedCallsCount: bookings,
      upcomingBookings,
    };
  }
}

export const creatorService = new CreatorService();

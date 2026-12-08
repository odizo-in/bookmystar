import { prisma, VerificationStatus } from '../config/prisma';
import { getMongoDb, ObjectId } from '../config/mongoDirect';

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

    const mongoDb = await getMongoDb();
    const creatorObjId = new ObjectId(creatorId);
    const now = new Date();

    if (Object.keys(updateData).length > 0) {
      await mongoDb.collection('CreatorProfile').updateOne(
        { _id: creatorObjId },
        { $set: { ...updateData, updatedAt: now } }
      );
    }

    if (data.social) {
      await mongoDb.collection('SocialLinks').updateOne(
        { creatorId: creatorObjId },
        { $set: { ...data.social, updatedAt: now }, $setOnInsert: { creatorId: creatorObjId, createdAt: now } },
        { upsert: true }
      );
    }

    return await prisma.creatorProfile.findUnique({
      where: { id: creatorId },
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
    const mongoDb = await getMongoDb();
    const creatorObjId = new ObjectId(creatorId);
    const now = new Date();

    await mongoDb.collection('CallPricing').updateOne(
      { creatorId: creatorObjId },
      { $set: { ...pricingData, updatedAt: now }, $setOnInsert: { creatorId: creatorObjId, createdAt: now } },
      { upsert: true }
    );
    return await mongoDb.collection('CallPricing').findOne({ creatorId: creatorObjId });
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
    const mongoDb = await getMongoDb();
    const creatorObjId = new ObjectId(creatorId);
    const now = new Date();

    await mongoDb.collection('CreatorAvailability').deleteMany({ creatorId: creatorObjId });
    if (slots.length > 0) {
      const docs = slots.map((s) => ({
        creatorId: creatorObjId,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        isActive: s.isActive,
        createdAt: now,
        updatedAt: now,
      }));
      await mongoDb.collection('CreatorAvailability').insertMany(docs);
      return docs;
    }
    return [];
  }

  /**
   * Submit KYC document
   */
  async submitKyc(creatorId: string, docData: {
    idDocType: string;
    idDocUrl: string;
    idDocName: string;
  }) {
    const mongoDb = await getMongoDb();
    const creatorObjId = new ObjectId(creatorId);
    const now = new Date();

    await mongoDb.collection('CreatorKYC').updateOne(
      { creatorId: creatorObjId },
      {
        $set: {
          idDocType: docData.idDocType,
          idDocUrl: docData.idDocUrl,
          idDocName: docData.idDocName,
          status: VerificationStatus.PENDING,
          rejectionReason: null,
          submittedAt: now,
          updatedAt: now,
        },
        $setOnInsert: { creatorId: creatorObjId, createdAt: now },
      },
      { upsert: true }
    );

    await mongoDb.collection('CreatorProfile').updateOne(
      { _id: creatorObjId },
      {
        $set: {
          verificationStatus: VerificationStatus.PENDING,
          idDocName: docData.idDocName,
          idDocUrl: docData.idDocUrl,
          updatedAt: now,
        },
      }
    );

    return await mongoDb.collection('CreatorKYC').findOne({ creatorId: creatorObjId });
  }

  /**
   * Add portfolio media item
   */
  async addMedia(creatorId: string, data: { title: string; description?: string; url: string; type: 'IMAGE' | 'VIDEO' }) {
    const mongoDb = await getMongoDb();
    const now = new Date();
    const doc = {
      creatorId: new ObjectId(creatorId),
      title: data.title,
      description: data.description || '',
      url: data.url,
      type: data.type,
      isVisible: true,
      createdAt: now,
      updatedAt: now,
    };
    const res = await mongoDb.collection('CreatorMedia').insertOne(doc);
    return { id: res.insertedId.toString(), ...doc };
  }

  /**
   * Delete portfolio media item
   */
  async deleteMedia(creatorId: string, mediaId: string) {
    const mongoDb = await getMongoDb();
    if (/^[0-9a-fA-F]{24}$/.test(mediaId)) {
      await mongoDb.collection('CreatorMedia').deleteMany({
        _id: new ObjectId(mediaId),
        creatorId: new ObjectId(creatorId),
      });
    }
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

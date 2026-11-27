import { prisma } from '../config/prisma';
import { INITIAL_INFLUENCERS } from '../data/mockData';
import { HttpError } from '../middleware/error.middleware';

export class MarketplaceService {
  /**
   * Search and filter verified creators for the public marketplace
   */
  async listCreators(params: {
    category?: string;
    search?: string;
    callType?: 'voice' | 'video' | 'all';
    minRating?: number;
    sortBy?: 'rating' | 'reviews' | 'earnings';
    page?: number;
    limit?: number;
  }) {
    const page = params.page || 1;
    const limit = params.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      isVerified: true,
    };

    if (params.category && params.category !== 'All') {
      where.category = {
        equals: params.category,
        mode: 'insensitive',
      };
    }

    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { handle: { contains: params.search, mode: 'insensitive' } },
        { bio: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    if (params.callType === 'voice') {
      where.callPricing = { voiceEnabled: true };
    } else if (params.callType === 'video') {
      where.callPricing = { videoEnabled: true };
    }

    if (params.minRating) {
      where.rating = { gte: params.minRating };
    }

    let orderBy: any = { rating: 'desc' };
    if (params.sortBy === 'reviews') {
      orderBy = { reviewCount: 'desc' };
    } else if (params.sortBy === 'earnings') {
      orderBy = { totalEarnings: 'desc' };
    }

    const [creators, total] = await Promise.all([
      prisma.creatorProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          callPricing: true,
          socialLinks: true,
          availability: true,
          _count: {
            select: { reviews: true },
          },
        },
      }),
      prisma.creatorProfile.count({ where }),
    ]);

    const enrichedCreators = creators.map((c: any) => {
      const cleanHandle = (c.handle || '').replace(/^@/, '').toLowerCase();
      const match = INITIAL_INFLUENCERS.find(
        m => m.handle.replace(/^@/, '').toLowerCase() === cleanHandle ||
          m.name.toLowerCase() === (c.name || '').toLowerCase()
      );
      return {
        ...c,
        coverImage: c.coverImage || match?.coverImage || 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&auto=format&fit=crop&q=80',
      };
    });

    return {
      creators: enrichedCreators,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get public creator profile by handle or ID
   */
  async getCreatorDetails(identifier: string) {
    const cleanHandle = identifier.startsWith('@') ? identifier.substring(1) : identifier;

    const creator = await prisma.creatorProfile.findFirst({
      where: {
        OR: [{ id: identifier }, { handle: cleanHandle }],
      },
      include: {
        callPricing: true,
        socialLinks: true,
        media: true,
        availability: true,
        availabilityExceptions: true,
        reviews: {
          where: { isHidden: false },
          take: 10,
          orderBy: { createdAt: 'desc' },
          include: {
            fan: {
              select: { name: true, avatar: true },
            },
          },
        },
      },
    });

    if (!creator) {
      throw new HttpError('Creator profile not found.', 404);
    }

    return creator;
  }

  /**
   * Get all active categories with counts
   */
  async getCategories() {
    return await prisma.category.findMany({
      orderBy: { name: 'asc' },
    });
  }
}

export const marketplaceService = new MarketplaceService();

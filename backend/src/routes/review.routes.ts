import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { authenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { HttpError } from '../middleware/error.middleware';

const router = Router();

const createReviewSchema = z.object({
  body: z.object({
    bookingRef: z.string().min(1),
    creatorId: z.string().min(1),
    rating: z.number().int().min(1).max(5),
    comment: z.string().min(1).max(1000),
  }),
});

router.get('/creator/:creatorId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { creatorId: req.params.creatorId, isHidden: false },
      orderBy: { createdAt: 'desc' },
      include: {
        fan: { select: { name: true, avatar: true } },
      },
    });
    res.status(200).json({ success: true, data: reviews });
  } catch (error) {
    next(error);
  }
});

router.post('/', authenticateJwt, validateRequest(createReviewSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fanId = req.user?.profileId;
    if (!fanId || req.user?.role !== 'FAN') {
      throw new HttpError('Only authenticated fans can submit reviews.', 403);
    }

    const { bookingRef, creatorId, rating, comment } = req.body;
    const booking = await prisma.booking.findUnique({ where: { bookingRef } });
    if (!booking || booking.fanId !== fanId) {
      throw new HttpError('Booking not found or does not belong to you.', 403);
    }

    const review = await prisma.review.upsert({
      where: { bookingId: booking.id },
      update: { rating, comment },
      create: {
        bookingId: booking.id,
        fanId,
        creatorId: booking.creatorId || creatorId,
        rating,
        comment,
      },
    });

    const stats = await prisma.review.aggregate({
      where: { creatorId: booking.creatorId, isHidden: false },
      _avg: { rating: true },
      _count: { id: true },
    });

    await prisma.creatorProfile.update({
      where: { id: booking.creatorId },
      data: {
        rating: Number((stats._avg.rating || rating).toFixed(1)),
        reviewCount: stats._count.id,
      },
    });

    res.status(201).json({ success: true, data: review });
  } catch (error) {
    next(error);
  }
});

export default router;

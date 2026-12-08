import { Router } from 'express';
import { getMongoDb } from '../config/mongoDirect';
import authRoutes from './auth.routes';
import marketplaceRoutes from './marketplace.routes';
import creatorRoutes from './creator.routes';
import bookingRoutes from './booking.routes';
import paymentRoutes from './payment.routes';
import payoutRoutes from './payout.routes';
import callRoutes from './call.routes';
import grievanceRoutes from './grievance.routes';
import adminRoutes from './admin.routes';
import reviewRoutes from './review.routes';
import notificationRoutes from './notification.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/marketplace', marketplaceRoutes);
router.use('/creator', creatorRoutes);
router.use('/bookings', bookingRoutes);
router.use('/payments', paymentRoutes);
router.use('/payouts', payoutRoutes);
router.use('/calls', callRoutes);
router.use('/grievances', grievanceRoutes);
router.use('/reviews', reviewRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);

// Health check endpoint (verifies database connectivity)
router.get('/health', async (_req, res) => {
  try {
    const db = await getMongoDb();
    await db.command({ ping: 1 });
    res.status(200).json({
      status: 'healthy',
      service: 'BookMyStar API Engine',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(503).json({
      status: 'degraded',
      service: 'BookMyStar API Engine',
      database: 'disconnected',
      error: err?.message || 'Database ping failed',
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;

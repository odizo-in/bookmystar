import { Router } from 'express';
import { adminController } from '../controllers/admin.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { updatePayoutStatusSchema } from '../validators/payout.validator';

const router = Router();

router.use(authenticateJwt);
router.use(requireAdmin);

// 1. Dashboard Overview
router.get('/overview', (req, res, next) => adminController.getDashboardOverview(req, res, next));

// 2. User Directory
router.get('/users', (req, res, next) => adminController.listUsers(req, res, next));
router.put('/users/:id/status', (req, res, next) => adminController.updateUserStatus(req, res, next));

// 3. Creator Verification & KYC
router.get('/creators', (req, res, next) => adminController.listCreators(req, res, next));
router.post('/creators/:id/kyc', (req, res, next) => adminController.verifyCreatorKyc(req, res, next));

// 4. Bookings Master Ledger
router.get('/bookings', (req, res, next) => adminController.listBookings(req, res, next));

// 5. Payments, Escrow & Payouts
router.get('/payments', (req, res, next) => adminController.listPaymentsAndEscrow(req, res, next));
router.put('/payouts/:id', validateRequest(updatePayoutStatusSchema), (req, res, next) => adminController.updatePayoutStatus(req, res, next));

// 6. Commission & Settings Rules
router.get('/settings', (req, res, next) => adminController.getSettings(req, res, next));
router.put('/settings', (req, res, next) => adminController.updateSettings(req, res, next));

// 7. Grievances Desk
router.get('/grievances', (req, res, next) => adminController.listGrievances(req, res, next));

// 8. Content Moderation
router.get('/moderation', (req, res, next) => adminController.listFlaggedContent(req, res, next));
router.put('/moderation/:id', (req, res, next) => adminController.moderateReview(req, res, next));

// 9. Announcements
router.get('/announcements', (req, res, next) => adminController.listAnnouncements(req, res, next));
router.post('/announcements', (req, res, next) => adminController.createAnnouncement(req, res, next));

// 10. Audit Logs
router.get('/audit-logs', (req, res, next) => adminController.listAuditLogs(req, res, next));

export default router;

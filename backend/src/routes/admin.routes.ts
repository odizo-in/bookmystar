import { Router } from 'express';
import { z } from 'zod';
import { adminController } from '../controllers/admin.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { updatePayoutStatusSchema } from '../validators/payout.validator';

const router = Router();

const userStatusSchema = z.object({ body: z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']), reason: z.string().optional() }) });
const kycSchema = z.object({ body: z.object({ status: z.enum(['APPROVED', 'REJECTED']), rejectionReason: z.string().optional() }) });
const settingsSchema = z.object({ body: z.object({ commissionRatePercent: z.number().min(0).max(100).optional(), minPayoutAmount: z.number().min(0).optional(), gstRatePercent: z.number().min(0).max(100).optional(), requireVerificationForBooking: z.boolean().optional() }) });
const moderateReviewSchema = z.object({ body: z.object({ isHidden: z.boolean(), actionReason: z.string().optional() }) });
const announcementSchema = z.object({ body: z.object({ title: z.string().min(1), message: z.string().min(1), targetAudience: z.string().default('ALL') }) });
const refundSchema = z.object({ body: z.object({ reason: z.string().min(1) }) });
const grievanceStatusSchema = z.object({ body: z.object({ status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED', 'DISMISSED']), internalNotes: z.string().optional() }) });
const staffSchema = z.object({ body: z.object({ email: z.string().email(), password: z.string().min(6) }) });

router.use(authenticateJwt);
router.use(requireAdmin);

// 1. Dashboard Overview
router.get('/overview', (req, res, next) => adminController.getDashboardOverview(req, res, next));

// 2. User Directory
router.get('/users', (req, res, next) => adminController.listUsers(req, res, next));
router.put('/users/:id/status', validateRequest(userStatusSchema), (req, res, next) => adminController.updateUserStatus(req, res, next));

// 3. Creator Verification & KYC
router.get('/creators', (req, res, next) => adminController.listCreators(req, res, next));
router.post('/creators/:id/kyc', validateRequest(kycSchema), (req, res, next) => adminController.verifyCreatorKyc(req, res, next));

// 4. Bookings Master Ledger & Refunds
router.get('/bookings', (req, res, next) => adminController.listBookings(req, res, next));
router.post('/bookings/:id/refund', validateRequest(refundSchema), (req, res, next) => adminController.refundBooking(req, res, next));

// 5. Payments, Escrow & Payouts
router.get('/payments', (req, res, next) => adminController.listPaymentsAndEscrow(req, res, next));
router.put('/payouts/:id', validateRequest(updatePayoutStatusSchema), (req, res, next) => adminController.updatePayoutStatus(req, res, next));

// 6. Commission & Settings Rules
router.get('/settings', (req, res, next) => adminController.getSettings(req, res, next));
router.put('/settings', validateRequest(settingsSchema), (req, res, next) => adminController.updateSettings(req, res, next));

// 7. Grievances Desk
router.get('/grievances', (req, res, next) => adminController.listGrievances(req, res, next));
router.put('/grievances/:id', validateRequest(grievanceStatusSchema), (req, res, next) => adminController.updateGrievanceStatus(req, res, next));

// 8. Content Moderation
router.get('/moderation', (req, res, next) => adminController.listFlaggedContent(req, res, next));
router.put('/moderation/:id', validateRequest(moderateReviewSchema), (req, res, next) => adminController.moderateReview(req, res, next));
router.put('/media/:id', (req, res, next) => adminController.moderateMedia(req, res, next));

// 9. Announcements
router.get('/announcements', (req, res, next) => adminController.listAnnouncements(req, res, next));
router.post('/announcements', validateRequest(announcementSchema), (req, res, next) => adminController.createAnnouncement(req, res, next));

// 10. Audit Logs & Staff RBAC
router.get('/audit-logs', (req, res, next) => adminController.listAuditLogs(req, res, next));
router.get('/staff', (req, res, next) => adminController.listStaff(req, res, next));
router.post('/staff', validateRequest(staffSchema), (req, res, next) => adminController.createStaff(req, res, next));

export default router;

import { Router } from 'express';
import { bookingController } from '../controllers/booking.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { lockSlotSchema, checkoutSchema } from '../validators/booking.validator';

const router = Router();

router.get('/calculate-price', (req, res, next) => bookingController.calculatePrice(req, res, next));
router.get('/creator/:creatorId', (req, res, next) => bookingController.getCreatorBookings(req, res, next));

router.post('/lock-slot', authenticateJwt, validateRequest(lockSlotSchema), (req, res, next) => bookingController.lockSlot(req, res, next));
router.post('/release-slot', authenticateJwt, (req, res, next) => bookingController.releaseSlot(req, res, next));
router.post('/checkout', authenticateJwt, validateRequest(checkoutSchema), (req, res, next) => bookingController.checkout(req, res, next));
router.get('/my-bookings', authenticateJwt, (req, res, next) => bookingController.getMyBookings(req, res, next));

router.post('/:id/accept', authenticateJwt, (req, res, next) => bookingController.acceptBooking(req, res, next));
router.post('/:id/reject', authenticateJwt, (req, res, next) => bookingController.rejectBooking(req, res, next));
router.put('/:id/status', authenticateJwt, (req, res, next) => bookingController.updateBookingStatus(req, res, next));

export default router;

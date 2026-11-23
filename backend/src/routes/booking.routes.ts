import { Router } from 'express';
import { bookingController } from '../controllers/booking.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { lockSlotSchema, checkoutSchema } from '../validators/booking.validator';

const router = Router();

router.get('/calculate-price', (req, res, next) => bookingController.calculatePrice(req, res, next));

router.use(authenticateJwt);

router.post('/lock-slot', validateRequest(lockSlotSchema), (req, res, next) => bookingController.lockSlot(req, res, next));
router.post('/release-slot', (req, res, next) => bookingController.releaseSlot(req, res, next));
router.post('/checkout', validateRequest(checkoutSchema), (req, res, next) => bookingController.checkout(req, res, next));
router.get('/my-bookings', (req, res, next) => bookingController.getMyBookings(req, res, next));

export default router;

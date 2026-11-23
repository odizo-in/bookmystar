import { Router } from 'express';
import { paymentController } from '../controllers/payment.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { verifyPaymentSchema } from '../validators/booking.validator';

const router = Router();

router.post('/verify', authenticateJwt, validateRequest(verifyPaymentSchema), (req, res, next) => paymentController.verifyPayment(req, res, next));
router.get('/invoice/:bookingRef', authenticateJwt, (req, res, next) => paymentController.getInvoice(req, res, next));
router.post('/webhook', (req, res) => paymentController.handleWebhook(req, res));

export default router;

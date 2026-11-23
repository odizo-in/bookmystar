import { Router } from 'express';
import { payoutController } from '../controllers/payout.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { requireCreator } from '../middleware/role.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { requestPayoutSchema } from '../validators/payout.validator';

const router = Router();

router.use(authenticateJwt);
router.use(requireCreator);

router.post('/request', validateRequest(requestPayoutSchema), (req, res, next) => payoutController.requestPayout(req, res, next));
router.get('/my-payouts', (req, res, next) => payoutController.getMyPayouts(req, res, next));

export default router;

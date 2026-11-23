import { Router } from 'express';
import { callController } from '../controllers/call.controller';
import { authenticateJwt } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticateJwt);

router.get('/token/:bookingRef', (req, res, next) => callController.getRoomToken(req, res, next));
router.post('/end/:roomName', (req, res, next) => callController.endCallSession(req, res, next));

export default router;

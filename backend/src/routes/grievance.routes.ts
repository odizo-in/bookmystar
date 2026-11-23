import { Router } from 'express';
import { grievanceController } from '../controllers/grievance.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { createGrievanceSchema, replyGrievanceSchema } from '../validators/grievance.validator';

const router = Router();

router.use(authenticateJwt);

router.post('/', validateRequest(createGrievanceSchema), (req, res, next) => grievanceController.createTicket(req, res, next));
router.get('/my-tickets', (req, res, next) => grievanceController.getMyTickets(req, res, next));
router.post('/:id/reply', validateRequest(replyGrievanceSchema), (req, res, next) => grievanceController.replyTicket(req, res, next));

export default router;

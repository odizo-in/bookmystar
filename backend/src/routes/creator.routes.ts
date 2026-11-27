import { Router } from 'express';
import { creatorController } from '../controllers/creator.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { requireCreator } from '../middleware/role.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import {
  updateProfileSchema,
  updatePricingSchema,
  updateAvailabilitySchema,
  submitKycSchema,
} from '../validators/creator.validator';

const router = Router();

router.use(authenticateJwt);
router.use(requireCreator);

router.get('/studio/stats', (req, res, next) => creatorController.getStudioStats(req, res, next));
router.put('/profile', validateRequest(updateProfileSchema), (req, res, next) => creatorController.updateProfile(req, res, next));
router.put('/pricing', validateRequest(updatePricingSchema), (req, res, next) => creatorController.updatePricing(req, res, next));
router.put('/availability', validateRequest(updateAvailabilitySchema), (req, res, next) => creatorController.updateAvailability(req, res, next));
router.post('/kyc', validateRequest(submitKycSchema), (req, res, next) => creatorController.submitKyc(req, res, next));
router.post('/media', (req, res, next) => creatorController.addMedia(req, res, next));
router.delete('/media/:id', (req, res, next) => creatorController.deleteMedia(req, res, next));

export default router;

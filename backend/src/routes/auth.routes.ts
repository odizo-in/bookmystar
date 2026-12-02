import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticateJwt } from '../middleware/auth.middleware';
import { validateRequest } from '../middleware/validate.middleware';
import { registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validators/auth.validator';
import { authLimiter } from '../middleware/rateLimiter';

const router = Router();

router.post('/register', authLimiter, validateRequest(registerSchema), (req, res, next) => authController.register(req, res, next));
router.post('/login', authLimiter, validateRequest(loginSchema), (req, res, next) => authController.login(req, res, next));
router.post('/logout', (req, res) => authController.logout(req, res));
router.get('/me', authenticateJwt, (req, res, next) => authController.getMe(req, res, next));
router.post('/forgot-password', authLimiter, validateRequest(forgotPasswordSchema), (req, res, next) => authController.forgotPassword(req, res, next));
router.post('/reset-password', authLimiter, validateRequest(resetPasswordSchema), (req, res, next) => authController.resetPassword(req, res, next));
router.put('/profile', authenticateJwt, (req, res, next) => authController.updateProfile(req, res, next));
router.post('/change-password', authenticateJwt, (req, res, next) => authController.changePassword(req, res, next));
router.post('/deactivate', authenticateJwt, (req, res, next) => authController.deactivateAccount(req, res, next));

export default router;

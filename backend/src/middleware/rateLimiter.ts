import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // Limit each IP to 300 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.',
  },
});

// Temporarily disabled for testing; restore rateLimit({ windowMs: 15 * 60 * 1000, max: 20, ... }) before production
export const authLimiter = (_req: Request, _res: Response, next: NextFunction): void => {
  next();
};
import { Request, Response, NextFunction } from 'express';

export const requireRoles = (allowedRoles: Array<'FAN' | 'CREATOR' | 'ADMIN'>) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Forbidden. This resource requires ${allowedRoles.join(' or ')} privileges.`,
      });
      return;
    }

    next();
  };
};

export const requireAdmin = requireRoles(['ADMIN']);
export const requireCreator = requireRoles(['CREATOR']);
export const requireFan = requireRoles(['FAN']);

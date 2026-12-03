import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { CONSTANTS } from '../config/constants';
import { prisma } from '../config/prisma';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: 'FAN' | 'CREATOR' | 'ADMIN';
  profileId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const authenticateJwt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let token: string | undefined;

    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      token = req.cookies?.[CONSTANTS.TOKEN_COOKIE_NAME];
    }

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Authentication required. No session token provided.',
      });
      return;
    }

    const decoded = jwt.verify(token, ENV.JWT.ACCESS_SECRET) as {
      id: string;
      email: string;
      role: 'FAN' | 'CREATOR' | 'ADMIN';
      profileId?: string;
    };

    // Verify user exists and is active in database
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      include: {
        fanProfile: { select: { id: true } },
        creatorProfile: { select: { id: true } },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      res.status(401).json({
        success: false,
        message: 'User account is inactive or not found.',
      });
      return;
    }

    const profileId = user.role === 'FAN' ? user.fanProfile?.id : user.creatorProfile?.id;

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role as 'FAN' | 'CREATOR' | 'ADMIN',
      profileId,
    };

    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication session.',
    });
  }
};

export const optionalAuthenticateJwt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let token = req.cookies?.[CONSTANTS.TOKEN_COOKIE_NAME];

    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next();
    }

    const decoded = jwt.verify(token, ENV.JWT.ACCESS_SECRET) as {
      id: string;
      email: string;
      role: 'FAN' | 'CREATOR' | 'ADMIN';
      profileId?: string;
    };

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      include: {
        fanProfile: { select: { id: true } },
        creatorProfile: { select: { id: true } },
      },
    });

    if (user && user.status === 'ACTIVE') {
      const profileId = user.role === 'FAN' ? user.fanProfile?.id : user.creatorProfile?.id;
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role as 'FAN' | 'CREATOR' | 'ADMIN',
        profileId,
      };
    }
    next();
  } catch {
    next();
  }
};

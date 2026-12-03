import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma';
import { ENV } from '../config/env';
import { Role, UserStatus, VerificationStatus } from '../config/prisma';
import { getMongoDb, ObjectId } from '../config/mongoDirect';
import { HttpError } from '../middleware/error.middleware';
import { emailService } from '../integrations/notifications/email';

export class AuthService {
  /**
   * Generate access and refresh JWT tokens
   */
  generateTokens(user: { id: string; email: string; role: Role; profileId?: string }) {
    const accessToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role, profileId: user.profileId },
      ENV.JWT.ACCESS_SECRET,
      { expiresIn: '7d' }
    );

    const refreshToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      ENV.JWT.REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    return { accessToken, refreshToken };
  }

  /**
   * Register new user (FAN or CREATOR)
   */
  async register(data: {
    email: string;
    password: string;
    name: string;
    phone?: string;
    role: 'FAN' | 'CREATOR';
    handle?: string;
    category?: string;
  }) {
    const mongoDb = await getMongoDb();
    const cleanEmail = data.email.toLowerCase().trim();

    const existing = await mongoDb.collection('User').findOne({ email: cleanEmail });
    if (existing) {
      throw new HttpError('An account with this email address already exists in the database.', 409);
    }

    let cleanHandle = '';
    if (data.role === 'CREATOR') {
      const rawHandle = (data.handle || data.name.toLowerCase().replace(/[^a-z0-9_]/g, '')).trim();
      cleanHandle = rawHandle.startsWith('@') ? rawHandle.substring(1) : rawHandle;
      if (!cleanHandle) {
        throw new HttpError('A valid creator handle is required.', 400);
      }
      const existingHandle = await mongoDb.collection('CreatorProfile').findOne({
        handle: { $regex: new RegExp(`^${cleanHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      });
      if (existingHandle) {
        throw new HttpError('This creator handle is already taken.', 409);
      }
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const userId = new ObjectId();
    const now = new Date();

    await mongoDb.collection('User').insertOne({
      _id: userId,
      email: cleanEmail,
      phone: data.phone || null,
      passwordHash,
      role: data.role as Role,
      status: UserStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
    });

    let profileId = '';

    if (data.role === 'FAN') {
      const fanId = new ObjectId();
      await mongoDb.collection('FanProfile').insertOne({
        _id: fanId,
        userId,
        name: data.name,
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        bio: 'Fan of leading creators & live interactive call enthusiast.',
        totalSpent: 0,
        bookingsCount: 0,
        createdAt: now,
        updatedAt: now,
      });
      profileId = fanId.toString();
    } else if (data.role === 'CREATOR') {
      const creatorId = new ObjectId();

      await mongoDb.collection('CreatorProfile').insertOne({
        _id: creatorId,
        userId,
        name: data.name,
        handle: cleanHandle,
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
        coverImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200&auto=format&fit=crop&q=80',
        category: data.category || 'General',
        verificationStatus: VerificationStatus.NOT_SUBMITTED,
        isVerified: false,
        rating: 5.0,
        reviewCount: 0,
        totalEarnings: 0,
        createdAt: now,
        updatedAt: now,
      });

      await mongoDb.collection('CallPricing').insertOne({
        _id: new ObjectId(),
        creatorId,
        video10: 499,
        video15: 699,
        video30: 1299,
        video60: 2199,
        voice10: 199,
        voice15: 299,
        voice30: 549,
        voice60: 999,
        videoEnabled: true,
        voiceEnabled: true,
        updatedAt: now,
      });

      await mongoDb.collection('CreatorWallet').insertOne({
        _id: new ObjectId(),
        creatorId,
        totalEarned: 0,
        escrowBalance: 0,
        availableBalance: 0,
        withdrawnAmount: 0,
        updatedAt: now,
      });

      await mongoDb.collection('CreatorSocialLinks').insertOne({
        _id: new ObjectId(),
        creatorId,
        updatedAt: now,
      });

      await mongoDb.collection('CreatorAvailability').insertOne({
        _id: new ObjectId(),
        creatorId,
        availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        timeSlots: ['04:00 PM', '05:30 PM', '07:00 PM'],
        blockedDates: [],
        updatedAt: now,
      });

      profileId = creatorId.toString();
    }

    const tokens = this.generateTokens({
      id: userId.toString(),
      email: cleanEmail,
      role: data.role as Role,
      profileId,
    });

    emailService.sendEmail(
      cleanEmail,
      'Welcome to BookMyStar!',
      `<p>Hi ${data.name},</p><p>Your BookMyStar ${data.role === 'CREATOR' ? 'Creator Studio' : 'Fan'} account is ready.</p>`
    ).catch(() => { });

    return {
      user: {
        id: userId.toString(),
        email: cleanEmail,
        role: data.role,
        name: data.name,
        profileId,
      },
      tokens,
    };
  }

  /**
   * Login user by email, handle, or phone
   */
  async login(emailOrHandle: string, password: string) {
    const cleanId = (emailOrHandle || '').trim().toLowerCase();
    const cleanHandle = cleanId.replace(/^@/, '');
    const digitsOnly = cleanId.replace(/\D/g, '');

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: cleanId, mode: 'insensitive' } },
          { phone: { equals: cleanId, mode: 'insensitive' } },
          ...(digitsOnly.length >= 10
            ? [{ phone: { endsWith: digitsOnly.slice(-10) } }]
            : []),
          { creatorProfile: { handle: { equals: cleanHandle, mode: 'insensitive' } } },
        ],
      },
      include: {
        fanProfile: true,
        creatorProfile: true,
      },
    });

    if (!user) {
      throw new HttpError('User not found in database. Please check your credentials or register.', 404);
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new HttpError('Account is suspended or deactivated. Please contact support.', 403);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new HttpError('Invalid password. Please try again.', 401);
    }

    let profileId: string | undefined;
    let displayName = user.email;

    if (user.role === Role.FAN && user.fanProfile) {
      profileId = user.fanProfile.id;
      displayName = user.fanProfile.name;
    } else if (user.role === Role.CREATOR && user.creatorProfile) {
      profileId = user.creatorProfile.id;
      displayName = user.creatorProfile.name;
    } else if (user.role === Role.ADMIN) {
      displayName = 'Super Admin (Rajesh)';
    }

    const tokens = this.generateTokens({
      id: user.id,
      email: user.email,
      role: user.role,
      profileId,
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        name: displayName,
        profileId,
        creatorProfile: user.creatorProfile,
        fanProfile: user.fanProfile,
      },
      tokens,
    };
  }

  /**
   * Get user by ID
   */
  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        fanProfile: true,
        creatorProfile: {
          include: {
            callPricing: true,
            wallet: true,
            socialLinks: true,
            kycRecord: true,
          },
        },
      },
    });

    if (!user) {
      throw new HttpError('User not found.', 404);
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      fanProfile: user.fanProfile,
      creatorProfile: user.creatorProfile,
    };
  }

  /**
   * Request a password reset token/link
   */
  async forgotPassword(email: string) {
    const cleanEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });

    if (user && user.status === UserStatus.ACTIVE) {
      const resetToken = jwt.sign(
        { id: user.id, purpose: 'password_reset' },
        `${ENV.JWT.ACCESS_SECRET}:${user.passwordHash}`,
        { expiresIn: '15m' }
      );
      const resetUrl = `${ENV.FRONTEND_URL}/auth?resetToken=${encodeURIComponent(resetToken)}`;

      await emailService.sendEmail(
        user.email,
        'BookMyStar — Password Reset Request',
        `<p>Click the link below to reset your BookMyStar password (valid for 15 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`
      );
    }

    return {
      message: 'If an account exists with that email, a password reset link has been sent.',
    };
  }

  /**
   * Reset user password using signed one-time token
   */
  async resetPassword(token: string, newPassword: string) {
    const decoded = jwt.decode(token) as { id?: string; purpose?: string } | null;
    if (!decoded?.id || decoded.purpose !== 'password_reset') {
      throw new HttpError('Invalid or expired password reset token.', 400);
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user) {
      throw new HttpError('Invalid or expired password reset token.', 400);
    }

    try {
      jwt.verify(token, `${ENV.JWT.ACCESS_SECRET}:${user.passwordHash}`);
    } catch {
      throw new HttpError('Invalid or expired password reset token.', 400);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { message: 'Password has been reset successfully. You can now sign in.' };
  }

  /**
   * Update authenticated user's profile (Fan)
   */
  async updateProfile(userId: string, data: { name?: string; phone?: string; avatar?: string; bio?: string }) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { fanProfile: true },
    });
    if (!user) throw new HttpError('User not found.', 404);

    if (data.phone !== undefined) {
      await prisma.user.update({
        where: { id: userId },
        data: { phone: data.phone || null },
      });
    }

    if (user.fanProfile) {
      const updatedFan = await prisma.fanProfile.update({
        where: { userId },
        data: {
          ...(data.name && { name: data.name }),
          ...(data.avatar && { avatar: data.avatar }),
          ...(data.bio !== undefined && { bio: data.bio }),
        },
      });
      return updatedFan;
    }

    return { updated: true };
  }

  /**
   * Change password for authenticated user
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new HttpError('User not found.', 404);

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new HttpError('Current password is incorrect.', 401);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { message: 'Account password updated successfully.' };
  }

  /**
   * Deactivate authenticated user's account
   */
  async deactivateAccount(userId: string) {
    await prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.DEACTIVATED },
    });
    return { message: 'Account deactivated.' };
  }
}

export const authService = new AuthService();

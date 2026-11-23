import { PrismaClient, Role, UserStatus, VerificationStatus, CallType, BookingStatus, PaymentStatus } from '../src/generated/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding BookMyStar Database on MongoDB...');

  const defaultPasswordHash = await bcrypt.hash('Password@123', 10);

  // 1. Super Admin User
  let adminUser = await prisma.user.findUnique({
    where: { email: 'admin@bookmystar.in' },
  });

  if (!adminUser) {
    adminUser = await prisma.user.create({
      data: {
        email: 'admin@bookmystar.in',
        phone: '+91 99999 00000',
        passwordHash: defaultPasswordHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });
    console.log('Created Admin User:', adminUser.email);
  }

  // 2. Commission Settings
  const existingSettings = await prisma.commissionSettings.findFirst();
  if (!existingSettings) {
    await prisma.commissionSettings.create({
      data: {
        commissionRatePercent: 15.0,
        minPayoutAmount: 500.0,
        gstRatePercent: 18.0,
        requireVerificationForBooking: true,
      },
    });
  }

  // 3. Categories
  const categories = [
    { name: 'Gaming', slug: 'gaming', icon: 'Gamepad2', description: 'Esports, battle royale tournaments & game streaming.' },
    { name: 'Music', slug: 'music', icon: 'Music', description: 'Singers, songwriters, producers & vocal coaches.' },
    { name: 'Tech & Coding', slug: 'tech-coding', icon: 'Code', description: 'Engineers, system designers & tech creators.' },
    { name: 'Fitness & Health', slug: 'fitness-health', icon: 'Dumbbell', description: 'Athletes, personal trainers & nutritionists.' },
    { name: 'Comedy & Entertainment', slug: 'comedy', icon: 'Smile', description: 'Standup comics, roasters & content creators.' },
    { name: 'Business & Finance', slug: 'business-finance', icon: 'TrendingUp', description: 'Investors, entrepreneurs & chartered accountants.' },
  ];

  for (const cat of categories) {
    const foundCat = await prisma.category.findUnique({ where: { slug: cat.slug } });
    if (!foundCat) {
      await prisma.category.create({ data: cat });
    }
  }

  // 4. Fan Users
  const fansData = [
    {
      email: 'aarav.sharma@gmail.com',
      phone: '+91 98201 44810',
      name: 'Aarav Sharma',
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      bio: 'Gaming enthusiast & esports spectator.',
      totalSpent: 3497.0,
      bookingsCount: 5,
    },
    {
      email: 'priya.m@outlook.com',
      phone: '+91 98450 19321',
      name: 'Priya Mehra',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
      bio: 'Acoustic music lover & indie singer.',
      totalSpent: 1298.0,
      bookingsCount: 2,
    },
  ];

  for (const f of fansData) {
    let u = await prisma.user.findUnique({ where: { email: f.email } });
    if (!u) {
      u = await prisma.user.create({
        data: {
          email: f.email,
          phone: f.phone,
          passwordHash: defaultPasswordHash,
          role: Role.FAN,
          status: UserStatus.ACTIVE,
        },
      });

      await prisma.fanProfile.create({
        data: {
          userId: u.id,
          name: f.name,
          avatar: f.avatar,
          bio: f.bio,
          totalSpent: f.totalSpent,
          bookingsCount: f.bookingsCount,
        },
      });
      console.log('Created Fan:', f.name);
    }
  }

  // 5. Creator Users
  const creatorsData = [
    {
      email: 'vikram.vortex@esportsmail.com',
      phone: '+91 98201 44820',
      name: 'Vikram Rajput',
      handle: 'vortex_esports',
      avatar: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
      bio: 'Pro Esports athlete & battle royale tournament MVP. Book a call for 1-on-1 gameplay analysis, squad tactics, and streaming career guidance.',
      category: 'Gaming',
      isVerified: true,
      verificationStatus: VerificationStatus.APPROVED,
      dob: '1998-05-14',
      age: 28,
      rating: 4.9,
      reviewCount: 42,
      totalEarnings: 24800.0,
      pricing: {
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
      },
    },
    {
      email: 'ananya.roy@acoustics.in',
      phone: '+91 97112 30912',
      name: 'Ananya Roy',
      handle: 'ananya_acoustics',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
      bio: 'Singer-songwriter & vocal coach with 1.2M listeners. Let’s collaborate on songwriting, vocal warmup techniques, or industry release strategies.',
      category: 'Music',
      isVerified: true,
      verificationStatus: VerificationStatus.APPROVED,
      dob: '1999-11-20',
      age: 26,
      rating: 5.0,
      reviewCount: 31,
      totalEarnings: 18950.0,
      pricing: {
        video10: 599,
        video15: 799,
        video30: 1499,
        video60: 2499,
        voice10: 249,
        voice15: 349,
        voice30: 649,
        voice60: 1199,
        videoEnabled: true,
        voiceEnabled: true,
      },
    },
  ];

  for (const c of creatorsData) {
    let u = await prisma.user.findUnique({ where: { email: c.email } });
    if (!u) {
      u = await prisma.user.create({
        data: {
          email: c.email,
          phone: c.phone,
          passwordHash: defaultPasswordHash,
          role: Role.CREATOR,
          status: UserStatus.ACTIVE,
        },
      });

      const creator = await prisma.creatorProfile.create({
        data: {
          userId: u.id,
          name: c.name,
          handle: c.handle,
          avatar: c.avatar,
          bio: c.bio,
          category: c.category,
          isVerified: c.isVerified,
          verificationStatus: c.verificationStatus,
          dob: c.dob,
          age: c.age,
          rating: c.rating,
          reviewCount: c.reviewCount,
          totalEarnings: c.totalEarnings,
        },
      });

      await prisma.callPricing.create({
        data: {
          creatorId: creator.id,
          ...c.pricing,
        },
      });

      await prisma.creatorWallet.create({
        data: {
          creatorId: creator.id,
          totalEarned: c.totalEarnings,
          availableBalance: c.totalEarnings * 0.8,
          escrowBalance: c.totalEarnings * 0.2,
        },
      });

      console.log('Created Creator:', c.name);
    }
  }

  console.log('MongoDB Seed complete!');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

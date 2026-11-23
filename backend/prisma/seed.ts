import {
  PrismaClient,
  Role,
  UserStatus,
  VerificationStatus,
  CallType,
  BookingStatus,
  PaymentStatus,
  EscrowStatus,
  PayoutStatus,
  GrievancePriority,
  GrievanceStatus,
  MediaType
} from '../src/generated/client';
import bcrypt from 'bcryptjs';
import {
  INITIAL_SETTINGS,
  INITIAL_USERS,
  INITIAL_INFLUENCERS,
  INITIAL_BOOKINGS,
  INITIAL_PAYOUTS,
  INITIAL_GRIEVANCES,
  INITIAL_REVIEWS,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATIONS
} from '../src/data/mockData';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Starting BookMyStar Backend Database Seed with complete dummy data...');

  const defaultPasswordHash = await bcrypt.hash('Password@123', 10);
  const adminPasswordHash = await bcrypt.hash('Admin@2026', 10);

  // ID mapping caches for foreign keys
  const userMap = new Map<string, { userId: string; fanProfileId: string }>();
  const creatorMap = new Map<string, { userId: string; creatorProfileId: string }>();
  const bookingMap = new Map<string, string>(); // bookingRef -> bookingId

  // ================= 1. PLATFORM & COMMISSION SETTINGS =================
  console.log('1/10 Seeding Platform & Commission Settings...');
  const existingSettings = await prisma.commissionSettings.findFirst();
  if (!existingSettings) {
    await prisma.commissionSettings.create({
      data: {
        commissionRatePercent: INITIAL_SETTINGS.commissionRate,
        minPayoutAmount: INITIAL_SETTINGS.minPayoutAmount,
        gstRatePercent: 18.0,
        requireVerificationForBooking: INITIAL_SETTINGS.requireVerificationForBooking,
      },
    });
  }

  // ================= 2. SUPER ADMIN USER =================
  console.log('2/10 Seeding Super Admin User...');
  let adminUser = await prisma.user.findUnique({
    where: { email: 'admin@bookmystar.in' },
  });

  if (!adminUser) {
    adminUser = await prisma.user.create({
      data: {
        email: 'admin@bookmystar.in',
        phone: '+91 99999 00000',
        passwordHash: adminPasswordHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });
    console.log('  ✓ Admin User initialized: admin@bookmystar.in');
  }

  // ================= 3. MARKETPLACE CATEGORIES =================
  console.log('3/10 Seeding Marketplace Categories...');
  const categories = [
    { name: 'Gaming', slug: 'gaming', icon: 'Gamepad2', description: 'Esports, battle royale tournaments & game streaming.' },
    { name: 'Music', slug: 'music', icon: 'Music', description: 'Singers, songwriters, producers & vocal coaches.' },
    { name: 'Tech & Coding', slug: 'tech-coding', icon: 'Code', description: 'Engineers, system designers & tech creators.' },
    { name: 'Fitness & Health', slug: 'fitness-health', icon: 'Dumbbell', description: 'Athletes, personal trainers & nutritionists.' },
    { name: 'Fashion & Beauty', slug: 'fashion-beauty', icon: 'Sparkles', description: 'Stylists, skincare experts & runway models.' },
    { name: 'Comedy & Entertainment', slug: 'comedy', icon: 'Smile', description: 'Standup comics, roasters & content creators.' },
    { name: 'Education & Career', slug: 'education-career', icon: 'GraduationCap', description: 'Mentors, educators & career counsellors.' },
    { name: 'Lifestyle & Travel', slug: 'lifestyle-travel', icon: 'Compass', description: 'Travel vloggers, luxury reviewers & lifestyle coaches.' },
  ];

  for (const cat of categories) {
    const existingCat = await prisma.category.findUnique({ where: { slug: cat.slug } });
    if (!existingCat) {
      await prisma.category.create({ data: cat });
    }
  }

  // ================= 4. USERS (FAN PROFILES) =================
  console.log('4/10 Seeding Fan Users...');
  for (const u of INITIAL_USERS) {
    let dbUser = await prisma.user.findUnique({ where: { email: u.email } });
    let fanId = '';

    if (!dbUser) {
      dbUser = await prisma.user.create({
        data: {
          email: u.email,
          phone: u.phone,
          passwordHash: defaultPasswordHash,
          role: Role.FAN,
          status: u.status === 'active' ? UserStatus.ACTIVE : UserStatus.SUSPENDED,
        },
      });

      const fanProfile = await prisma.fanProfile.create({
        data: {
          userId: dbUser.id,
          name: u.name,
          avatar: u.avatar,
          bio: u.bio || 'Fan of leading creators & live interactive call enthusiast.',
          totalSpent: u.totalSpent,
          bookingsCount: u.totalBookings,
        },
      });
      fanId = fanProfile.id;
    } else {
      const fan = await prisma.fanProfile.findUnique({ where: { userId: dbUser.id } });
      fanId = fan?.id || '';
    }

    userMap.set(u.id, { userId: dbUser.id, fanProfileId: fanId });
    userMap.set(u.email, { userId: dbUser.id, fanProfileId: fanId });
  }

  // ================= 5. INFLUENCERS (CREATOR PROFILES & SERVICES) =================
  console.log('5/10 Seeding Influencer / Creator Profiles...');
  for (const inf of INITIAL_INFLUENCERS) {
    const creatorEmail = inf.email || `${inf.handle.replace('@', '')}@bookmystar.in`;
    const cleanHandle = inf.handle.replace('@', '');

    let dbUser = await prisma.user.findUnique({ where: { email: creatorEmail } });
    let creatorProfileId = '';

    if (!dbUser) {
      dbUser = await prisma.user.create({
        data: {
          email: creatorEmail,
          phone: inf.phone || null,
          passwordHash: defaultPasswordHash,
          role: Role.CREATOR,
          status: UserStatus.ACTIVE,
        },
      });

      const verificationStatus =
        inf.verificationStatus === 'approved'
          ? VerificationStatus.APPROVED
          : inf.verificationStatus === 'pending'
            ? VerificationStatus.PENDING
            : VerificationStatus.REJECTED;

      const profile = await prisma.creatorProfile.create({
        data: {
          userId: dbUser.id,
          name: inf.name,
          handle: cleanHandle,
          avatar: inf.avatar,
          bio: inf.bio,
          category: inf.category,
          isVerified: inf.isVerified,
          verificationStatus,
          dob: inf.dob,
          age: inf.age,
          rating: inf.rating,
          reviewCount: inf.reviewCount,
          totalEarnings: inf.totalEarnings,
          idDocName: inf.idDocName,
          idDocUrl: inf.idDocUrl,
        },
      });
      creatorProfileId = profile.id;

      // Call Pricing
      await prisma.callPricing.create({
        data: {
          creatorId: profile.id,
          video10: inf.rates.video10,
          video15: inf.rates.video15,
          video30: inf.rates.video30,
          video60: inf.rates.video30 * 2,
          voice10: inf.rates.voice10,
          voice15: inf.rates.voice15,
          voice30: inf.rates.voice30,
          voice60: inf.rates.voice30 * 2,
          videoEnabled: inf.videoCallEnabled,
          voiceEnabled: inf.voiceCallEnabled,
        },
      });

      // Creator Wallet
      await prisma.creatorWallet.create({
        data: {
          creatorId: profile.id,
          totalEarned: inf.totalEarnings,
          availableBalance: inf.totalEarnings - inf.paidOutBalance,
          escrowBalance: inf.pendingBalance,
          withdrawnAmount: inf.paidOutBalance,
        },
      });

      // Social Links
      await prisma.creatorSocialLinks.create({
        data: {
          creatorId: profile.id,
          instagram: inf.socialLinks.instagram || null,
          youtube: inf.socialLinks.youtube || null,
          twitter: inf.socialLinks.twitter || null,
          linkedin: inf.socialLinks.linkedin || null,
        },
      });

      // Media / Gallery
      if (inf.gallery && inf.gallery.length > 0) {
        for (const item of inf.gallery) {
          await prisma.creatorMedia.create({
            data: {
              creatorId: profile.id,
              type: item.type === 'video' ? MediaType.VIDEO : MediaType.IMAGE,
              url: item.url,
              title: item.title,
              description: item.description,
            },
          });
        }
      }

      // Routine Weekly Availability
      const dayMapping: Record<string, number> = {
        Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0,
      };

      for (const d of inf.availability.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']) {
        const dayOfWeek = dayMapping[d] ?? 1;
        await prisma.creatorAvailability.create({
          data: {
            creatorId: profile.id,
            dayOfWeek,
            startTime: '10:00',
            endTime: '18:00',
            isActive: true,
          },
        });
      }

      // Blocked date exceptions
      for (const bDate of inf.availability.blockedDates || []) {
        await prisma.availabilityException.create({
          data: {
            creatorId: profile.id,
            date: bDate,
            isBlackout: true,
          },
        });
      }
    } else {
      const profile = await prisma.creatorProfile.findUnique({ where: { userId: dbUser.id } });
      creatorProfileId = profile?.id || '';
    }

    creatorMap.set(inf.id, { userId: dbUser.id, creatorProfileId });
  }

  // ================= 6. BOOKINGS, PAYMENTS & ESCROW =================
  console.log('6/10 Seeding Bookings, Payments & Escrow...');
  for (const b of INITIAL_BOOKINGS) {
    const existing = await prisma.booking.findUnique({ where: { bookingRef: b.bookingRef } });
    if (!existing) {
      const fanEntry = userMap.get(b.userId);
      const creatorEntry = creatorMap.get(b.influencerId);

      if (!fanEntry || !creatorEntry) {
        continue;
      }

      const bookingStatus =
        b.bookingStatus === 'completed'
          ? BookingStatus.COMPLETED
          : b.bookingStatus === 'cancelled'
            ? BookingStatus.CANCELLED
            : BookingStatus.CONFIRMED;

      const paymentStatus =
        b.paymentStatus === 'success'
          ? PaymentStatus.PAID
          : b.paymentStatus === 'refunded'
            ? PaymentStatus.REFUNDED
            : PaymentStatus.HELD;

      const dbBooking = await prisma.booking.create({
        data: {
          bookingRef: b.bookingRef,
          fanId: fanEntry.fanProfileId,
          creatorId: creatorEntry.creatorProfileId,
          callType: b.callType === 'video' ? CallType.VIDEO : CallType.VOICE,
          durationMinutes: b.durationMinutes,
          scheduledDate: b.scheduledDate,
          scheduledTime: b.scheduledTime,
          amount: b.amount,
          gstAmount: Math.round(b.amount * 0.18),
          commissionAmount: b.commissionAmount,
          creatorEarnings: b.influencerEarnings,
          bookingStatus,
          paymentStatus,
          paymentMethod: b.paymentMethod,
          transactionId: b.transactionId,
          meetingLink: b.meetingUrl || `https://call.bookmystar.in/room/${b.bookingRef}`,
          notes: b.notes,
        },
      });

      bookingMap.set(b.bookingRef, dbBooking.id);

      // Create Payment Record
      await prisma.payment.create({
        data: {
          bookingId: dbBooking.id,
          orderId: `order_${b.bookingRef.toLowerCase()}`,
          paymentId: b.transactionId,
          amount: b.amount,
          currency: 'INR',
          method: b.paymentMethod,
          status: paymentStatus,
        },
      });

      // Create Escrow Transaction
      await prisma.escrowTransaction.create({
        data: {
          bookingId: dbBooking.id,
          creatorId: creatorEntry.creatorProfileId,
          fanId: fanEntry.fanProfileId,
          grossAmount: b.amount,
          commissionRate: b.commissionRate * 100,
          commissionAmount: b.commissionAmount,
          netCreatorAmount: b.influencerEarnings,
          status: b.bookingStatus === 'completed' ? EscrowStatus.DISBURSED : EscrowStatus.HELD,
        },
      });
    } else {
      bookingMap.set(b.bookingRef, existing.id);
    }
  }

  // ================= 7. REVIEWS & RATINGS =================
  console.log('7/10 Seeding Customer Reviews...');
  for (const r of INITIAL_REVIEWS) {
    const bookingId = bookingMap.get(r.bookingRef);
    const fanEntry = userMap.get(r.userId);
    const creatorEntry = creatorMap.get(r.influencerId);

    if (bookingId && fanEntry && creatorEntry) {
      const existingReview = await prisma.review.findUnique({ where: { bookingId } });
      if (!existingReview) {
        await prisma.review.create({
          data: {
            bookingId,
            fanId: fanEntry.fanProfileId,
            creatorId: creatorEntry.creatorProfileId,
            rating: r.rating,
            comment: r.comment,
            isFlagged: r.isFlagged,
            flagReason: r.flagReason || null,
            isHidden: r.isHidden,
          },
        });
      }
    }
  }

  // ================= 8. PAYOUT REQUESTS =================
  console.log('8/10 Seeding Creator Payout Requests...');
  for (const p of INITIAL_PAYOUTS) {
    const creatorEntry = creatorMap.get(p.influencerId);
    if (!creatorEntry) continue;

    const existingPayout = await prisma.payoutRequest.findUnique({ where: { payoutRef: p.payoutRef } });
    if (!existingPayout) {
      const status =
        p.status === 'paid'
          ? PayoutStatus.PROCESSED
          : p.status === 'rejected'
            ? PayoutStatus.REJECTED
            : PayoutStatus.PENDING;

      await prisma.payoutRequest.create({
        data: {
          payoutRef: p.payoutRef,
          creatorId: creatorEntry.creatorProfileId,
          amount: p.amount,
          method: p.method.toUpperCase(),
          destination: p.destination,
          utrRef: p.utrRef || null,
          status,
          rejectionReason: p.rejectionReason || null,
        },
      });
    }
  }

  // ================= 9. GRIEVANCES & TICKETS =================
  console.log('9/10 Seeding Grievance Desk Tickets...');
  for (const g of INITIAL_GRIEVANCES) {
    const existingTicket = await prisma.grievance.findUnique({ where: { ticketRef: g.ticketRef } });
    if (!existingTicket) {
      const submitterEntry = userMap.get(g.submitterId) || creatorMap.get(g.submitterId);
      const submitterUserId = submitterEntry?.userId || adminUser.id;

      const priority =
        g.priority === 'high'
          ? GrievancePriority.HIGH
          : g.priority === 'low'
            ? GrievancePriority.LOW
            : GrievancePriority.MEDIUM;

      const status =
        g.status === 'resolved'
          ? GrievanceStatus.RESOLVED
          : g.status === 'in_progress'
            ? GrievanceStatus.IN_REVIEW
            : GrievanceStatus.OPEN;

      const ticket = await prisma.grievance.create({
        data: {
          ticketRef: g.ticketRef,
          submitterId: submitterUserId,
          category: g.category.toUpperCase(),
          priority,
          status,
          subject: g.subject,
          description: g.description,
        },
      });

      // Seed Response Messages
      for (const res of g.responses || []) {
        await prisma.grievanceMessage.create({
          data: {
            grievanceId: ticket.id,
            senderId: submitterUserId,
            message: res.message,
          },
        });
      }
    }
  }

  // ================= 10. NOTIFICATIONS, ANNOUNCEMENTS & AUDIT LOGS =================
  console.log('10/10 Seeding Notifications, Broadcast Announcements & Audit Logs...');

  // Notifications & Announcements
  for (const n of INITIAL_NOTIFICATIONS) {
    if (n.targetAudience === 'all') {
      await prisma.announcement.create({
        data: {
          title: n.title,
          message: n.message,
          targetAudience: 'ALL',
          senderId: adminUser.id,
        },
      });
    } else {
      await prisma.notification.create({
        data: {
          userId: adminUser.id,
          title: n.title,
          message: n.message,
          type: n.type,
          isRead: n.read,
        },
      });
    }
  }

  // Audit Logs
  for (const a of INITIAL_AUDIT_LOGS) {
    await prisma.auditLog.create({
      data: {
        adminId: adminUser.id,
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId,
        details: a.details,
        reason: a.reason || null,
        ipAddress: a.ipAddress,
      },
    });
  }

  console.log('🎉 Successfully saved all BookMyStar dummy data into the backend database!');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding backend database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

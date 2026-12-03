// BookMyStar MongoDB Direct Seeder for standalone MongoDB and Compass
// Reads full dummy data from src/data/mockData.json and populates all Prisma MongoDB collections

const fs = require('fs');
const path = require('path');

const mockDataPath = path.join(__dirname, '../src/data/mockData.json');
const rawData = fs.readFileSync(mockDataPath, 'utf8');
const data = JSON.parse(rawData);

const defaultPasswordHash = '$2a$10$T/aRIVtJRBf2mbibvjOeou0an0mU9.ZrIqnmAT59XHWX7F6/XGzMq'; // Password@123
const adminPasswordHash = '$2a$10$jS9KAEb.Ba/2BNApQgMC8.a7SW6FB4xLl76ElbU.jbvkppaK.YHMq'; // Admin@2026

console.log('🚀 Seeding BookMyStar Database on MongoDB (localhost:27017/bookmystar)...');

// 1. Commission Settings
console.log('1/11 Seeding Commission Settings...');
db.CommissionSettings.deleteMany({});
db.CommissionSettings.insertOne({
  commissionRatePercent: data.INITIAL_SETTINGS.commissionRate || 15.0,
  minPayoutAmount: data.INITIAL_SETTINGS.minPayoutAmount || 500.0,
  gstRatePercent: 18.0,
  requireVerificationForBooking: data.INITIAL_SETTINGS.requireVerificationForBooking !== false,
  updatedAt: new Date()
});

// Clean up User collection
db.User.deleteMany({});

// 2. Super Admin User
console.log('2/11 Seeding Super Admin User...');
const adminRes = db.User.insertOne({
  email: 'admin@bookmystar.in',
  phone: '+91 99999 00000',
  passwordHash: adminPasswordHash,
  role: 'ADMIN',
  status: 'ACTIVE',
  createdAt: new Date(),
  updatedAt: new Date()
});
const admin = { _id: adminRes.insertedId };

// 3. Categories
console.log('3/11 Seeding Categories...');
db.Category.deleteMany({});
const categories = [
  { name: 'Gaming', slug: 'gaming', icon: 'Gamepad2', description: 'Esports, battle royale tournaments & game streaming.', creatorCount: 4, createdAt: new Date() },
  { name: 'Music', slug: 'music', icon: 'Music', description: 'Singers, songwriters, producers & vocal coaches.', creatorCount: 3, createdAt: new Date() },
  { name: 'Tech & Coding', slug: 'tech-coding', icon: 'Code', description: 'Engineers, system designers & tech creators.', creatorCount: 2, createdAt: new Date() },
  { name: 'Fitness & Health', slug: 'fitness-health', icon: 'Dumbbell', description: 'Athletes, personal trainers & nutritionists.', creatorCount: 2, createdAt: new Date() },
  { name: 'Fashion & Beauty', slug: 'fashion-beauty', icon: 'Sparkles', description: 'Stylists, skincare experts & runway models.', creatorCount: 1, createdAt: new Date() },
  { name: 'Comedy & Entertainment', slug: 'comedy', icon: 'Smile', description: 'Standup comics, roasters & content creators.', creatorCount: 1, createdAt: new Date() },
  { name: 'Education & Career', slug: 'education-career', icon: 'GraduationCap', description: 'Mentors, educators & career counsellors.', creatorCount: 1, createdAt: new Date() },
  { name: 'Lifestyle & Travel', slug: 'lifestyle-travel', icon: 'Compass', description: 'Travel vloggers, luxury reviewers & lifestyle coaches.', creatorCount: 1, createdAt: new Date() }
];
db.Category.insertMany(categories);

// 4. Fan Users
console.log('4/11 Seeding Fan Profiles...');
const userMap = {}; // original id -> { userId, fanId }
db.FanProfile.deleteMany({});

for (const u of data.INITIAL_USERS) {
  let user = db.User.findOne({ email: u.email });
  if (!user) {
    const userRes = db.User.insertOne({
      email: u.email,
      phone: u.phone,
      passwordHash: defaultPasswordHash,
      role: 'FAN',
      status: u.status === 'active' ? 'ACTIVE' : 'SUSPENDED',
      createdAt: new Date(u.createdAt || Date.now()),
      updatedAt: new Date()
    });
    user = { _id: userRes.insertedId };
  }

  const fanRes = db.FanProfile.insertOne({
    userId: user._id,
    name: u.name,
    avatar: u.avatar,
    bio: u.bio || 'Fan of leading creators & live interactive call enthusiast.',
    totalSpent: u.totalSpent || 0,
    bookingsCount: u.totalBookings || 0,
    createdAt: new Date(u.createdAt || Date.now()),
    updatedAt: new Date()
  });

  userMap[u.id] = { userId: user._id, fanId: fanRes.insertedId };
  userMap[u.email] = { userId: user._id, fanId: fanRes.insertedId };
}

// 5. Creator Profiles
console.log('5/11 Seeding Influencer / Creator Profiles...');
const creatorMap = {}; // original id -> { userId, creatorId }
db.CreatorProfile.deleteMany({});
db.CallPricing.deleteMany({});
db.CreatorWallet.deleteMany({});
db.CreatorSocialLinks.deleteMany({});
db.CreatorMedia.deleteMany({});
db.CreatorAvailability.deleteMany({});
db.AvailabilityException.deleteMany({});

for (let infIdx = 0; infIdx < data.INITIAL_INFLUENCERS.length; infIdx++) {
  const inf = data.INITIAL_INFLUENCERS[infIdx];
  const creatorEmail = inf.email || (inf.handle.replace('@', '') + '@bookmystar.in');
  const creatorPhone = inf.phone || ('+91 98' + String(20000000 + infIdx));
  let user = db.User.findOne({ email: creatorEmail });
  if (!user) {
    const userRes = db.User.insertOne({
      email: creatorEmail,
      phone: creatorPhone,
      passwordHash: defaultPasswordHash,
      role: 'CREATOR',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date()
    });
    user = { _id: userRes.insertedId };
  }

  const verStatus = inf.verificationStatus === 'approved' ? 'APPROVED' : inf.verificationStatus === 'pending' ? 'PENDING' : 'REJECTED';

  const creatorRes = db.CreatorProfile.insertOne({
    userId: user._id,
    name: inf.name,
    handle: inf.handle.replace('@', ''),
    avatar: inf.avatar,
    bio: inf.bio,
    category: inf.category,
    isVerified: inf.isVerified !== false,
    verificationStatus: verStatus,
    dob: inf.dob,
    age: inf.age,
    rating: inf.rating || 5.0,
    reviewCount: inf.reviewCount || 0,
    totalEarnings: inf.totalEarnings || 0,
    idDocName: inf.idDocName,
    idDocUrl: inf.idDocUrl,
    createdAt: new Date(),
    updatedAt: new Date()
  });

  const creatorId = creatorRes.insertedId;
  creatorMap[inf.id] = { userId: user._id, creatorId: creatorId };

  // Call Pricing
  db.CallPricing.insertOne({
    creatorId: creatorId,
    video10: inf.rates?.video10 || 499,
    video15: inf.rates?.video15 || 699,
    video30: inf.rates?.video30 || 1299,
    video60: (inf.rates?.video30 || 1299) * 2,
    voice10: inf.rates?.voice10 || 199,
    voice15: inf.rates?.voice15 || 299,
    voice30: inf.rates?.voice30 || 549,
    voice60: (inf.rates?.voice30 || 549) * 2,
    videoEnabled: inf.videoCallEnabled !== false,
    voiceEnabled: inf.voiceCallEnabled !== false,
    updatedAt: new Date()
  });

  // Creator Wallet
  db.CreatorWallet.insertOne({
    creatorId: creatorId,
    totalEarned: inf.totalEarnings || 0,
    availableBalance: (inf.totalEarnings || 0) - (inf.paidOutBalance || 0),
    escrowBalance: inf.pendingBalance || 0,
    withdrawnAmount: inf.paidOutBalance || 0,
    updatedAt: new Date()
  });

  // Social Links
  db.CreatorSocialLinks.insertOne({
    creatorId: creatorId,
    instagram: inf.socialLinks?.instagram || null,
    youtube: inf.socialLinks?.youtube || null,
    twitter: inf.socialLinks?.twitter || null,
    linkedin: inf.socialLinks?.linkedin || null
  });

  // Media / Gallery Items
  if (inf.gallery && inf.gallery.length > 0) {
    const mediaDocs = inf.gallery.map(item => ({
      creatorId: creatorId,
      type: item.type === 'video' ? 'VIDEO' : 'IMAGE',
      url: item.url,
      title: item.title,
      description: item.description,
      uploadedAt: new Date(item.uploadedAt || Date.now())
    }));
    db.CreatorMedia.insertMany(mediaDocs);
  }

  // Routine Weekly Availability
  const dayMap = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0 };
  const availDays = (inf.availability && inf.availability.days) ? inf.availability.days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  for (const d of availDays) {
    db.CreatorAvailability.insertOne({
      creatorId: creatorId,
      dayOfWeek: dayMap[d] !== undefined ? dayMap[d] : 1,
      startTime: '10:00',
      endTime: '18:00',
      isActive: true,
      maxAdvanceDays: 30
    });
  }

  // Blocked Dates
  for (const bd of (inf.availability?.blockedDates || [])) {
    db.AvailabilityException.insertOne({
      creatorId: creatorId,
      date: bd,
      isBlackout: true
    });
  }
}

// 6. Bookings, Payments & Escrow
console.log('6/11 Seeding Bookings, Payments & Escrow Transactions...');
db.Booking.deleteMany({});
db.Payment.deleteMany({});
db.EscrowTransaction.deleteMany({});
const bookingMap = {};

for (const b of data.INITIAL_BOOKINGS) {
  const fan = userMap[b.userId];
  const creator = creatorMap[b.influencerId];
  if (!fan || !creator) continue;

  const bStatus = b.bookingStatus === 'completed' ? 'COMPLETED' : b.bookingStatus === 'cancelled' ? 'CANCELLED' : 'CONFIRMED';
  const pStatus = b.paymentStatus === 'success' ? 'PAID' : b.paymentStatus === 'refunded' ? 'REFUNDED' : 'HELD';

  const bookingRes = db.Booking.insertOne({
    bookingRef: b.bookingRef,
    fanId: fan.fanId,
    creatorId: creator.creatorId,
    callType: b.callType === 'video' ? 'VIDEO' : 'VOICE',
    durationMinutes: b.durationMinutes || 15,
    scheduledDate: b.scheduledDate,
    scheduledTime: b.scheduledTime,
    amount: b.amount,
    gstAmount: Math.round(b.amount * 0.18),
    commissionAmount: b.commissionAmount || Math.round(b.amount * 0.15),
    creatorEarnings: b.influencerEarnings || Math.round(b.amount * 0.85),
    bookingStatus: bStatus,
    paymentStatus: pStatus,
    paymentMethod: b.paymentMethod || 'upi',
    transactionId: b.transactionId,
    meetingLink: b.meetingUrl || ('https://call.bookmystar.in/room/' + b.bookingRef),
    notes: b.notes || null,
    createdAt: new Date(),
    updatedAt: new Date()
  });

  const bookingId = bookingRes.insertedId;
  bookingMap[b.bookingRef] = bookingId;

  // Payment
  db.Payment.insertOne({
    bookingId: bookingId,
    orderId: 'order_' + b.bookingRef.toLowerCase(),
    paymentId: b.transactionId,
    amount: b.amount,
    currency: 'INR',
    method: b.paymentMethod || 'upi',
    status: pStatus,
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Escrow Transaction
  db.EscrowTransaction.insertOne({
    bookingId: bookingId,
    creatorId: creator.creatorId,
    fanId: fan.fanId,
    grossAmount: b.amount,
    commissionRate: (b.commissionRate || 0.15) * 100,
    commissionAmount: b.commissionAmount || Math.round(b.amount * 0.15),
    netCreatorAmount: b.influencerEarnings || Math.round(b.amount * 0.85),
    status: bStatus === 'COMPLETED' ? 'DISBURSED' : 'HELD',
    createdAt: new Date(),
    updatedAt: new Date()
  });
}

// 7. Reviews
console.log('7/11 Seeding Reviews...');
db.Review.deleteMany({});
for (const r of data.INITIAL_REVIEWS) {
  const bId = bookingMap[r.bookingRef];
  const fan = userMap[r.userId];
  const creator = creatorMap[r.influencerId];
  if (bId && fan && creator) {
    db.Review.insertOne({
      bookingId: bId,
      fanId: fan.fanId,
      creatorId: creator.creatorId,
      rating: r.rating || 5,
      comment: r.comment || '',
      isFlagged: r.isFlagged === true,
      flagReason: r.flagReason || null,
      isHidden: r.isHidden === true,
      createdAt: new Date(r.createdAt || Date.now())
    });
  }
}

// 8. Payout Requests
console.log('8/11 Seeding Payout Requests...');
db.PayoutRequest.deleteMany({});
for (const p of data.INITIAL_PAYOUTS) {
  const creator = creatorMap[p.influencerId];
  if (creator) {
    db.PayoutRequest.insertOne({
      payoutRef: p.payoutRef,
      creatorId: creator.creatorId,
      amount: p.amount,
      method: (p.method || 'UPI').toUpperCase(),
      destination: p.destination,
      utrRef: p.utrRef || null,
      status: p.status === 'paid' ? 'PROCESSED' : p.status === 'rejected' ? 'REJECTED' : 'PENDING',
      rejectionReason: p.rejectionReason || null,
      requestedAt: new Date(p.requestedAt || Date.now()),
      processedAt: p.processedAt ? new Date(p.processedAt) : null
    });
  }
}

// 9. Grievances & Messages
console.log('9/11 Seeding Grievance Desk Tickets...');
db.Grievance.deleteMany({});
db.GrievanceMessage.deleteMany({});
for (const g of data.INITIAL_GRIEVANCES) {
  const sub = userMap[g.submitterId] || creatorMap[g.submitterId];
  const subId = sub ? sub.userId : admin._id;

  const prio = g.priority === 'high' ? 'HIGH' : g.priority === 'low' ? 'LOW' : 'MEDIUM';
  const st = g.status === 'resolved' ? 'RESOLVED' : g.status === 'in_progress' ? 'IN_REVIEW' : 'OPEN';

  const gRes = db.Grievance.insertOne({
    ticketRef: g.ticketRef,
    submitterId: subId,
    category: (g.category || 'OTHER').toUpperCase(),
    priority: prio,
    status: st,
    subject: g.subject,
    description: g.description,
    internalNotes: null,
    createdAt: new Date(g.createdAt || Date.now()),
    updatedAt: new Date(g.updatedAt || Date.now())
  });

  const grvId = gRes.insertedId;
  for (const m of (g.responses || [])) {
    db.GrievanceMessage.insertOne({
      grievanceId: grvId,
      senderId: subId,
      message: m.message,
      createdAt: new Date(m.timestamp || Date.now())
    });
  }
}

// 10. Notifications & Announcements
console.log('10/11 Seeding Notifications & Broadcast Notices...');
db.Notification.deleteMany({});
db.Announcement.deleteMany({});
for (const n of data.INITIAL_NOTIFICATIONS) {
  if (n.targetAudience === 'all') {
    db.Announcement.insertOne({
      title: n.title,
      message: n.message,
      targetAudience: 'ALL',
      senderId: admin._id.toString(),
      createdAt: new Date(n.createdAt || Date.now())
    });
  } else {
    db.Notification.insertOne({
      userId: admin._id,
      title: n.title,
      message: n.message,
      type: n.type || 'info',
      isRead: n.read === true,
      link: null,
      createdAt: new Date(n.createdAt || Date.now())
    });
  }
}

// 11. Audit Logs
console.log('11/11 Seeding Security Audit Logs...');
db.AuditLog.deleteMany({});
for (const a of data.INITIAL_AUDIT_LOGS) {
  db.AuditLog.insertOne({
    adminId: admin._id,
    action: a.action,
    targetType: a.targetType,
    targetId: a.targetId,
    details: a.details,
    reason: a.reason || null,
    ipAddress: a.ipAddress,
    timestamp: new Date(a.timestamp || Date.now())
  });
}

console.log('====================================================');
console.log('🎉 ALL DUMMY DATA SUCCESSFULLY SAVED TO MONGODB!');
console.log('====================================================');
console.log('Summary of Seeded Collections:');
console.log('  Users:', db.User.countDocuments());
console.log('  Fan Profiles:', db.FanProfile.countDocuments());
console.log('  Creator Profiles:', db.CreatorProfile.countDocuments());
console.log('  Call Pricing Rules:', db.CallPricing.countDocuments());
console.log('  Creator Wallets:', db.CreatorWallet.countDocuments());
console.log('  Bookings:', db.Booking.countDocuments());
console.log('  Payments:', db.Payment.countDocuments());
console.log('  Escrow Transactions:', db.EscrowTransaction.countDocuments());
console.log('  Reviews:', db.Review.countDocuments());
console.log('  Payout Requests:', db.PayoutRequest.countDocuments());
console.log('  Grievances:', db.Grievance.countDocuments());
console.log('  Announcements:', db.Announcement.countDocuments());
console.log('  Audit Logs:', db.AuditLog.countDocuments());
console.log('====================================================');

import { Booking, InfluencerProfile, UserProfile } from '../types';

/**
 * Resilient helper to determine if a booking belongs to a given creator/influencer.
 * Matches by:
 * 1. Direct ID match
 * 2. Case-insensitive creator name / full name
 * 3. Creator social handle (e.g. @vortex_esports)
 * 4. Known demo creator seed mapping (inf-1 / Vikram Rajput, inf-2 / Ananya Roy)
 * 5. Partial ID match
 */
export const isBookingForInfluencer = (
  b: Booking | null | undefined,
  influencer: InfluencerProfile | null | undefined
): boolean => {
  if (!b || !influencer) return false;

  // 1. Exact ID match
  if (b.influencerId && influencer.id && b.influencerId === influencer.id) return true;

  // 2. Name match (case-insensitive & trimmed)
  const bName = (b.influencerName || '').toLowerCase().trim();
  const infName = (influencer.name || '').toLowerCase().trim();
  const infFullName = (influencer.fullName || '').toLowerCase().trim();

  if (bName && infName && (bName === infName || bName.includes(infName) || infName.includes(bName))) return true;
  if (bName && infFullName && (bName === infFullName || bName.includes(infFullName) || infFullName.includes(bName))) return true;

  // 3. Handle match
  const infHandle = (influencer.handle || '').toLowerCase().replace('@', '').trim();
  if (infHandle) {
    if (bName && (bName.includes(infHandle) || infHandle.includes(bName))) return true;
    if (b.influencerId && (b.influencerId.toLowerCase().includes(infHandle) || infHandle.includes(b.influencerId.toLowerCase()))) return true;
  }

  // 4. Default seed mapping for demo creators
  if (
    (infHandle === 'vortex_esports' || infName.includes('vikram') || influencer.id === 'inf-1' || influencer.id === '6b043acdafdf1ceeb502844c') &&
    (b.influencerId === 'inf-1' || b.influencerId === '6b043acdafdf1ceeb502844c' || bName.includes('vikram'))
  ) {
    return true;
  }
  if (
    (infHandle.includes('ananya') || infName.includes('ananya') || influencer.id === 'inf-2' || influencer.id === '6b043acdafdf1ceeb502845a') &&
    (b.influencerId === 'inf-2' || b.influencerId === '6b043acdafdf1ceeb502845a' || bName.includes('ananya'))
  ) {
    return true;
  }

  // 5. Partial ID match
  if (
    b.influencerId &&
    influencer.id &&
    (b.influencerId.includes(influencer.id) || influencer.id.includes(b.influencerId))
  ) {
    return true;
  }

  return false;
};

/**
 * Resilient helper to determine if a booking belongs to a given fan/user.
 */
export const isBookingForUser = (
  b: Booking | null | undefined,
  user: UserProfile | null | undefined
): boolean => {
  if (!b || !user) return false;
  if (b.userId && user.id && b.userId === user.id) return true;
  if (b.userEmail && user.email && b.userEmail.toLowerCase().trim() === user.email.toLowerCase().trim()) return true;
  if (b.userName && user.name && b.userName.toLowerCase().trim() === user.name.toLowerCase().trim()) return true;
  if (
    (user.id === 'usr-1' || user.id === '6b043acdafdf1ceeb5028444' || user.id === '6b043acdafdf1ceeb5028443') &&
    (b.userId === 'usr-1' || b.userId === '6b043acdafdf1ceeb5028444' || (b.userName && b.userName.toLowerCase().includes('aarav')))
  ) {
    return true;
  }
  return false;
};

/**
 * Maps a raw MongoDB database booking record into the frontend Booking model.
 */
export const mapBackendBookingToFrontend = (raw: any): Booking => {
  if (!raw) return raw;

  const rawId = raw.id || raw._id || `bkg-${Date.now()}`;
  const id = typeof rawId === 'object' && rawId.toString ? rawId.toString() : String(rawId);

  const callTypeStr = (raw.callType || 'video').toString().toLowerCase();
  const callType: 'video' | 'voice' = callTypeStr.includes('voice') ? 'voice' : 'video';

  const statusRaw = (raw.bookingStatus || 'upcoming').toString().toLowerCase();
  let bookingStatus: 'upcoming' | 'pending' | 'completed' | 'cancelled' | 'rejected' | 'refunded' = 'upcoming';
  if (statusRaw === 'confirmed' || statusRaw === 'upcoming') bookingStatus = 'upcoming';
  else if (statusRaw === 'completed') bookingStatus = 'completed';
  else if (statusRaw === 'cancelled') bookingStatus = 'cancelled';
  else if (statusRaw === 'pending') bookingStatus = 'pending';
  else if (statusRaw === 'refunded') bookingStatus = 'refunded';
  else if (statusRaw === 'rejected') bookingStatus = 'rejected';

  const paymentStatusRaw = (raw.paymentStatus || 'success').toString().toLowerCase();
  let paymentStatus: 'success' | 'pending' | 'failed' | 'refunded' = 'success';
  if (paymentStatusRaw === 'paid' || paymentStatusRaw === 'success') paymentStatus = 'success';
  else if (paymentStatusRaw === 'failed') paymentStatus = 'failed';
  else if (paymentStatusRaw === 'refunded') paymentStatus = 'refunded';
  else if (paymentStatusRaw === 'pending') paymentStatus = 'pending';

  const rawFanId = raw.fanId || raw.fan?.id || raw.fan?.userId || raw.userId || 'usr-1';
  const fanId = typeof rawFanId === 'object' && rawFanId.toString ? rawFanId.toString() : String(rawFanId);

  const rawCreatorId = raw.creatorId || raw.creator?.id || raw.influencerId || 'inf-1';
  const creatorId = typeof rawCreatorId === 'object' && rawCreatorId.toString ? rawCreatorId.toString() : String(rawCreatorId);

  const amount = Number(raw.amount) || 499;
  const commissionAmount = Number(raw.commissionAmount) || Math.round(amount * 0.15);
  const influencerEarnings = Number(raw.creatorEarnings) || Number(raw.influencerEarnings) || (amount - commissionAmount);

  return {
    id,
    bookingRef: raw.bookingRef || `BMS-${Math.floor(10000 + Math.random() * 90000)}`,
    userId: fanId,
    userName: raw.fan?.name || raw.userName || 'Verified Fan',
    userAvatar: raw.fan?.avatar || raw.userAvatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
    userEmail: raw.fan?.user?.email || raw.userEmail || 'fan@bookmystar.in',
    userPhone: raw.fan?.user?.phone || raw.userPhone || '+91 98201 44810',
    influencerId: creatorId,
    influencerName: raw.creator?.name || raw.influencerName || 'Creator',
    influencerAvatar: raw.creator?.avatar || raw.influencerAvatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
    influencerCategory: raw.creator?.category || raw.influencerCategory || 'General',
    callType,
    durationMinutes: Number(raw.durationMinutes) || 15,
    scheduledDate: raw.scheduledDate || new Date().toISOString().split('T')[0],
    scheduledTime: raw.scheduledTime || '06:00 PM',
    amount,
    commissionRate: 0.15,
    commissionAmount,
    influencerEarnings,
    paymentStatus,
    bookingStatus,
    paymentMethod: ((raw.paymentMethod || 'upi').toLowerCase() as any),
    transactionId: raw.transactionId || `TXN-UPI-${Math.floor(1000000 + Math.random() * 9000000)}`,
    paidAt: raw.createdAt ? new Date(raw.createdAt).toISOString().replace('T', ' ').substring(0, 16) : new Date().toISOString().replace('T', ' ').substring(0, 16),
    meetingUrl: raw.meetingLink || raw.meetingUrl || `https://bookmystar.live/room/${raw.bookingRef || 'live'}`,
    notes: raw.notes || undefined,
  };
};

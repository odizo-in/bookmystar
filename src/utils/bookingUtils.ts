import { Booking, BookingStatus, InfluencerProfile, UserProfile } from '../types';

/**
 * Resilient helper to determine if a booking belongs to a given creator/influencer.
 * Matches by:
 * 1. Direct ID match
 * 2. Case-insensitive creator name / full name
 * 3. Creator social handle (e.g. @vortex_esports)
 * 4. Known demo creator seed mapping (inf-1 through inf-6 and MongoDB ObjectIds)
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

  // 4. Default seed mapping for all 6 demo creators
  const isMatch1 = (infHandle === 'vortex_esports' || infName.includes('vikram') || influencer.id === 'inf-1' || influencer.id === '6b043acdafdf1ceeb502844c') &&
    (b.influencerId === 'inf-1' || b.influencerId === '6b043acdafdf1ceeb502844c' || bName.includes('vikram') || bName.includes('vortex'));
  if (isMatch1) return true;

  const isMatch2 = (infHandle.includes('ananya') || infName.includes('ananya') || influencer.id === 'inf-2' || influencer.id === '6b043acdafdf1ceeb502845a') &&
    (b.influencerId === 'inf-2' || b.influencerId === '6b043acdafdf1ceeb502845a' || bName.includes('ananya'));
  if (isMatch2) return true;

  const isMatch3 = (infHandle.includes('kabir') || infName.includes('kabir') || influencer.id === 'inf-3' || influencer.id === '6b043acdafdf1ceeb5028464') &&
    (b.influencerId === 'inf-3' || b.influencerId === '6b043acdafdf1ceeb5028464' || bName.includes('kabir'));
  if (isMatch3) return true;

  const isMatch4 = (infHandle.includes('mira') || infName.includes('mira') || influencer.id === 'inf-4' || influencer.id === '6b043acdafdf1ceeb502846e') &&
    (b.influencerId === 'inf-4' || b.influencerId === '6b043acdafdf1ceeb502846e' || bName.includes('mira'));
  if (isMatch4) return true;

  const isMatch5 = (infHandle.includes('rannvijay') || infName.includes('rannvijay') || influencer.id === 'inf-5' || influencer.id === '6b043acdafdf1ceeb5028478') &&
    (b.influencerId === 'inf-5' || b.influencerId === '6b043acdafdf1ceeb5028478' || bName.includes('rannvijay'));
  if (isMatch5) return true;

  const isMatch6 = (infHandle.includes('zoya') || infName.includes('zoya') || influencer.id === 'inf-6' || influencer.id === '6b043acdafdf1ceeb5028483') &&
    (b.influencerId === 'inf-6' || b.influencerId === '6b043acdafdf1ceeb5028483' || bName.includes('zoya'));
  if (isMatch6) return true;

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

  const statusRaw = (raw.bookingStatus || 'pending').toString().toLowerCase();
  let bookingStatus: BookingStatus = 'pending';
  if (statusRaw === 'confirmed' || statusRaw === 'upcoming') bookingStatus = 'upcoming';
  else if (statusRaw === 'accepted') bookingStatus = 'accepted';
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

/**
 * Calculates end time given a start time string (e.g. "06:00 PM", "14:30") and duration in minutes.
 */
export const computeEndTime = (startTime: string, durationMinutes: number = 15): string => {
  if (!startTime) return '';
  try {
    const parts = startTime.trim().split(' ');
    const timeParts = parts[0].split(':');
    let hours = parseInt(timeParts[0], 10);
    const minutes = parseInt(timeParts[1] || '0', 10);
    const period = parts[1] ? parts[1].toUpperCase() : '';

    if (period === 'PM' && hours < 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;

    const totalMinutes = hours * 60 + minutes + (durationMinutes || 15);
    let endHours = Math.floor(totalMinutes / 60) % 24;
    const endMinutes = totalMinutes % 60;

    const endPeriod = endHours >= 12 ? 'PM' : 'AM';
    let displayHours = endHours % 12;
    if (displayHours === 0) displayHours = 12;

    const formattedMinutes = endMinutes < 10 ? `0${endMinutes}` : `${endMinutes}`;
    const formattedHours = displayHours < 10 ? `0${displayHours}` : `${displayHours}`;

    return `${formattedHours}:${formattedMinutes} ${endPeriod}`;
  } catch {
    return startTime;
  }
};

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Returns real available time slots for a creator on a specific YYYY-MM-DD date,
 * checking isTakingBookings, blockedDates, weeklySchedule/days, and existing bookings.
 */
export const getAvailableSlotsForDate = (
  influencer: InfluencerProfile | null | undefined,
  dateStr: string,
  bookings: Booking[]
): { available: boolean; reason?: string; slots: string[] } => {
  if (!influencer) {
    return { available: false, reason: 'Creator not found.', slots: [] };
  }

  const availability = influencer.availability;
  if (!availability) {
    return { available: false, reason: 'Creator has not configured availability yet.', slots: [] };
  }

  if (availability.isTakingBookings === false) {
    return { available: false, reason: 'Creator is currently not accepting new bookings.', slots: [] };
  }

  if (availability.blockedDates?.includes(dateStr) || availability.customDateOverrides?.[dateStr]?.isUnavailable) {
    return { available: false, reason: 'Creator is unavailable on this blocked date.', slots: [] };
  }

  const parsedDate = new Date(`${dateStr}T00:00:00`);
  const dayName = !Number.isNaN(parsedDate.getTime()) ? WEEKDAY_NAMES[parsedDate.getDay()] : null;

  const candidateSlots = availability.timeSlots || [];

  const weeklyEntry = dayName && Array.isArray(availability.weeklySchedule)
    ? availability.weeklySchedule.find(d => d.short === dayName)
    : undefined;

  if (weeklyEntry) {
    if (!weeklyEntry.enabled) {
      return { available: false, reason: `Creator is not available on ${dayName}.`, slots: [] };
    }
  } else if (dayName && availability.days && availability.days.length > 0 && !availability.days.includes(dayName)) {
    return { available: false, reason: `Creator is not available on ${dayName}.`, slots: [] };
  }

  const bookedTimes = new Set(
    bookings
      .filter(b =>
        isBookingForInfluencer(b, influencer) &&
        b.scheduledDate === dateStr &&
        !['cancelled', 'rejected', 'refunded'].includes(b.bookingStatus)
      )
      .map(b => b.scheduledTime.trim().toLowerCase())
  );

  const openSlots = candidateSlots.filter(slot => !bookedTimes.has(slot.trim().toLowerCase()));
  if (openSlots.length === 0) {
    return { available: false, reason: 'All slots for this date are already booked.', slots: [] };
  }

  return { available: true, slots: openSlots };
};

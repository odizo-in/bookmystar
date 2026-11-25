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
    (infHandle === 'vortex_esports' || infName.includes('vikram') || influencer.id === 'inf-1') &&
    (b.influencerId === 'inf-1' || bName.includes('vikram'))
  ) {
    return true;
  }
  if (
    (infHandle.includes('ananya') || infName.includes('ananya') || influencer.id === 'inf-2') &&
    (b.influencerId === 'inf-2' || bName.includes('ananya'))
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
  if (user.id === 'usr-1' && (b.userId === 'usr-1' || (b.userName && b.userName.toLowerCase().includes('aarav')))) return true;
  return false;
};

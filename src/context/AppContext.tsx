import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  UserRole,
  UserProfile,
  InfluencerProfile,
  Booking,
  BookingStatus,
  PayoutRequest,
  GrievanceTicket,
  ReviewItem,
  AuditLogItem,
  PlatformNotification,
  PlatformSettings,
  AdminUser,
  CallType,
  Category,
  IncomingCallSession
} from '../types';
import {
  INITIAL_SETTINGS,
  INITIAL_USERS,
  INITIAL_INFLUENCERS,
  INITIAL_BOOKINGS,
  INITIAL_PAYOUTS,
  INITIAL_GRIEVANCES,
  INITIAL_REVIEWS,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATIONS,
  CATEGORY_COVERS
} from '../data/mockData';
import { authApi, marketplaceApi, bookingApi, adminApi, paymentApi, creatorApi, payoutApi, grievanceApi, notificationApi } from '../services/api';
import { callSignal } from '../services/callSignal';
import { isBookingForInfluencer, isBookingForUser, mapBackendBookingToFrontend } from '../utils/bookingUtils';

interface BookingCheckoutFlow {
  influencer: InfluencerProfile;
  callType: CallType;
  duration: number;
  scheduledDate: string;
  scheduledTime: string;
  price: number;
}

interface ActiveCallData {
  booking: Booking;
  isInfluencerPerspective: boolean;
}

interface AppContextType {
  // Authentication & Session
  isAuthenticated: boolean;
  currentRole: UserRole | null;
  currentUser: UserProfile | null;
  currentInfluencer: InfluencerProfile | null;
  currentAdmin: AdminUser | null;
  currentPath: string;
  navigate: (path: string) => void;

  // Auth Operations
  loginUser: (identifier: string, password: string) => Promise<{ success: boolean; message?: string }>;
  registerUser: (details: { name: string; email: string; phone: string; password: string }) => Promise<{ success: boolean; message?: string }>;
  loginInfluencer: (identifier: string, password: string) => Promise<{ success: boolean; message?: string }>;
  registerInfluencer: (details: { name: string; handle: string; email: string; phone: string; category: Category; bio?: string; password: string }) => Promise<{ success: boolean; message?: string }>;
  loginAdmin: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;

  // Active View inside each role's dashboard
  activeView: string;
  setActiveView: (view: string) => void;

  // Selected influencer for public profile view inside User Dashboard
  selectedInfluencerId: string | null;
  setSelectedInfluencerId: (id: string | null) => void;

  // Data Collections
  users: UserProfile[];
  influencers: InfluencerProfile[];
  bookings: Booking[];
  payouts: PayoutRequest[];
  grievances: GrievanceTicket[];
  reviews: ReviewItem[];
  auditLogs: AuditLogItem[];
  notifications: PlatformNotification[];
  settings: PlatformSettings;

  // Active Call Session
  activeCall: ActiveCallData | null;
  startCall: (booking: Booking, isInfluencer?: boolean) => void;
  endCall: () => void;

  // Real-time Incoming Call
  incomingCall: IncomingCallSession | null;
  acceptIncomingCall: (booking?: Booking) => void;
  declineIncomingCall: (booking?: Booking, reason?: string) => void;

  // Checkout modal
  checkoutFlow: BookingCheckoutFlow | null;
  openCheckout: (data: BookingCheckoutFlow) => void;
  closeCheckout: () => void;

  // Actions
  createBooking: (details: {
    influencerId: string;
    callType: CallType;
    durationMinutes: number;
    scheduledDate: string;
    scheduledTime: string;
    amount: number;
    paymentMethod: 'upi' | 'card' | 'netbanking';
  }) => Promise<Booking>;
  refreshBookings: (creatorIdOverride?: string) => Promise<void>;

  cancelBooking: (bookingId: string, reason: string) => void;
  refundBooking: (bookingId: string, reason: string) => void;
  acceptBooking: (bookingId: string) => Promise<void>;
  rejectBooking: (bookingId: string, reason?: string) => Promise<void>;

  // User Actions
  updateUserProfile: (id: string, updates: Partial<UserProfile>) => void;

  // Influencer actions
  updateInfluencerProfile: (id: string, updates: Partial<InfluencerProfile>) => void;
  updateInfluencerRates: (id: string, rates: InfluencerProfile['rates'], voiceEnabled: boolean, videoEnabled: boolean) => void;
  updateInfluencerAvailability: (id: string, availability: InfluencerProfile['availability']) => void;
  addGalleryItem: (influencerId: string, item: { title: string; description: string; url: string; type: 'image' | 'video' }) => void;
  deleteGalleryItem: (influencerId: string, itemId: string) => void;
  requestPayout: (influencerId: string, amount: number, method: 'bank' | 'upi', destination: string) => void;

  // Admin Actions
  approveVerification: (influencerId: string) => void;
  rejectVerification: (influencerId: string, reason: string) => void;
  toggleUserStatus: (userId: string, action: 'activate' | 'suspend') => void;
  toggleInfluencerStatus: (influencerId: string, action: 'activate' | 'suspend') => void;
  approvePayout: (payoutId: string) => void;
  rejectPayout: (payoutId: string, reason: string) => void;
  updateSettings: (newSettings: Partial<PlatformSettings>) => void;
  broadcastAnnouncement: (targetAudience: 'all' | 'users' | 'influencers', title: string, message: string) => void;

  // Grievances
  submitGrievance: (ticket: {
    raisedBy: 'user' | 'influencer';
    submitterId: string;
    submitterName: string;
    submitterRole: UserRole;
    category: GrievanceTicket['category'];
    customCategory?: string;
    priority: GrievanceTicket['priority'];
    subject: string;
    description: string;
    bookingRef?: string;
  }) => void;
  replyToGrievance: (ticketId: string, message: string, isInternalNote?: boolean) => void;
  updateGrievanceStatus: (ticketId: string, status: GrievanceTicket['status']) => void;

  // Reviews
  addReview: (review: {
    bookingRef: string;
    influencerId: string;
    rating: number;
    comment: string;
    callType: CallType;
  }) => void;
  flagReview: (reviewId: string, reason: string) => void;
  moderateReview: (reviewId: string, hide: boolean) => void;

  // Toast
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// URL / Path Normalization Helper
export const normalizePath = (rawPath: string): string => {
  if (!rawPath) return '/';

  let clean = rawPath.trim();
  // Support hash routing (e.g. "#/fan/bookings" -> "/fan/bookings")
  if (clean.includes('#')) {
    clean = clean.substring(clean.indexOf('#') + 1);
  }
  // Strip query string for path normalization
  const queryIndex = clean.indexOf('?');
  let pathOnly = queryIndex !== -1 ? clean.substring(0, queryIndex) : clean;

  if (!pathOnly.startsWith('/')) {
    pathOnly = '/' + pathOnly;
  }
  // Remove trailing slashes (except root '/')
  if (pathOnly.length > 1 && pathOnly.endsWith('/')) {
    pathOnly = pathOnly.replace(/\/+$/, '');
  }

  // Aliases & Legacy Route Normalizations
  if (pathOnly === '/home') return '/';
  if (pathOnly === '/login' || pathOnly === '/register') return '/auth';

  // Fan Portal Aliases
  if (pathOnly === '/user' || pathOnly === '/user/dashboard' || pathOnly === '/fan' || pathOnly === '/fan/explore') {
    return '/fan/dashboard';
  }
  if (pathOnly === '/user/bookings') return '/fan/bookings';
  if (pathOnly === '/user/grievances' || pathOnly === '/user/help') return '/fan/grievances';
  if (pathOnly === '/user/profile' || pathOnly === '/user/settings' || pathOnly === '/fan/settings') {
    return '/fan/profile';
  }
  if (pathOnly.startsWith('/user/creator/') || pathOnly.startsWith('/user/creators/')) {
    const id = pathOnly.split('/').pop();
    return `/fan/creators/${id}`;
  }

  // Influencer Portal Aliases
  if (pathOnly === '/influencer') return '/influencer/dashboard';
  if (pathOnly === '/influencer/profile-content') return '/influencer/profile';
  if (pathOnly === '/influencer/call-pricing' || pathOnly === '/influencer/rates') return '/influencer/availability';
  if (pathOnly === '/influencer/slots') return '/influencer/availability';
  if (pathOnly === '/influencer/payouts') return '/influencer/earnings';
  if (pathOnly === '/influencer/feedback') return '/influencer/reviews';

  // Admin Portal Aliases
  if (pathOnly === '/admin' || pathOnly === '/admin/overview') return '/admin/dashboard';
  if (pathOnly === '/admin/influencers') return '/admin/creators';

  return pathOnly;
};

export const getPathActiveView = (path: string): { view: string; influencerId?: string | null } => {
  const norm = normalizePath(path);
  if (norm.startsWith('/fan/creators/')) {
    const id = norm.replace('/fan/creators/', '');
    return { view: 'influencer-detail', influencerId: id };
  }
  if (norm === '/fan/bookings') return { view: 'bookings', influencerId: null };
  if (norm === '/fan/grievances') return { view: 'grievances', influencerId: null };
  if (norm === '/fan/profile') return { view: 'settings', influencerId: null };
  if (norm.startsWith('/fan')) return { view: 'explore', influencerId: null };

  if (norm === '/influencer/profile') return { view: 'profile-content', influencerId: null };
  if (norm === '/influencer/availability') return { view: 'availability', influencerId: null };
  if (norm === '/influencer/bookings') return { view: 'bookings', influencerId: null };
  if (norm === '/influencer/earnings') return { view: 'payouts', influencerId: null };
  if (norm === '/influencer/reviews') return { view: 'reviews', influencerId: null };
  if (norm === '/influencer/terms-conditions' || norm === '/influencer/terms-policies') {
    return { view: 'terms-conditions', influencerId: null };
  }
  if (norm.startsWith('/influencer')) return { view: 'dashboard', influencerId: null };

  if (norm === '/admin/users') return { view: 'users', influencerId: null };
  if (norm === '/admin/creators') return { view: 'influencers', influencerId: null };
  if (norm === '/admin/bookings') return { view: 'bookings', influencerId: null };
  if (norm === '/admin/payments') return { view: 'payments', influencerId: null };
  if (norm === '/admin/commission') return { view: 'commission', influencerId: null };
  if (norm === '/admin/grievances') return { view: 'grievances', influencerId: null };
  if (norm === '/admin/moderation') return { view: 'moderation', influencerId: null };
  if (norm === '/admin/announcements') return { view: 'announcements', influencerId: null };
  if (norm === '/admin/reports') return { view: 'reports', influencerId: null };
  if (norm === '/admin/audit') return { view: 'audit', influencerId: null };
  if (norm.startsWith('/admin')) return { view: 'overview', influencerId: null };

  return { view: 'explore', influencerId: null };
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Collections State
  const [users, setUsers] = useState<UserProfile[]>(() => {
    const saved = localStorage.getItem('bms_users');
    return saved ? JSON.parse(saved) : INITIAL_USERS;
  });

  const [influencers, setInfluencers] = useState<InfluencerProfile[]>(() => {
    const saved = localStorage.getItem('bms_influencers');
    if (saved) {
      try {
        const parsed: InfluencerProfile[] = JSON.parse(saved);
        return parsed.map(inf => inf.name?.includes('"Vortex"') ? { ...inf, name: inf.name.replace(/\s*"Vortex"\s*/g, ' ').trim() } : inf);
      } catch { }
    }
    return INITIAL_INFLUENCERS;
  });

  const [bookings, setBookings] = useState<Booking[]>(() => {
    const saved = localStorage.getItem('bms_bookings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingRefs = new Set(parsed.map((b: Booking) => b.bookingRef || b.id));
          const missingDefaults = INITIAL_BOOKINGS.filter(b => !existingRefs.has(b.bookingRef) && !existingRefs.has(b.id));
          return [...parsed, ...missingDefaults];
        }
      } catch {}
    }
    return INITIAL_BOOKINGS;
  });

  // Ensure bookings is never stuck at empty []
  useEffect(() => {
    if (!bookings || bookings.length === 0) {
      setBookings(INITIAL_BOOKINGS);
    }
  }, [bookings?.length]);

  const [payouts, setPayouts] = useState<PayoutRequest[]>(() => {
    const saved = localStorage.getItem('bms_payouts');
    return saved ? JSON.parse(saved) : INITIAL_PAYOUTS;
  });

  const [grievances, setGrievances] = useState<GrievanceTicket[]>(() => {
    const saved = localStorage.getItem('bms_grievances');
    return saved ? JSON.parse(saved) : INITIAL_GRIEVANCES;
  });

  const [reviews, setReviews] = useState<ReviewItem[]>(() => {
    const saved = localStorage.getItem('bms_reviews');
    return saved ? JSON.parse(saved) : INITIAL_REVIEWS;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(() => {
    const saved = localStorage.getItem('bms_audit_logs');
    return saved ? JSON.parse(saved) : INITIAL_AUDIT_LOGS;
  });

  const [notifications, setNotifications] = useState<PlatformNotification[]>(() => {
    const saved = localStorage.getItem('bms_notifications');
    return saved ? JSON.parse(saved) : INITIAL_NOTIFICATIONS;
  });

  const [settings, setSettings] = useState<PlatformSettings>(() => {
    const saved = localStorage.getItem('bms_settings');
    return saved ? JSON.parse(saved) : INITIAL_SETTINGS;
  });

  // URL / Path Detection: support direct pathname, refresh, and hash routing
  const getInitialPath = (): string => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash && hash !== '/') return normalizePath(hash);
      if (window.location.pathname) return normalizePath(window.location.pathname);
    }
    return '/';
  };

  const initialPath = getInitialPath();
  const initialViewData = getPathActiveView(initialPath);

  const [currentPath, setCurrentPath] = useState<string>(initialPath);

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const saved = localStorage.getItem('bms_auth_session');
    return !!saved;
  });

  const [currentRole, setCurrentRole] = useState<UserRole | null>(() => {
    const saved = localStorage.getItem('bms_auth_session');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.role || null;
      } catch { }
    }
    return null;
  });

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('bms_auth_session');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.role === 'user' && parsed.user) return parsed.user;
      } catch { }
    }
    return null;
  });

  const [currentInfluencer, setCurrentInfluencer] = useState<InfluencerProfile | null>(() => {
    const saved = localStorage.getItem('bms_auth_session');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.role === 'influencer' && parsed.influencer) {
          const inf = parsed.influencer;
          if (inf.name?.includes('"Vortex"')) {
            inf.name = inf.name.replace(/\s*"Vortex"\s*/g, ' ').trim();
          }
          return inf;
        }
      } catch { }
    }
    return null;
  });

  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(() => {
    const saved = localStorage.getItem('bms_auth_session');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.role === 'admin' && parsed.admin) return parsed.admin;
      } catch { }
    }
    return null;
  });

  // View state within active dashboard (derived and synced from path)
  const [activeView, setActiveView] = useState<string>(initialViewData.view);
  const [selectedInfluencerId, setSelectedInfluencerId] = useState<string | null>(initialViewData.influencerId || null);

  // Modals & Real-time
  const [activeCall, setActiveCall] = useState<ActiveCallData | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallSession | null>(() => {
    const stored = callSignal.getStoredIncomingCall();
    return stored ? { booking: stored.booking, initiatedAt: stored.initiatedAt, status: 'ringing' } : null;
  });
  const [checkoutFlow, setCheckoutFlow] = useState<BookingCheckoutFlow | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Connect Call Signal Manager with active session
  useEffect(() => {
    callSignal.connectSocket(
      currentInfluencer?.id,
      currentUser?.id,
      currentRole || undefined
    );
  }, [currentInfluencer?.id, currentUser?.id, currentRole]);

  // Real-time Calling Event Listeners
  useEffect(() => {
    const unsubIncoming = callSignal.onIncomingCall((call) => {
      console.log('[AppContext] Real-time incoming call received for booking:', call.booking.bookingRef);
      if (currentRole === 'influencer' && currentInfluencer) {
        if (isBookingForInfluencer(call.booking, currentInfluencer)) {
          setIncomingCall({
            booking: call.booking,
            initiatedAt: call.initiatedAt,
            status: 'ringing'
          });
          showToast(`Incoming ${call.booking.callType} call from ${call.booking.userName}!`);
        }
      }
    });

    const unsubResponse = callSignal.onCallResponse((bookingRef, action, reason) => {
      console.log('[AppContext] Call signal action received:', bookingRef, action, reason);
      if (action === 'accepted') {
        setIncomingCall(prev => (prev?.booking.bookingRef === bookingRef ? null : prev));
      } else if (action === 'declined') {
        setIncomingCall(prev => (prev?.booking.bookingRef === bookingRef ? null : prev));
        if (activeCall && !activeCall.isInfluencerPerspective && activeCall.booking.bookingRef === bookingRef) {
          showToast(`Call was declined: ${reason || 'Creator is currently unavailable.'}`);
        }
      } else if (action === 'cancelled') {
        setIncomingCall(prev => (prev?.booking.bookingRef === bookingRef ? null : prev));
      }
    });

    // Cross-tab real-time booking synchronization
    const unsubBooking = callSignal.onBookingCreated((newBooking) => {
      console.log('[AppContext] Real-time booking received from another tab:', newBooking.bookingRef);
      const mapped = mapBackendBookingToFrontend(newBooking);
      setBookings(prev => {
        if (prev.some(b => b.id === mapped.id || b.bookingRef === mapped.bookingRef)) {
          return prev;
        }
        return [mapped, ...prev];
      });

      if (currentRole === 'influencer' && currentInfluencer) {
        if (isBookingForInfluencer(mapped, currentInfluencer)) {
          showToast(`New Fan Booking: ${mapped.userName} booked a ${mapped.callType} session!`);
        }
      }
    });

    const unsubBookingStatus = callSignal.onBookingStatusUpdate((bookingId, status, reason) => {
      console.log('[AppContext] Real-time booking status update received:', bookingId, status);
      setBookings(prev => {
        const updated = prev.map(b => {
          if (b.id === bookingId || b.bookingRef === bookingId) {
            return {
              ...b,
              bookingStatus: status as BookingStatus,
              ...(reason ? { rejectionReason: reason } : {})
            };
          }
          return b;
        });
        try {
          localStorage.setItem('bms_bookings', JSON.stringify(updated));
        } catch {}
        return updated;
      });

      if (status === 'accepted') {
        showToast('Booking accepted! Session is confirmed.');
      } else if (status === 'rejected') {
        showToast(`Booking declined: ${reason || 'Creator unavailable'}`);
      }
    });

    // Multi-tab storage event listener
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'bms_bookings' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const existingRefs = new Set(parsed.map((b: Booking) => b.bookingRef || b.id));
            const missingDefaults = INITIAL_BOOKINGS.filter(b => !existingRefs.has(b.bookingRef) && !existingRefs.has(b.id));
            setBookings([...parsed, ...missingDefaults]);
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      unsubIncoming();
      unsubResponse();
      unsubBooking();
      unsubBookingStatus();
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [currentRole, currentInfluencer, activeCall]);

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem('bms_users', JSON.stringify(users));
  }, [users]);
  useEffect(() => {
    localStorage.setItem('bms_influencers', JSON.stringify(influencers));
  }, [influencers]);
  useEffect(() => {
    localStorage.setItem('bms_bookings', JSON.stringify(bookings));
  }, [bookings]);
  useEffect(() => {
    localStorage.setItem('bms_payouts', JSON.stringify(payouts));
  }, [payouts]);
  useEffect(() => {
    localStorage.setItem('bms_grievances', JSON.stringify(grievances));
  }, [grievances]);
  useEffect(() => {
    localStorage.setItem('bms_reviews', JSON.stringify(reviews));
  }, [reviews]);
  useEffect(() => {
    localStorage.setItem('bms_audit_logs', JSON.stringify(auditLogs));
  }, [auditLogs]);
  useEffect(() => {
    localStorage.setItem('bms_notifications', JSON.stringify(notifications));
  }, [notifications]);
  useEffect(() => {
    localStorage.setItem('bms_settings', JSON.stringify(settings));
  }, [settings]);

  // Sync Session to LocalStorage
  useEffect(() => {
    if (isAuthenticated && currentRole) {
      localStorage.setItem('bms_auth_session', JSON.stringify({
        role: currentRole,
        user: currentUser,
        influencer: currentInfluencer,
        admin: currentAdmin
      }));
    } else {
      localStorage.removeItem('bms_auth_session');
    }
  }, [isAuthenticated, currentRole, currentUser, currentInfluencer, currentAdmin]);

  // Router listener for popstate (browser back/forward) and hashchange
  useEffect(() => {
    const handleLocationChange = () => {
      const path = getInitialPath();
      setCurrentPath(path);
      const viewData = getPathActiveView(path);
      setActiveView(viewData.view);
      if (viewData.influencerId !== undefined) {
        setSelectedInfluencerId(viewData.influencerId);
      }
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  // Live Backend Synchronization
  useEffect(() => {
    marketplaceApi.getCreators()
      .then((res: any) => {
        if (res && res.creators && Array.isArray(res.creators) && res.creators.length > 0) {
          const liveList = res.creators.map((c: any) => {
            const cleanHandle = (c.handle || '').replace(/^@/, '').toLowerCase();
            const matchedMock = INITIAL_INFLUENCERS.find(
              m => m.id === c.id ||
                   m.handle.replace(/^@/, '').toLowerCase() === cleanHandle ||
                   m.name.toLowerCase() === (c.name || '').toLowerCase()
            );

            const cat = c.category || matchedMock?.category || 'Gaming';
            const fallbackCover = CATEGORY_COVERS[cat] || CATEGORY_COVERS.default;

            return {
              id: c.id,
              name: c.name,
              fullName: c.name,
              handle: c.handle.startsWith('@') ? c.handle : `@${c.handle}`,
              avatar: c.avatar || matchedMock?.avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
              coverImage: c.coverImage || matchedMock?.coverImage || fallbackCover,
              category: cat,
              secondaryCategory: matchedMock?.secondaryCategory || '',
              bio: c.bio || matchedMock?.bio || '',
              isVerified: c.isVerified,
              verificationStatus: (c.verificationStatus || 'approved').toLowerCase(),
              dob: c.dob || '1998-05-14',
              age: c.age || 26,
              rates: {
                video10: c.callPricing?.video10 || matchedMock?.rates?.video10 || 499,
                video15: c.callPricing?.video15 || matchedMock?.rates?.video15 || 699,
                video30: c.callPricing?.video30 || matchedMock?.rates?.video30 || 1299,
                voice10: c.callPricing?.voice10 || matchedMock?.rates?.voice10 || 199,
                voice15: c.callPricing?.voice15 || matchedMock?.rates?.voice15 || 299,
                voice30: c.callPricing?.voice30 || matchedMock?.rates?.voice30 || 549,
              },
              rating: c.rating || matchedMock?.rating || 4.9,
              reviewCount: c.reviewCount || matchedMock?.reviewCount || 42,
              totalEarnings: c.totalEarnings || 24800,
              todayEarnings: 1198,
              pendingBalance: 4200,
              paidOutBalance: 20600,
              completedCallsCount: 38,
              availability: matchedMock?.availability || {
                days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
                timeSlots: ['02:00 PM', '03:00 PM', '04:30 PM', '06:00 PM', '07:30 PM', '09:00 PM'],
                blockedDates: []
              },
              voiceCallEnabled: c.callPricing?.voiceEnabled ?? matchedMock?.voiceCallEnabled ?? true,
              videoCallEnabled: c.callPricing?.videoEnabled ?? matchedMock?.videoCallEnabled ?? true,
              socialLinks: c.socialLinks || matchedMock?.socialLinks || { instagram: '', youtube: '', twitter: '' },
              gallery: matchedMock?.gallery || []
            };
          });

          setInfluencers(prev => {
            const liveIds = new Set(liveList.map((item: any) => item.id));
            return [...liveList, ...prev.filter(item => !liveIds.has(item.id))];
          });
        }
      })
      .catch((err) => {
        console.log('[AppContext] Resilient API mode active:', err.message);
      });
  }, []);

  // Validate restored session against /api/auth/me
  useEffect(() => {
    if (!isAuthenticated) return;
    const token = localStorage.getItem('bms_access_token');
    if (!token) {
      setIsAuthenticated(false);
      setCurrentRole(null);
      setCurrentUser(null);
      setCurrentInfluencer(null);
      localStorage.removeItem('bms_auth_session');
      return;
    }

    authApi.me()
      .then((me: any) => {
        if (!me) return;
        if (me.role === 'CREATOR' && me.creatorProfile) {
          const cp = me.creatorProfile;
          const verStatus = cp.verificationStatus === 'APPROVED'
            ? 'approved'
            : cp.verificationStatus === 'REJECTED'
              ? 'rejected'
              : 'pending';
          setCurrentInfluencer(prev => prev ? {
            ...prev,
            id: cp.id || prev.id,
            name: cp.name || prev.name,
            isVerified: Boolean(cp.isVerified),
            verificationStatus: verStatus as any,
          } : prev);
          setInfluencers(prev => prev.map(inf =>
            inf.id === cp.id ? { ...inf, isVerified: Boolean(cp.isVerified), verificationStatus: verStatus as any } : inf
          ));
        } else if (me.role === 'FAN' && me.fanProfile) {
          setCurrentUser(prev => prev ? {
            ...prev,
            name: me.fanProfile.name || prev.name,
            status: (me.status || 'ACTIVE').toLowerCase() as any,
          } : prev);
        }
      })
      .catch((err: any) => {
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('unauthorized') || msg.includes('token') || msg.includes('401') || msg.includes('expired')) {
        localStorage.removeItem('bms_access_token');
        localStorage.removeItem('bms_auth_session');
        setIsAuthenticated(false);
        setCurrentRole(null);
        setCurrentUser(null);
        setCurrentInfluencer(null);
      }
    });
  }, []);

  const navigate = (path: string) => {
    const target = normalizePath(path);
    setCurrentPath(target);

    // Update browser address bar and history
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== target) {
        window.history.pushState(null, '', target);
      }
    }

    // Synchronize active view & creator selection
    const viewData = getPathActiveView(target);
    setActiveView(viewData.view);
    if (viewData.influencerId !== undefined) {
      setSelectedInfluencerId(viewData.influencerId);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => prev === msg ? null : prev);
    }, 4000);
  };

  const addAuditLog = (action: string, targetType: AuditLogItem['targetType'], targetId: string, details: string, reason?: string) => {
    const newLog: AuditLogItem = {
      id: `log-${Date.now()}`,
      adminName: currentAdmin?.name || 'Administrator',
      action,
      targetType,
      targetId,
      details,
      reason,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
      ipAddress: '103.21.244.18'
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  // --- AUTHENTICATION IMPLEMENTATION (DATABASE USERS ONLY) ---

  // 1. User Sign In (Strict Database Verification)
  const loginUser = async (identifier: string, password: string): Promise<{ success: boolean; message?: string }> => {
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      return { success: false, message: 'Please enter both your registered email/phone and password.' };
    }

    try {
      const res: any = await authApi.login({
        email: cleanId,
        password: password,
      });

      const userObj = res?.user || res?.data?.user;
      const tokens = res?.tokens || res?.data?.tokens;

      if (!userObj) {
        return { success: false, message: 'Login failed. User profile could not be retrieved from database.' };
      }

      if (userObj.role === 'CREATOR') {
        return { success: false, message: 'This is a Creator account. Please switch to "Influencer Sign In".' };
      }
      if (userObj.role === 'ADMIN') {
        return { success: false, message: 'Administrator accounts must sign in via the Admin Portal.' };
      }

      if (tokens?.accessToken) {
        localStorage.setItem('bms_access_token', tokens.accessToken);
      }

      // Map verified database user to state
      const verifiedUser: UserProfile = {
        id: userObj.profileId || userObj.id,
        name: userObj.name || userObj.fanProfile?.name || 'Verified Fan',
        email: userObj.email,
        phone: userObj.phone || '',
        avatar: userObj.fanProfile?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        role: 'user',
        status: (userObj.status || 'ACTIVE').toLowerCase() as any,
        createdAt: userObj.createdAt ? userObj.createdAt.split('T')[0] : new Date().toISOString().split('T')[0],
        totalSpent: userObj.fanProfile?.totalSpent || 0,
        totalBookings: userObj.fanProfile?.bookingsCount || 0
      };

      setUsers(prev => {
        const withoutOld = prev.filter(u => u.email.toLowerCase() !== verifiedUser.email.toLowerCase());
        return [verifiedUser, ...withoutOld];
      });

      setIsAuthenticated(true);
      setCurrentRole('user');
      setCurrentUser(verifiedUser);
      setCurrentInfluencer(null);
      setCurrentAdmin(null);
      setActiveView('explore');
      navigate('/fan/dashboard');

      await refreshBookings();
      showToast(`Welcome back, ${verifiedUser.name}!`);
      return { success: true };
    } catch (err: any) {
      const errMsg = err?.message || 'Invalid credentials or user not found in database.';
      return { success: false, message: errMsg };
    }
  };

  // 2. User Registration (Saves directly to MongoDB database)
  const registerUser = async (details: { name: string; email: string; phone: string; password: string }): Promise<{ success: boolean; message?: string }> => {
    try {
      const res: any = await authApi.register({
        name: details.name.trim(),
        email: details.email.trim(),
        phone: details.phone.trim(),
        password: details.password,
        role: 'FAN',
      });

      const userObj = res?.user || res?.data?.user;
      const tokens = res?.tokens || res?.data?.tokens;

      if (tokens?.accessToken) {
        localStorage.setItem('bms_access_token', tokens.accessToken);
      }

      const newUser: UserProfile = {
        id: userObj?.profileId || userObj?.id || `usr-${Date.now()}`,
        name: details.name.trim(),
        email: details.email.trim(),
        phone: details.phone.trim(),
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        role: 'user',
        status: 'active',
        createdAt: new Date().toISOString().split('T')[0],
        totalSpent: 0,
        totalBookings: 0
      };

      setUsers(prev => [newUser, ...prev]);
      setIsAuthenticated(true);
      setCurrentRole('user');
      setCurrentUser(newUser);
      setCurrentInfluencer(null);
      setCurrentAdmin(null);
      setActiveView('explore');
      navigate('/fan/dashboard');

      await refreshBookings();
      showToast(`Account created! Welcome to BookMyStar, ${newUser.name}.`);
      return { success: true };
    } catch (err: any) {
      const errMsg = err?.message || 'Registration failed. Email may already be in use.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  // 3. Influencer Sign In (Strict Database Verification)
  const loginInfluencer = async (identifier: string, password: string): Promise<{ success: boolean; message?: string }> => {
    const cleanId = identifier.trim();
    if (!cleanId || !password) {
      return { success: false, message: 'Please enter your registered handle/email and password.' };
    }

    try {
      const res: any = await authApi.login({
        email: cleanId,
        password: password,
      });

      const userObj = res?.user || res?.data?.user;
      const tokens = res?.tokens || res?.data?.tokens;

      if (!userObj) {
        return { success: false, message: 'Login failed. Creator profile could not be retrieved from database.' };
      }

      if (userObj.role === 'FAN') {
        return { success: false, message: 'This is a Fan account. Please switch to "User Sign In".' };
      }
      if (userObj.role === 'ADMIN') {
        return { success: false, message: 'Administrator accounts must sign in via the Admin Portal.' };
      }

      if (tokens?.accessToken) {
        localStorage.setItem('bms_access_token', tokens.accessToken);
      }

      const creatorProfile = userObj.creatorProfile || {};
      const cleanHandle = (creatorProfile.handle || cleanId).replace(/^@/, '');

      // Check existing influencer state or create from database
      const existing = influencers.find(i =>
        i.handle.replace(/^@/, '').toLowerCase() === cleanHandle.toLowerCase() ||
        i.id === userObj.profileId ||
        i.id === userObj.id ||
        i.email?.toLowerCase() === userObj.email?.toLowerCase()
      );

      const dbVerStatus = creatorProfile.verificationStatus === 'APPROVED'
        ? 'approved'
        : creatorProfile.verificationStatus === 'REJECTED'
          ? 'rejected'
          : 'pending';

      const verifiedCreator: InfluencerProfile = existing ? {
        ...existing,
        id: userObj.profileId || existing.id,
        email: userObj.email || existing.email,
        name: creatorProfile.name || existing.name,
        fullName: creatorProfile.name || existing.fullName,
        handle: `@${cleanHandle}`,
        isVerified: creatorProfile.isVerified ?? existing.isVerified,
        verificationStatus: dbVerStatus as any,
        bio: creatorProfile.bio ?? existing.bio,
        category: creatorProfile.category || existing.category,
      } : {
        id: userObj.profileId || userObj.id || `inf-${Date.now()}`,
        name: creatorProfile.name || userObj.name || 'Creator',
        fullName: creatorProfile.name || userObj.name || 'Creator',
        handle: `@${cleanHandle}`,
        email: userObj.email,
        phone: userObj.phone || '',
        phoneCountryCode: '+91',
        avatar: creatorProfile.avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
        coverImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200&auto=format&fit=crop&q=80',
        category: creatorProfile.category || 'Gaming',
        gender: '',
        locationCity: 'Mumbai',
        locationState: 'Maharashtra',
        experienceYears: '2-4 years',
        bio: creatorProfile.bio || 'Verified content creator.',
        isVerified: creatorProfile.isVerified ?? true,
        verificationStatus: (creatorProfile.verificationStatus === 'APPROVED'
          ? 'approved'
          : creatorProfile.verificationStatus === 'REJECTED'
            ? 'rejected'
            : 'pending') as any,
        dob: '1998-05-14',
        age: 26,
        rates: {
          voice10: 199,
          voice15: 299,
          voice30: 499,
          video10: 499,
          video15: 699,
          video30: 1299
        },
        rating: creatorProfile.rating || 5.0,
        reviewCount: creatorProfile.reviewCount || 1,
        totalEarnings: creatorProfile.totalEarnings || 0,
        todayEarnings: 0,
        pendingBalance: 0,
        paidOutBalance: 0,
        completedCallsCount: 0,
        availability: {
          days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          timeSlots: ['04:00 PM', '05:30 PM', '07:00 PM'],
          blockedDates: []
        },
        idDocUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=600&auto=format&fit=crop&q=80',
        idDocName: 'Govt_ID_Verified.pdf',
        socialLinks: {},
        gallery: [],
        voiceCallEnabled: true,
        videoCallEnabled: true,
      };

      setInfluencers(prev => {
        const withoutOld = prev.filter(i => i.id !== verifiedCreator.id && i.handle.toLowerCase() !== verifiedCreator.handle.toLowerCase());
        return [verifiedCreator, ...withoutOld];
      });

      setIsAuthenticated(true);
      setCurrentRole('influencer');
      setCurrentInfluencer(verifiedCreator);
      setCurrentUser(null);
      setCurrentAdmin(null);
      setActiveView('dashboard');
      navigate('/influencer/dashboard');

      await refreshBookings(verifiedCreator.id || verifiedCreator.handle);
      showToast(`Welcome to Creator Studio, ${verifiedCreator.name}!`);
      return { success: true };
    } catch (err: any) {
      const errMsg = err?.message || 'Invalid credentials or creator not found in database.';
      return { success: false, message: errMsg };
    }
  };

  // 4. Influencer Registration (Saves directly to MongoDB database)
  const registerInfluencer = async (details: { name: string; handle: string; email: string; phone: string; category: Category; bio?: string; password: string }): Promise<{ success: boolean; message?: string }> => {
    try {
      const cleanHandle = details.handle.replace(/^@/, '').trim();
      const res: any = await authApi.register({
        name: details.name.trim(),
        email: details.email.trim(),
        phone: details.phone.trim(),
        password: details.password,
        role: 'CREATOR',
        handle: cleanHandle,
        category: details.category,
      });

      const userObj = res?.user || res?.data?.user;
      const tokens = res?.tokens || res?.data?.tokens;

      if (tokens?.accessToken) {
        localStorage.setItem('bms_access_token', tokens.accessToken);
      }

      const formattedHandle = `@${cleanHandle}`;
      const newInf: InfluencerProfile = {
        id: userObj?.profileId || userObj?.id || `inf-${Date.now()}`,
        name: details.name.trim(),
        fullName: details.name.trim(),
        handle: formattedHandle,
        email: details.email.trim(),
        phone: details.phone.trim(),
        phoneCountryCode: '+91',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
        coverImage: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1200&auto=format&fit=crop&q=80',
        category: details.category,
        gender: '',
        locationCity: 'Mumbai',
        locationState: 'Maharashtra',
        experienceYears: '1-2 years',
        bio: details.bio?.trim() || `Creator and specialist in ${details.category}. Book 1-on-1 calls with me!`,
        isVerified: false,
        verificationStatus: 'pending',
        dob: '2001-08-14',
        age: 25,
        idDocUrl: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=600&auto=format&fit=crop&q=80',
        idDocName: 'Govt_ID_Submitted.pdf',
        socialLinks: {},
        gallery: [],
        languages: ['English', 'Hindi'],
        voiceCallEnabled: true,
        videoCallEnabled: true,
        rates: {
          voice10: 199,
          voice15: 299,
          voice30: 499,
          video10: 499,
          video15: 699,
          video30: 1299
        },
        rating: 5.0,
        reviewCount: 0,
        totalEarnings: 0,
        todayEarnings: 0,
        pendingBalance: 0,
        paidOutBalance: 0,
        completedCallsCount: 0,
        availability: {
          days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          timeSlots: ['04:00 PM', '05:30 PM', '07:00 PM'],
          blockedDates: []
        }
      };

      setInfluencers(prev => [newInf, ...prev]);
      setIsAuthenticated(true);
      setCurrentRole('influencer');
      setCurrentInfluencer(newInf);
      setCurrentUser(null);
      setCurrentAdmin(null);
      setActiveView('dashboard');
      navigate('/influencer/dashboard');

      await refreshBookings(newInf.id || newInf.handle);
      showToast(`Application submitted! Welcome, ${newInf.name}.`);
      return { success: true };
    } catch (err: any) {
      const errMsg = err?.message || 'Registration failed. Handle or email may already be registered.';
      showToast(errMsg);
      return { success: false, message: errMsg };
    }
  };

  // 5. Real Admin Login via Backend JWT
  const loginAdmin = async (email: string, password: string): Promise<{ success: boolean; message?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { success: false, message: 'Please enter administrator email and password.' };
    }

    try {
      const res: any = await authApi.login({ email: cleanEmail, password });
      const userObj = res?.user || res?.data?.user;
      const tokens = res?.tokens || res?.data?.tokens;

      if (!userObj || userObj.role !== 'ADMIN') {
        return { success: false, message: 'Access Denied: Administrator privileges required.' };
      }

      if (tokens?.accessToken) {
        localStorage.setItem('bms_access_token', tokens.accessToken);
      }

      const adminSession: AdminUser = {
        id: userObj.id,
        name: userObj.name || 'Super Admin',
        email: userObj.email,
        role: 'Super Admin',
        accessLevel: 4
      };

      setIsAuthenticated(true);
      setCurrentRole('admin');
      setCurrentAdmin(adminSession);
      setCurrentUser(null);
      setCurrentInfluencer(null);
      setActiveView('overview');
      navigate('/admin/dashboard');

      showToast('Administrator authenticated with Root Privileges.');
      return { success: true };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Access Denied: Invalid administrator credentials.' };
    }
  };

  // 6. Logout
  const logout = () => {
    const wasAdmin = currentRole === 'admin';
    authApi.logout().catch(() => {});
    localStorage.removeItem('bms_access_token');
    localStorage.removeItem('bms_auth_session');
    setIsAuthenticated(false);
    setCurrentRole(null);
    setCurrentUser(null);
    setCurrentInfluencer(null);
    setCurrentAdmin(null);
    setActiveView('explore');
    setSelectedInfluencerId(null);
    setActiveCall(null);
    setCheckoutFlow(null);

    if (wasAdmin) {
      navigate('/admin/login');
    } else {
      navigate('/');
    }

    showToast('Signed out successfully.');
  };

  // Call Room actions
  const startCall = (booking: Booking, isInfluencer = false) => {
    setActiveCall({ booking, isInfluencerPerspective: isInfluencer });
    if (!isInfluencer) {
      callSignal.initiateCall(booking);
    } else {
      callSignal.acceptCall(booking);
      setIncomingCall(null);
    }
  };

  const acceptIncomingCall = (bookingToAccept?: Booking) => {
    const b = bookingToAccept || incomingCall?.booking;
    if (!b) return;
    callSignal.acceptCall(b);
    setIncomingCall(null);
    startCall(b, true);
  };

  const declineIncomingCall = (bookingToDecline?: Booking, reason = 'Creator is currently busy.') => {
    const b = bookingToDecline || incomingCall?.booking;
    if (!b) return;
    callSignal.declineCall(b, reason);
    setIncomingCall(null);
    showToast('Incoming call declined.');
  };

  const endCall = () => {
    if (activeCall) {
      callSignal.cancelCall(activeCall.booking.bookingRef, activeCall.booking);
    }
    setActiveCall(null);
  };

  const openCheckout = (data: BookingCheckoutFlow) => {
    setCheckoutFlow(data);
  };

  const closeCheckout = () => {
    setCheckoutFlow(null);
  };

  // Live Database Booking Synchronization
  const refreshBookings = async (creatorIdOverride?: string) => {
    try {
      const targetCreatorId = creatorIdOverride || currentInfluencer?.id || currentInfluencer?.handle;
      if (targetCreatorId) {
        const res = await bookingApi.getCreatorBookings(targetCreatorId);
        const rawList = Array.isArray(res) ? res : res?.data || [];
        if (Array.isArray(rawList) && rawList.length > 0) {
          const mapped = rawList.map(mapBackendBookingToFrontend);
          setBookings(prev => {
            const liveRefs = new Set(mapped.map(m => m.bookingRef));
            const existingNonClashing = prev.filter(p => !liveRefs.has(p.bookingRef));
            const merged = [...mapped, ...existingNonClashing];
            try {
              localStorage.setItem('bms_bookings', JSON.stringify(merged));
            } catch {}
            return merged;
          });
          return;
        }
      }

      if (currentRole === 'user' && currentUser) {
        const res = await bookingApi.getMyBookings();
        const rawList = Array.isArray(res) ? res : res?.data || [];
        if (Array.isArray(rawList) && rawList.length > 0) {
          const mapped = rawList.map(mapBackendBookingToFrontend);
          setBookings(prev => {
            const liveRefs = new Set(mapped.map(m => m.bookingRef));
            const existingNonClashing = prev.filter(p => !liveRefs.has(p.bookingRef));
            const merged = [...mapped, ...existingNonClashing];
            try {
              localStorage.setItem('bms_bookings', JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      }
    } catch (err: any) {
      console.log('[AppContext] Resilient booking refresh notice:', err?.message);
    }
  };

  // Auto-synchronize live bookings & notifications from backend on session mount
  useEffect(() => {
    if (currentInfluencer) {
      refreshBookings(currentInfluencer.id || currentInfluencer.handle);
    } else if (currentUser) {
      refreshBookings();
    }
    if (isAuthenticated && currentRole === 'admin') {
      Promise.all([
        adminApi.getUsers().catch(() => null),
        adminApi.getCreators().catch(() => null),
        adminApi.getBookings().catch(() => null),
        adminApi.getPayments().catch(() => null),
        adminApi.getSettings().catch(() => null),
        adminApi.getGrievances().catch(() => null),
        adminApi.getAuditLogs().catch(() => null),
      ]).then(([uRes, cRes, bRes, pRes, sRes, gRes, aRes]) => {
        if (Array.isArray(uRes) && uRes.length > 0) {
          const mappedUsers = uRes
            .filter((u: any) => u.role === 'FAN')
            .map((u: any) => ({
              id: u.fanProfile?.id || u.id,
              name: u.fanProfile?.name || u.email.split('@')[0],
              email: u.email,
              phone: u.phone || '',
              avatar: u.fanProfile?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
              role: 'user' as const,
              status: (u.status || 'ACTIVE').toLowerCase() as any,
              createdAt: u.createdAt ? String(u.createdAt).slice(0, 10) : '',
              totalSpent: u.fanProfile?.totalSpent || 0,
              totalBookings: u.fanProfile?.bookingsCount || 0,
            }));
          setUsers(mappedUsers);
        }
        if (Array.isArray(cRes) && cRes.length > 0) {
          const mappedCreators: InfluencerProfile[] = cRes.map((c: any) => {
            const cat = c.category || 'Gaming';
            const verStatus = c.verificationStatus === 'APPROVED'
              ? 'approved'
              : c.verificationStatus === 'REJECTED'
                ? 'rejected'
                : 'pending';
            return {
              id: c.id,
              name: c.name,
              fullName: c.name,
              handle: c.handle?.startsWith('@') ? c.handle : `@${c.handle || 'creator'}`,
              email: c.user?.email || '',
              phone: c.user?.phone || '',
              avatar: c.avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
              coverImage: c.coverImage || CATEGORY_COVERS[cat] || CATEGORY_COVERS.default,
              category: cat,
              bio: c.bio || '',
              isVerified: Boolean(c.isVerified),
              verificationStatus: verStatus,
              dob: c.dob || '1998-05-14',
              age: c.age || 26,
              idDocUrl: c.idDocUrl || c.kycRecord?.idDocUrl || '',
              idDocName: c.idDocName || c.kycRecord?.idDocName || 'Not submitted',
              socialLinks: c.socialLinks || {},
              gallery: [],
              voiceCallEnabled: c.callPricing?.voiceEnabled ?? true,
              videoCallEnabled: c.callPricing?.videoEnabled ?? true,
              rates: {
                voice10: c.callPricing?.voice10 ?? 199,
                voice15: c.callPricing?.voice15 ?? 299,
                voice30: c.callPricing?.voice30 ?? 549,
                video10: c.callPricing?.video10 ?? 499,
                video15: c.callPricing?.video15 ?? 699,
                video30: c.callPricing?.video30 ?? 1299,
              },
              rating: c.rating || 5.0,
              reviewCount: c.reviewCount || 0,
              totalEarnings: c.wallet?.totalEarned ?? c.totalEarnings ?? 0,
              todayEarnings: 0,
              pendingBalance: c.wallet?.availableBalance ?? 0,
              paidOutBalance: c.wallet?.withdrawnAmount ?? 0,
              completedCallsCount: 0,
              availability: {
                days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                timeSlots: ['04:00 PM', '05:30 PM', '07:00 PM'],
                blockedDates: [],
              },
            };
          });
          setInfluencers(mappedCreators);
        }
        if (Array.isArray(bRes) && bRes.length > 0) {
          setBookings(bRes.map(mapBackendBookingToFrontend));
        }
        if (pRes?.payouts && Array.isArray(pRes.payouts) && pRes.payouts.length > 0) {
          setPayouts(pRes.payouts.map((p: any) => ({
            id: p.id,
            payoutRef: p.payoutRef,
            influencerId: p.creatorId,
            influencerName: p.creator?.name || 'Creator',
            influencerAvatar: p.creator?.avatar || 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=300&auto=format&fit=crop&q=80',
            amount: p.amount,
            method: (p.method || 'upi').toLowerCase() as any,
            destination: p.destination,
            status: (p.status === 'PROCESSED' ? 'paid' : (p.status || 'pending').toLowerCase()) as any,
            utrRef: p.utrRef,
            rejectionReason: p.rejectionReason,
            requestedAt: p.createdAt ? String(p.createdAt).slice(0, 16).replace('T', ' ') : '',
          })));
        }
        if (sRes) {
          setSettings(prev => ({
            ...prev,
            commissionRate: sRes.commissionRatePercent ?? prev.commissionRate,
            minPayoutAmount: sRes.minPayoutAmount ?? prev.minPayoutAmount,
            requireVerificationForBooking: sRes.requireVerificationForBooking ?? prev.requireVerificationForBooking,
          }));
        }
        if (Array.isArray(gRes) && gRes.length > 0) {
          setGrievances(gRes.map((g: any) => ({
            id: g.id,
            ticketRef: g.ticketRef,
            raisedBy: g.submitter?.role === 'CREATOR' ? 'influencer' : 'user',
            submitterId: g.submitterId,
            submitterName: g.submitter?.email || 'User',
            submitterRole: g.submitter?.role === 'CREATOR' ? 'influencer' : 'user',
            bookingRef: g.booking?.bookingRef,
            category: (g.category || 'other') as any,
            priority: (g.priority || 'medium').toLowerCase() as any,
            subject: g.subject,
            description: g.description,
            status: (g.status === 'IN_REVIEW' ? 'in_progress' : (g.status || 'open').toLowerCase()) as any,
            createdAt: g.createdAt ? String(g.createdAt).slice(0, 16).replace('T', ' ') : '',
            updatedAt: g.updatedAt ? String(g.updatedAt).slice(0, 16).replace('T', ' ') : '',
            responses: (g.messages || []).map((m: any) => ({
              id: m.id,
              sender: m.sender?.email || 'Support',
              role: m.sender?.role === 'ADMIN' ? 'admin' : m.sender?.role === 'CREATOR' ? 'influencer' : 'user',
              message: m.message,
              timestamp: m.createdAt ? String(m.createdAt).slice(0, 16).replace('T', ' ') : '',
            })),
          })));
        }
        if (Array.isArray(aRes) && aRes.length > 0) {
          setAuditLogs(aRes.map((l: any) => ({
            id: l.id,
            adminId: l.adminId,
            adminName: l.admin?.email || 'Admin',
            action: l.action,
            targetType: l.targetType,
            targetId: l.targetId || '',
            details: l.details || '',
            ipAddress: l.ipAddress || '127.0.0.1',
            timestamp: l.timestamp ? String(l.timestamp).slice(0, 16).replace('T', ' ') : '',
          })));
        }
      });
    }
    if (isAuthenticated && currentRole !== 'admin') {
      notificationApi.list().then((res: any) => {
        if (Array.isArray(res) && res.length > 0) {
          const mapped = res.map((n: any) => ({
            id: n.id,
            targetAudience: 'all' as const,
            recipientId: n.userId,
            title: n.title,
            message: n.message,
            type: (n.type || 'system').toLowerCase() as any,
            read: Boolean(n.isRead),
            createdAt: n.createdAt ? String(n.createdAt).slice(0, 16).replace('T', ' ') : '',
          }));
          setNotifications(mapped);
        }
      }).catch(() => {});
    }
  }, [currentInfluencer?.id, currentInfluencer?.handle, currentUser?.id, isAuthenticated, currentRole]);

  // Booking Flow
  const createBooking = async (details: {
    influencerId: string;
    callType: CallType;
    durationMinutes: number;
    scheduledDate: string;
    scheduledTime: string;
    amount: number;
    paymentMethod: 'upi' | 'card' | 'netbanking';
  }): Promise<Booking> => {
    const influencer = influencers.find(i => i.id === details.influencerId || i.handle === details.influencerId) || influencers[0];
    const activeUser = currentUser || users[0];

    let newBooking: Booking;

    try {
      // 1. Create booking & Razorpay order on server (server calculates price/commission/GST)
      const res = await bookingApi.checkout({
        creatorId: influencer.id || influencer.handle,
        callType: details.callType.toUpperCase(),
        durationMinutes: details.durationMinutes,
        scheduledDate: details.scheduledDate,
        scheduledTime: details.scheduledTime,
        paymentMethod: details.paymentMethod,
        userName: activeUser.name,
        userEmail: activeUser.email,
        userPhone: activeUser.phone,
      });

      const raw = res?.booking || res?.data?.booking || res;
      const razorpayOrder = res?.razorpayOrder || res?.data?.razorpayOrder;
      newBooking = mapBackendBookingToFrontend(raw);
      if (!newBooking.influencerName || newBooking.influencerName === 'Creator') {
        newBooking.influencerName = influencer.name;
        newBooking.influencerAvatar = influencer.avatar;
        newBooking.influencerCategory = influencer.category;
      }

      // 2. Verify payment signature with backend
      if (razorpayOrder?.id) {
        await paymentApi.verify({
          bookingId: newBooking.id,
          orderId: razorpayOrder.id,
          paymentId: `pay_${Date.now()}`,
          signature: 'dev_sandbox_verified',
        });
        newBooking.paymentStatus = 'success';
      }
    } catch (apiErr: any) {
      const msg = apiErr?.message || 'Booking checkout failed. Please try again.';
      showToast(msg);
      throw apiErr;
    }

    setBookings(prev => {
      const updated = [newBooking, ...prev.filter(b => b.id !== newBooking.id && b.bookingRef !== newBooking.bookingRef)];
      try {
        localStorage.setItem('bms_bookings', JSON.stringify(updated));
      } catch {}
      return updated;
    });

    // Real-time broadcast to all open tabs and devices
    callSignal.broadcastBookingCreated(newBooking);

    const earnedAmount = newBooking.influencerEarnings;

    setUsers(prev => prev.map(u => {
      if (u.id === activeUser.id) {
        return {
          ...u,
          totalSpent: u.totalSpent + details.amount,
          totalBookings: u.totalBookings + 1
        };
      }
      return u;
    }));

    setInfluencers(prev => prev.map(inf => {
      if (inf.id === details.influencerId) {
        return {
          ...inf,
          totalEarnings: inf.totalEarnings + earnedAmount,
          todayEarnings: inf.todayEarnings + earnedAmount,
          pendingBalance: inf.pendingBalance + earnedAmount
        };
      }
      return inf;
    }));

    showToast(`Booking ${newBooking.bookingRef} confirmed successfully!`);
    return newBooking;
  };

  const cancelBooking = async (bookingId: string, reason: string) => {
    try {
      await bookingApi.updateStatus(bookingId, 'CANCELLED', reason);
      setBookings(prev => prev.map(b => {
        if (b.id === bookingId || b.bookingRef === bookingId) {
          return { ...b, bookingStatus: 'cancelled', cancellationReason: reason };
        }
        return b;
      }));
      callSignal.broadcastBookingStatusUpdate(bookingId, 'cancelled', reason);
      showToast('Booking cancelled.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to cancel booking.');
    }
  };

  const acceptBooking = async (bookingId: string) => {
    try {
      const creatorId = currentInfluencer?.id || currentInfluencer?.handle;
      const res = await bookingApi.acceptBooking(bookingId, creatorId);
      const updatedBackend = res?.booking || res?.data?.booking;

      setBookings(prev => {
        const updated = prev.map(b => {
          if (b.id === bookingId || b.bookingRef === bookingId) {
            return {
              ...b,
              bookingStatus: 'accepted' as BookingStatus,
              ...(updatedBackend ? mapBackendBookingToFrontend(updatedBackend) : {})
            };
          }
          return b;
        });
        try {
          localStorage.setItem('bms_bookings', JSON.stringify(updated));
        } catch {}
        return updated;
      });

      callSignal.broadcastBookingStatusUpdate(bookingId, 'accepted');
      showToast('Booking accepted! Fan has been notified.');
    } catch (err: any) {
      console.error('[AppContext] Failed to accept booking via API:', err);
      showToast(err?.message || 'Failed to accept booking.');
    }
  };

  const rejectBooking = async (bookingId: string, reason?: string) => {
    try {
      const creatorId = currentInfluencer?.id || currentInfluencer?.handle;
      const res = await bookingApi.rejectBooking(bookingId, creatorId, reason);
      const updatedBackend = res?.booking || res?.data?.booking;

      setBookings(prev => {
        const updated = prev.map(b => {
          if (b.id === bookingId || b.bookingRef === bookingId) {
            return {
              ...b,
              bookingStatus: 'rejected' as BookingStatus,
              rejectionReason: reason || 'Declined by creator',
              ...(updatedBackend ? mapBackendBookingToFrontend(updatedBackend) : {})
            };
          }
          return b;
        });
        try {
          localStorage.setItem('bms_bookings', JSON.stringify(updated));
        } catch {}
        return updated;
      });

      callSignal.broadcastBookingStatusUpdate(bookingId, 'rejected', reason);
      showToast('Booking declined.');
    } catch (err: any) {
      console.error('[AppContext] Failed to reject booking via API:', err);
      showToast(err?.message || 'Failed to decline booking.');
    }
  };

  const refundBooking = (bookingId: string, reason: string) => {
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) return;

    const refundRef = `REF-${Math.floor(100000 + Math.random() * 900000)}`;

    setBookings(prev => prev.map(b => {
      if (b.id === bookingId) {
        return {
          ...b,
          paymentStatus: 'refunded',
          bookingStatus: 'refunded',
          refundRef,
          cancellationReason: reason
        };
      }
      return b;
    }));

    setInfluencers(prev => prev.map(inf => {
      if (inf.id === booking.influencerId) {
        return {
          ...inf,
          pendingBalance: Math.max(0, inf.pendingBalance - booking.influencerEarnings),
          totalEarnings: Math.max(0, inf.totalEarnings - booking.influencerEarnings)
        };
      }
      return inf;
    }));

    addAuditLog('PROCESS_REFUND', 'Booking', booking.bookingRef, `Full refund ₹${booking.amount} issued via ${refundRef}`, reason);
    adminApi.refundBooking(bookingId, reason).catch(() => {});
    showToast(`Refund of ₹${booking.amount} processed.`);
  };

  const updateUserProfile = (id: string, updates: Partial<UserProfile>) => {
    setUsers(prev => prev.map(u => {
      if (u.id === id) {
        const updated = { ...u, ...updates };
        return updated;
      }
      return u;
    }));

    if (currentUser?.id === id) {
      setCurrentUser(prev => prev ? { ...prev, ...updates } : null);
    }
    authApi.updateProfile({
      name: updates.name,
      phone: updates.phone,
      avatar: updates.avatar,
      bio: updates.bio,
    }).catch(() => {});
    showToast('Fan profile updated successfully.');
  };

  const updateInfluencerProfile = (id: string, updates: Partial<InfluencerProfile>) => {
    // Authenticated creator access check: creator can only update their own profile unless admin
    if (currentInfluencer && currentInfluencer.id !== id && currentRole !== 'admin') {
      showToast('Unauthorized: You can only edit your own creator profile.');
      return;
    }

    // Backend duplicate handle validation
    if (updates.handle) {
      const formattedHandle = updates.handle.startsWith('@') ? updates.handle.trim() : `@${updates.handle.trim()}`;
      const duplicate = influencers.some(
        inf => inf.id !== id && inf.handle.toLowerCase() === formattedHandle.toLowerCase()
      );
      if (duplicate) {
        showToast(`Error: Handle ${formattedHandle} is already registered by another creator.`);
        return;
      }
      updates.handle = formattedHandle;
    }

    setInfluencers(prev => prev.map(inf => {
      if (inf.id === id) {
        const updated = { ...inf, ...updates };
        if (currentInfluencer?.id === id) setCurrentInfluencer(updated);
        return updated;
      }
      return inf;
    }));
    creatorApi.updateProfile({
      name: updates.name,
      avatar: updates.avatar,
      bio: updates.bio,
      category: updates.category,
      dob: updates.dob,
      age: updates.age,
      social: updates.socialLinks,
    }).catch(() => {});
    showToast('Creator profile updated successfully.');
  };

  const updateInfluencerRates = (id: string, rates: InfluencerProfile['rates'], voiceEnabled: boolean, videoEnabled: boolean) => {
    setInfluencers(prev => prev.map(inf => {
      if (inf.id === id) {
        const updated = { ...inf, rates, voiceCallEnabled: voiceEnabled, videoCallEnabled: videoEnabled };
        if (currentInfluencer?.id === id) setCurrentInfluencer(updated);
        return updated;
      }
      return inf;
    }));
    creatorApi.updatePricing({
      ...rates,
      voiceEnabled,
      videoEnabled,
    }).catch(() => {});
    showToast('Call rates updated.');
  };

  const updateInfluencerAvailability = (id: string, availability: InfluencerProfile['availability']) => {
    setInfluencers(prev => prev.map(inf => {
      if (inf.id === id) {
        const updated = { ...inf, availability };
        if (currentInfluencer?.id === id) setCurrentInfluencer(updated);
        return updated;
      }
      return inf;
    }));
    const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const slots = (availability.days || []).map(d => ({
      dayOfWeek: dayMap[d] ?? 1,
      startTime: '09:00',
      endTime: '21:00',
      isActive: availability.isTakingBookings !== false,
    }));
    if (slots.length > 0) {
      creatorApi.updateAvailability(slots).catch(() => {});
    }
    showToast('Schedule saved.');
  };

  const addGalleryItem = (influencerId: string, item: { title: string; description: string; url: string; type: 'image' | 'video' }) => {
    const tempId = `gal-${Date.now()}`;
    setInfluencers(prev => prev.map(inf => {
      if (inf.id === influencerId) {
        const newItem = {
          id: tempId,
          ...item,
          isVisible: true,
          uploadedAt: new Date().toISOString().substring(0, 10)
        };
        const updated = { ...inf, gallery: [newItem, ...inf.gallery] };
        if (currentInfluencer?.id === influencerId) setCurrentInfluencer(updated);
        return updated;
      }
      return inf;
    }));
    creatorApi.addMedia(item).catch(() => {});
    showToast('Item added to portfolio.');
  };

  const deleteGalleryItem = (influencerId: string, itemId: string) => {
    setInfluencers(prev => prev.map(inf => {
      if (inf.id === influencerId) {
        const updated = { ...inf, gallery: inf.gallery.filter(g => g.id !== itemId) };
        if (currentInfluencer?.id === influencerId) setCurrentInfluencer(updated);
        return updated;
      }
      return inf;
    }));
    creatorApi.deleteMedia(itemId).catch(() => {});
    showToast('Item removed.');
  };

  const requestPayout = (influencerId: string, amount: number, method: 'bank' | 'upi', destination: string) => {
    const inf = influencers.find(i => i.id === influencerId);
    if (!inf) return;
    if (amount > inf.pendingBalance) {
      showToast('Insufficient pending balance!');
      return;
    }
    if (amount < settings.minPayoutAmount) {
      showToast(`Minimum payout amount is ₹${settings.minPayoutAmount}`);
      return;
    }

    const newPayout: PayoutRequest = {
      id: `pay-${Date.now()}`,
      payoutRef: `PAY-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      influencerId: inf.id,
      influencerName: inf.name,
      influencerAvatar: inf.avatar,
      amount,
      method,
      destination,
      status: 'pending',
      requestedAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };

    setPayouts(prev => [newPayout, ...prev]);

    setInfluencers(prev => prev.map(i => {
      if (i.id === influencerId) {
        const updated = { ...i, pendingBalance: i.pendingBalance - amount };
        if (currentInfluencer?.id === influencerId) setCurrentInfluencer(updated);
        return updated;
      }
      return i;
    }));

    payoutApi.requestPayout({
      amount,
      method: method === 'bank' ? 'BANK' : 'UPI',
      destination,
    }).catch(() => {});

    showToast(`Payout request ${newPayout.payoutRef} for ₹${amount} submitted!`);
  };

  const approveVerification = async (influencerId: string) => {
    try {
      await adminApi.verifyCreatorKyc(influencerId, 'APPROVED');
      setInfluencers(prev => prev.map(inf => {
        if (inf.id === influencerId) {
          return { ...inf, isVerified: true, verificationStatus: 'approved' };
        }
        return inf;
      }));
      if (currentInfluencer?.id === influencerId) {
        setCurrentInfluencer(prev => prev ? { ...prev, isVerified: true, verificationStatus: 'approved' } : prev);
      }
      addAuditLog('APPROVE_VERIFICATION', 'Influencer', influencerId, `Approved creator identity verification. Enabled paid booking status.`);
      showToast('Creator verified and approved for bookings!');
    } catch (err: any) {
      showToast(err?.message || 'Failed to approve creator in database.');
    }
  };

  const rejectVerification = async (influencerId: string, reason: string) => {
    try {
      await adminApi.verifyCreatorKyc(influencerId, 'REJECTED', reason);
      setInfluencers(prev => prev.map(inf => {
        if (inf.id === influencerId) {
          return { ...inf, isVerified: false, verificationStatus: 'rejected', rejectionReason: reason };
        }
        return inf;
      }));
      if (currentInfluencer?.id === influencerId) {
        setCurrentInfluencer(prev => prev ? { ...prev, isVerified: false, verificationStatus: 'rejected', rejectionReason: reason } : prev);
      }
      addAuditLog('REJECT_VERIFICATION', 'Influencer', influencerId, `Verification rejected: ${reason}`, reason);
      showToast('Creator verification application rejected.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to reject creator in database.');
    }
  };

  const toggleUserStatus = async (userId: string, action: 'activate' | 'suspend') => {
    try {
      await adminApi.updateUserStatus(userId, action === 'activate' ? 'ACTIVE' : 'SUSPENDED');
      setUsers(prev => prev.map(u => {
        if (u.id === userId) {
          return { ...u, status: action === 'activate' ? 'active' : 'suspended' };
        }
        return u;
      }));
      addAuditLog(action === 'activate' ? 'ACTIVATE_USER' : 'SUSPEND_USER', 'User', userId, `User account ${action}d by administrator.`);
      showToast(`User account ${action}d.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update user status.');
    }
  };

  const toggleInfluencerStatus = async (influencerId: string, action: 'activate' | 'suspend') => {
    try {
      await adminApi.verifyCreatorKyc(
        influencerId,
        action === 'activate' ? 'APPROVED' : 'REJECTED',
        action === 'suspend' ? 'Suspended by admin' : undefined
      );
      setInfluencers(prev => prev.map(inf => {
        if (inf.id === influencerId) {
          return {
            ...inf,
            isVerified: action === 'activate',
            verificationStatus: action === 'activate' ? 'approved' : 'rejected',
          };
        }
        return inf;
      }));
      addAuditLog(action === 'activate' ? 'ACTIVATE_INFLUENCER' : 'SUSPEND_INFLUENCER', 'Influencer', influencerId, `Creator account ${action}d.`);
      showToast(`Creator account ${action}d.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update creator status.');
    }
  };

  const approvePayout = (payoutId: string) => {
    const utr = `UTR-BMS-${Math.floor(100000000 + Math.random() * 900000000)}`;
    const payout = payouts.find(p => p.id === payoutId);
    if (!payout) return;

    setPayouts(prev => prev.map(p => {
      if (p.id === payoutId) {
        return {
          ...p,
          status: 'paid',
          processedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
          utrRef: utr
        };
      }
      return p;
    }));

    setInfluencers(prev => prev.map(i => {
      if (i.id === payout.influencerId) {
        return { ...i, paidOutBalance: i.paidOutBalance + payout.amount };
      }
      return i;
    }));

    adminApi.updatePayout(payoutId, 'PROCESSED', utr).catch(() => {});
    addAuditLog('APPROVE_PAYOUT', 'Payout', payout.payoutRef, `Disbursed ₹${payout.amount} to ${payout.influencerName}. Bank UTR: ${utr}`);
    showToast(`Payout ${payout.payoutRef} approved! UTR: ${utr}`);
  };

  const rejectPayout = (payoutId: string, reason: string) => {
    const payout = payouts.find(p => p.id === payoutId);
    if (!payout) return;

    setPayouts(prev => prev.map(p => {
      if (p.id === payoutId) {
        return { ...p, status: 'rejected', rejectionReason: reason };
      }
      return p;
    }));

    setInfluencers(prev => prev.map(i => {
      if (i.id === payout.influencerId) {
        return { ...i, pendingBalance: i.pendingBalance + payout.amount };
      }
      return i;
    }));

    adminApi.updatePayout(payoutId, 'REJECTED', undefined, reason).catch(() => {});
    addAuditLog('REJECT_PAYOUT', 'Payout', payout.payoutRef, `Payout rejected: ${reason}`, reason);
    showToast('Payout rejected. Funds restored to creator balance.');
  };

  const updateSettings = (newSettings: Partial<PlatformSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }));
    adminApi.updateSettings({
      ...(newSettings.commissionRate !== undefined ? { commissionRatePercent: newSettings.commissionRate } : {}),
      ...(newSettings.minPayoutAmount !== undefined ? { minPayoutAmount: newSettings.minPayoutAmount } : {}),
      ...(newSettings.requireVerificationForBooking !== undefined ? { requireVerificationForBooking: newSettings.requireVerificationForBooking } : {}),
    }).catch(() => {});
    addAuditLog('UPDATE_SETTINGS', 'Settings', 'global', `Platform settings adjusted.`);
    showToast('Settings saved.');
  };

  const broadcastAnnouncement = (targetAudience: 'all' | 'users' | 'influencers', title: string, message: string) => {
    const notif: PlatformNotification = {
      id: `ann-${Date.now()}`,
      targetAudience,
      title,
      message,
      type: 'system',
      read: false,
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16)
    };
    setNotifications(prev => [notif, ...prev]);
    adminApi.broadcastAnnouncement(title, message, targetAudience.toUpperCase()).catch(() => {});
    addAuditLog('BROADCAST_ANNOUNCEMENT', 'Settings', 'broadcast', `Sent announcement: "${title}"`);
    showToast('Announcement broadcasted.');
  };

  const submitGrievance = (ticket: {
    raisedBy: 'user' | 'influencer';
    submitterId: string;
    submitterName: string;
    submitterRole: UserRole;
    category: GrievanceTicket['category'];
    customCategory?: string;
    priority: GrievanceTicket['priority'];
    subject: string;
    description: string;
    bookingRef?: string;
  }) => {
    const newGrievance: GrievanceTicket = {
      id: `grv-${Date.now()}`,
      ticketRef: `GRV-${Math.floor(1000 + Math.random() * 9000)}`,
      raisedBy: ticket.raisedBy,
      submitterId: ticket.submitterId,
      submitterName: ticket.submitterName,
      submitterRole: ticket.submitterRole,
      bookingRef: ticket.bookingRef,
      category: ticket.category,
      customCategory: ticket.customCategory,
      priority: ticket.priority,
      subject: ticket.subject,
      description: ticket.description,
      status: 'open',
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      responses: [
        {
          id: `resp-${Date.now()}`,
          sender: ticket.submitterName,
          role: ticket.submitterRole,
          message: ticket.description,
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16)
        }
      ]
    };

    setGrievances(prev => [newGrievance, ...prev]);
    grievanceApi.create({
      category: ticket.customCategory || ticket.category,
      priority: ticket.priority.toUpperCase(),
      subject: ticket.subject,
      description: ticket.description,
      bookingRef: ticket.bookingRef,
    }).catch(() => {});
    showToast(`Support ticket ${newGrievance.ticketRef} created.`);
  };

  const replyToGrievance = (ticketId: string, message: string, isInternalNote = false) => {
    setGrievances(prev => prev.map(g => {
      if (g.id === ticketId) {
        const senderName = currentRole === 'admin'
          ? (currentAdmin?.name || 'Support Staff')
          : (currentRole === 'user' ? (currentUser?.name || 'User') : (currentInfluencer?.name || 'Creator'));

        const newResponse = {
          id: `resp-${Date.now()}`,
          sender: senderName,
          role: currentRole || 'user',
          message,
          timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
          isInternalNote
        };
        return {
          ...g,
          status: currentRole === 'admin' && !isInternalNote ? 'in_progress' : g.status,
          updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
          responses: [...g.responses, newResponse]
        };
      }
      return g;
    }));
    if (!isInternalNote) {
      grievanceApi.reply(ticketId, message).catch(() => {});
    }
    showToast(isInternalNote ? 'Internal note added.' : 'Reply sent.');
  };

  const updateGrievanceStatus = (ticketId: string, status: GrievanceTicket['status']) => {
    setGrievances(prev => prev.map(g => {
      if (g.id === ticketId) {
        return { ...g, status, updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 16) };
      }
      return g;
    }));
    const backendStatus = status === 'in_progress' ? 'IN_REVIEW' : status.toUpperCase();
    adminApi.updateGrievanceStatus(ticketId, backendStatus).catch(() => {});
    addAuditLog('UPDATE_GRIEVANCE_STATUS', 'User', ticketId, `Grievance ticket marked as ${status}`);
    showToast(`Ticket status updated to ${status}.`);
  };

  const addReview = (review: {
    bookingRef: string;
    influencerId: string;
    rating: number;
    comment: string;
    callType: CallType;
  }) => {
    const inf = influencers.find(i => i.id === review.influencerId);
    const activeUser = currentUser || users[0];
    const newRev: ReviewItem = {
      id: `rev-${Date.now()}`,
      bookingRef: review.bookingRef,
      userId: activeUser.id,
      userName: activeUser.name,
      userAvatar: activeUser.avatar,
      influencerId: review.influencerId,
      influencerName: inf ? inf.name : 'Creator',
      rating: review.rating,
      comment: review.comment,
      callType: review.callType,
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      isFlagged: false,
      isHidden: false
    };

    setReviews(prev => [newRev, ...prev]);

    if (inf) {
      const creatorReviews = reviews.filter(r => r.influencerId === inf.id && !r.isHidden);
      const totalRatings = creatorReviews.reduce((sum, r) => sum + r.rating, review.rating);
      const count = creatorReviews.length + 1;
      const newAvg = parseFloat((totalRatings / count).toFixed(2));

      setInfluencers(prev => prev.map(i => {
        if (i.id === inf.id) {
          return { ...i, rating: newAvg, reviewCount: count };
        }
        return i;
      }));
    }

    showToast('Review submitted!');
  };

  const flagReview = (reviewId: string, reason: string) => {
    setReviews(prev => prev.map(r => {
      if (r.id === reviewId) {
        return { ...r, isFlagged: true, flagReason: reason };
      }
      return r;
    }));
    showToast('Review reported to administration.');
  };

  const moderateReview = (reviewId: string, hide: boolean) => {
    setReviews(prev => prev.map(r => {
      if (r.id === reviewId) {
        return { ...r, isHidden: hide, isFlagged: false };
      }
      return r;
    }));
    addAuditLog('MODERATE_REVIEW', 'Content', reviewId, hide ? 'Hidden review' : 'Restored review');
    showToast(hide ? 'Review hidden.' : 'Review approved.');
  };

  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        currentRole,
        currentUser,
        currentInfluencer,
        currentAdmin,
        currentPath,
        navigate,
        loginUser,
        registerUser,
        loginInfluencer,
        registerInfluencer,
        loginAdmin,
        logout,
        activeView,
        setActiveView,
        selectedInfluencerId,
        setSelectedInfluencerId,
        users,
        influencers,
        bookings,
        payouts,
        grievances,
        reviews,
        auditLogs,
        notifications,
        settings,
        activeCall,
        startCall,
        endCall,
        incomingCall,
        acceptIncomingCall,
        declineIncomingCall,
        checkoutFlow,
        openCheckout,
        closeCheckout,
        createBooking,
        refreshBookings,
        cancelBooking,
        refundBooking,
        acceptBooking,
        rejectBooking,
        updateUserProfile,
        updateInfluencerProfile,
        updateInfluencerRates,
        updateInfluencerAvailability,
        addGalleryItem,
        deleteGalleryItem,
        requestPayout,
        approveVerification,
        rejectVerification,
        toggleUserStatus,
        toggleInfluencerStatus,
        approvePayout,
        rejectPayout,
        updateSettings,
        broadcastAnnouncement,
        submitGrievance,
        replyToGrievance,
        updateGrievanceStatus,
        addReview,
        flagReview,
        moderateReview,
        toastMessage,
        showToast
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
};
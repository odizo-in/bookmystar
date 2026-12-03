// BookMyStar API Client Service
// Native fetch wrapper with Axios-like API, automatic credentials handling, and baseURL support

const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data: T;
  errors?: string[];
}

class ApiClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  private async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseURL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

    const defaultHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    // Attach Bearer token if saved in local session
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('bms_access_token');
      if (token) {
        defaultHeaders['Authorization'] = `Bearer ${token}`;
      }
    }

    const config: RequestInit = {
      ...options,
      credentials: 'include', // sends httpOnly cookies automatically
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
    };

    try {
      const response = await fetch(url, config);
      const rawText = await response.text();
      let data: any = {};

      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = { message: rawText };
        }
      }

      if (!response.ok) {
        const fallbackMsg =
          response.status >= 502 || (response.status === 500 && !rawText)
            ? 'Backend server is unreachable. Please ensure the backend server is running on port 5000.'
            : `HTTP error ${response.status}`;
        throw new Error(data?.message || fallbackMsg);
      }

      return data?.data !== undefined ? data.data : data;
    } catch (error: any) {
      console.warn(`[ApiClient] Request to ${endpoint} failed:`, error.message);
      throw error;
    }
  }

  get<T = any>(endpoint: string, headers?: HeadersInit) {
    return this.request<T>(endpoint, { method: 'GET', headers });
  }

  post<T = any>(endpoint: string, body?: any, headers?: HeadersInit) {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  }

  put<T = any>(endpoint: string, body?: any, headers?: HeadersInit) {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
      headers,
    });
  }

  delete<T = any>(endpoint: string, headers?: HeadersInit) {
    return this.request<T>(endpoint, { method: 'DELETE', headers });
  }
}

export const api = new ApiClient(API_BASE_URL);

// Export domain endpoints
export const authApi = {
  login: (credentials: any) => api.post('/auth/login', credentials),
  register: (payload: any) => api.post('/auth/register', payload),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) => api.post('/auth/reset-password', { token, newPassword }),
  updateProfile: (payload: { name?: string; phone?: string; avatar?: string; bio?: string }) =>
    api.put('/auth/profile', payload),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post('/auth/change-password', { currentPassword, newPassword }),
  deactivateAccount: () => api.post('/auth/deactivate'),
};

export const marketplaceApi = {
  getCreators: (params?: Record<string, string>) => {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return api.get(`/marketplace/creators${query}`);
  },
  getCreator: (idOrHandle: string) => api.get(`/marketplace/creators/${idOrHandle}`),
  getCategories: () => api.get('/marketplace/categories'),
};

export const bookingApi = {
  lockSlot: (payload: any) => api.post('/bookings/lock-slot', payload),
  releaseSlot: (payload: any) => api.post('/bookings/release-slot', payload),
  calculatePrice: (creatorId: string, callType: string, duration: number) =>
    api.get(`/bookings/calculate-price?creatorId=${encodeURIComponent(creatorId)}&callType=${callType}&durationMinutes=${duration}`),
  checkout: (payload: any) => api.post('/bookings/checkout', payload),
  getCreatorBookings: (creatorId: string) =>
    api.get(`/bookings/creator/${encodeURIComponent(creatorId)}`).catch(() => api.get(`/bookings/my-bookings?creatorId=${encodeURIComponent(creatorId)}`)),
  getMyBookings: (params?: Record<string, string>) => {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return api.get(`/bookings/my-bookings${query}`);
  },
  acceptBooking: (bookingId: string, creatorId?: string) =>
    api.post(`/bookings/${encodeURIComponent(bookingId)}/accept`, { creatorId }),
  rejectBooking: (bookingId: string, creatorId?: string, reason?: string) =>
    api.post(`/bookings/${encodeURIComponent(bookingId)}/reject`, { creatorId, reason }),
  updateStatus: (bookingId: string, status: string, reason?: string) =>
    api.put(`/bookings/${encodeURIComponent(bookingId)}/status`, { status, reason }),
};

export const callApi = {
  getToken: (bookingRef: string) => api.get(`/calls/token/${bookingRef}`),
  endSession: (roomName: string, actualDurationSec: number, reason?: string) =>
    api.post(`/calls/end/${roomName}`, { actualDurationSec, terminationReason: reason }),
};

export const paymentApi = {
  verify: (payload: { bookingId?: string; orderId: string; paymentId: string; signature: string }) =>
    api.post('/payments/verify', payload),
  getInvoice: (bookingRef: string) => api.get(`/payments/invoice/${encodeURIComponent(bookingRef)}`),
};

export const reviewApi = {
  getCreatorReviews: (creatorId: string) => api.get(`/reviews/creator/${encodeURIComponent(creatorId)}`),
  create: (payload: { bookingRef: string; creatorId: string; rating: number; comment: string }) =>
    api.post('/reviews', payload),
};

export const grievanceApi = {
  create: (payload: { category: string; priority?: string; subject: string; description: string; bookingRef?: string }) =>
    api.post('/grievances', payload),
  getMyTickets: () => api.get('/grievances/my-tickets'),
  reply: (id: string, message: string) => api.post(`/grievances/${encodeURIComponent(id)}/reply`, { message }),
};

export const creatorApi = {
  getStudioStats: () => api.get('/creator/studio/stats'),
  updateProfile: (payload: any) => api.put('/creator/profile', payload),
  updatePricing: (payload: any) => api.put('/creator/pricing', payload),
  updateAvailability: (slots: Array<{ dayOfWeek: number; startTime: string; endTime: string; isActive: boolean }>) =>
    api.put('/creator/availability', { slots }),
  submitKyc: (payload: { idDocType: 'AADHAAR' | 'PAN' | 'PASSPORT'; idDocUrl: string; idDocName: string }) =>
    api.post('/creator/kyc', payload),
  addMedia: (payload: { title: string; description?: string; url: string; type: 'image' | 'video' }) =>
    api.post('/creator/media', payload),
  deleteMedia: (id: string) => api.delete(`/creator/media/${encodeURIComponent(id)}`),
};

export const payoutApi = {
  requestPayout: (payload: { amount: number; method: 'BANK' | 'UPI'; destination: string }) =>
    api.post('/payouts/request', payload),
  getMyPayouts: () => api.get('/payouts/my-payouts'),
};

export const notificationApi = {
  list: () => api.get('/notifications'),
  markRead: (id: string) => api.put(`/notifications/${encodeURIComponent(id)}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
};

export const adminApi = {
  getOverview: () => api.get('/admin/overview'),
  getUsers: () => api.get('/admin/users'),
  updateUserStatus: (id: string, status: string, reason?: string) =>
    api.put(`/admin/users/${id}/status`, { status, reason }),
  getCreators: () => api.get('/admin/creators'),
  verifyCreatorKyc: (id: string, status: 'APPROVED' | 'REJECTED', rejectionReason?: string) =>
    api.post(`/admin/creators/${id}/kyc`, { status, rejectionReason }),
  getBookings: () => api.get('/admin/bookings'),
  refundBooking: (id: string, reason: string) => api.post(`/admin/bookings/${id}/refund`, { reason }),
  getPayments: () => api.get('/admin/payments'),
  updatePayout: (id: string, status: string, utrRef?: string, rejectionReason?: string) =>
    api.put(`/admin/payouts/${id}`, { status, utrRef, rejectionReason }),
  getSettings: () => api.get('/admin/settings'),
  updateSettings: (settings: any) => api.put('/admin/settings', settings),
  getGrievances: () => api.get('/admin/grievances'),
  updateGrievanceStatus: (id: string, status: string, internalNotes?: string) =>
    api.put(`/admin/grievances/${id}`, { status, internalNotes }),
  getModeration: () => api.get('/admin/moderation'),
  moderateReview: (id: string, isHidden: boolean, actionReason?: string) =>
    api.put(`/admin/moderation/${id}`, { isHidden, actionReason }),
  moderateMedia: (id: string, isVisible: boolean, reason?: string) =>
    api.put(`/admin/media/${id}`, { isVisible, reason }),
  getAnnouncements: () => api.get('/admin/announcements'),
  broadcastAnnouncement: (title: string, message: string, targetAudience = 'ALL') =>
    api.post('/admin/announcements', { title, message, targetAudience }),
  getAuditLogs: () => api.get('/admin/audit-logs'),
  getStaff: () => api.get('/admin/staff'),
  createStaff: (payload: { email: string; password: string }) => api.post('/admin/staff', payload),
};

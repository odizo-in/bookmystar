// BookMyStar Real-Time Calling & Signaling Client
// Provides high-reliability real-time incoming call signaling using:
// 1. Cross-tab BroadcastChannel (instant zero-latency sync)
// 2. Storage event listener (multi-window browser fallback)
// 3. Socket.IO client (multi-device & backend real-time WebSockets)
// 4. Web Audio API synthesized ringing chime (no external MP3 dependencies)

import { io, Socket } from 'socket.io-client';
import { Booking } from '../types';

export interface IncomingCallPayload {
  booking: Booking;
  initiatedAt: number;
}

type IncomingCallHandler = (call: IncomingCallPayload) => void;
type CallResponseHandler = (bookingRef: string, action: 'accepted' | 'declined' | 'cancelled', reason?: string) => void;
type BookingCreatedHandler = (booking: Booking) => void;
type BookingStatusUpdateHandler = (bookingId: string, status: string, reason?: string) => void;

class CallSignalManager {
  private socket: Socket | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private incomingCallHandlers: Set<IncomingCallHandler> = new Set();
  private callResponseHandlers: Set<CallResponseHandler> = new Set();
  private bookingCreatedHandlers: Set<BookingCreatedHandler> = new Set();
  private bookingStatusUpdateHandlers: Set<BookingStatusUpdateHandler> = new Set();
  private audioContext: AudioContext | null = null;
  private ringInterval: any = null;
  private isRinging = false;
  private isMuted = false;
  private currentInfluencerId: string | null = null;
  private currentUserId: string | null = null;
  private currentRole: string | null = null;
  private currentToken: string = '';
  private pendingSocketEmits: Array<{ event: string; payload: any }> = [];

  constructor() {
    this.initBroadcastChannel();
    this.initStorageListener();
  }

  // 1. Cross-Tab Communication via BroadcastChannel
  private initBroadcastChannel() {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;

    try {
      this.broadcastChannel = new BroadcastChannel('bookmystar_call_signals');
      this.broadcastChannel.onmessage = (event) => {
        const data = event.data;
        if (!data || !data.type) return;

        if (data.type === 'INCOMING_CALL') {
          this.notifyIncomingCall(data.payload);
        } else if (data.type === 'CALL_RESPONSE') {
          this.notifyCallResponse(data.bookingRef, data.action, data.reason);
        } else if (data.type === 'BOOKING_CREATED') {
          this.notifyBookingCreated(data.booking);
        } else if (data.type === 'BOOKING_STATUS_UPDATE') {
          this.notifyBookingStatusUpdate(data.bookingId, data.status, data.reason);
        }
      };
    } catch (e) {
      console.warn('[CallSignal] BroadcastChannel not supported:', e);
    }
  }

  // 2. Storage Event Fallback (for older browsers or isolated contexts)
  private initStorageListener() {
    if (typeof window === 'undefined') return;

    window.addEventListener('storage', (event) => {
      if (event.key === 'bms_active_incoming_call' && event.newValue) {
        try {
          const payload = JSON.parse(event.newValue);
          if (payload && payload.booking) {
            this.notifyIncomingCall(payload);
          }
        } catch { }
      } else if (event.key === 'bms_active_incoming_call' && !event.newValue) {
        // Call was cleared / ended
        const lastRef = sessionStorage.getItem('bms_last_incoming_ref') || '';
        this.notifyCallResponse(lastRef, 'cancelled');
      } else if (event.key === 'bms_call_action' && event.newValue) {
        try {
          const actionData = JSON.parse(event.newValue);
          this.notifyCallResponse(actionData.bookingRef, actionData.action, actionData.reason);
        } catch { }
      }
    });
  }

  // 3. Connect to Backend Socket.IO on /calls
  public connectSocket(influencerId?: string, userId?: string, role?: string) {
    const token = typeof window !== 'undefined' ? localStorage.getItem('bms_access_token') || '' : '';

    // Do not attempt unauthenticated connection before login
    if (!token) {
      if (this.socket) {
        try {
          this.socket.removeAllListeners();
          this.socket.disconnect();
        } catch {}
        this.socket = null;
      }
      this.currentToken = '';
      this.currentUserId = null;
      this.currentInfluencerId = null;
      this.currentRole = null;
      return;
    }

    const nextInfluencerId = influencerId || null;
    const nextUserId = userId || null;
    const nextRole = role || (influencerId ? 'influencer' : 'user');

    // Reuse existing healthy socket only if auth token & identity are unchanged
    if (
      this.socket &&
      this.currentToken === token &&
      this.currentUserId === nextUserId &&
      this.currentRole === nextRole
    ) {
      if (nextInfluencerId && nextInfluencerId !== this.currentInfluencerId) {
        this.currentInfluencerId = nextInfluencerId;
        if (this.socket.connected) {
          this.socket.emit('call:subscribe-creator', { influencerId: nextInfluencerId });
        }
      }
      if (!this.socket.connected && !this.socket.active) {
        this.socket.connect();
      }
      return;
    }

    // Tear down stale/unauthenticated/previous-user socket before reconnecting
    if (this.socket) {
      try {
        this.socket.removeAllListeners();
        this.socket.disconnect();
      } catch {}
      this.socket = null;
    }

    this.currentToken = token;
    this.currentInfluencerId = nextInfluencerId;
    this.currentUserId = nextUserId;
    this.currentRole = nextRole;

    try {
      const socketUrl = (import.meta as any).env?.VITE_BACKEND_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000');
      this.socket = io(`${socketUrl}/calls`, {
        transports: ['websocket', 'polling'],
        auth: {
          token,
          influencerId: nextInfluencerId || undefined,
          userId: nextUserId || undefined,
          role: nextRole,
        },
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
      });

      this.socket.on('connect', () => {
        console.log('[CallSignal] Connected to call socket signaling server');
        if (this.currentInfluencerId) {
          this.socket?.emit('call:subscribe-creator', { influencerId: this.currentInfluencerId });
        }
        while (this.pendingSocketEmits.length > 0) {
          const item = this.pendingSocketEmits.shift();
          if (item) {
            this.socket?.emit(item.event, item.payload);
          }
        }
      });

      this.socket.on('call:incoming', (data: { booking: Booking; initiatedAt?: number }) => {
        if (!data || !data.booking) return;
        this.notifyIncomingCall({
          booking: data.booking,
          initiatedAt: data.initiatedAt || Date.now(),
        });
      });

      this.socket.on('call:accepted', (data: { bookingRef: string }) => {
        this.notifyCallResponse(data.bookingRef, 'accepted');
      });

      this.socket.on('call:declined', (data: { bookingRef: string; reason?: string }) => {
        this.notifyCallResponse(data.bookingRef, 'declined', data.reason);
      });

      this.socket.on('call:cancelled', (data: { bookingRef: string }) => {
        this.notifyCallResponse(data.bookingRef, 'cancelled');
      });

      this.socket.on('booking:created', (data: { booking: Booking }) => {
        if (!data || !data.booking) return;
        this.notifyBookingCreated(data.booking);
      });
    } catch (err) {
      console.warn('[CallSignal] Socket.IO connection error (using local channels):', err);
    }
  }

  // Initiate an outgoing call from Fan to Influencer
  public initiateCall(booking: Booking) {
    const payload: IncomingCallPayload = {
      booking,
      initiatedAt: Date.now(),
    };

    // 1. BroadcastChannel
    try {
      this.broadcastChannel?.postMessage({ type: 'INCOMING_CALL', payload });
    } catch { }

    // 2. LocalStorage for multi-window sync
    try {
      localStorage.setItem('bms_active_incoming_call', JSON.stringify(payload));
      localStorage.setItem('bms_call_action', JSON.stringify({ bookingRef: booking.bookingRef, action: 'ringing' }));
    } catch { }

    // 3. Socket.IO to backend (queue if still connecting)
    this.emitOrQueue('call:initiate', { booking, initiatedAt: payload.initiatedAt });
  }

  private emitOrQueue(event: string, payload: any) {
    if (this.socket?.connected) {
      this.socket.emit(event, payload);
      return;
    }
    this.pendingSocketEmits.push({ event, payload });
    if (!this.socket) {
      this.connectSocket(
        this.currentInfluencerId || undefined,
        this.currentUserId || undefined,
        this.currentRole || undefined
      );
    }
  }

  // Influencer accepts the incoming call
  public acceptCall(booking: Booking) {
    this.stopRingtone();

    // 1. BroadcastChannel
    try {
      this.broadcastChannel?.postMessage({
        type: 'CALL_RESPONSE',
        bookingRef: booking.bookingRef,
        action: 'accepted',
      });
    } catch { }

    // 2. LocalStorage cleanup
    try {
      localStorage.removeItem('bms_active_incoming_call');
      localStorage.setItem('bms_call_action', JSON.stringify({ bookingRef: booking.bookingRef, action: 'accepted' }));
    } catch { }

    // 3. Socket.IO
    this.emitOrQueue('call:accept', { bookingRef: booking.bookingRef, booking });
  }

  // Influencer declines the call
  public declineCall(booking: Booking, reason?: string) {
    this.stopRingtone();

    // 1. BroadcastChannel
    try {
      this.broadcastChannel?.postMessage({
        type: 'CALL_RESPONSE',
        bookingRef: booking.bookingRef,
        action: 'declined',
        reason,
      });
    } catch { }

    // 2. LocalStorage cleanup
    try {
      localStorage.removeItem('bms_active_incoming_call');
      localStorage.setItem('bms_call_action', JSON.stringify({
        bookingRef: booking.bookingRef,
        action: 'declined',
        reason: reason || 'Declined by creator'
      }));
    } catch { }

    // 3. Socket.IO
    this.emitOrQueue('call:decline', { bookingRef: booking.bookingRef, booking, reason });
  }

  // Fan cancels call before influencer answers
  public cancelCall(bookingRef: string, booking?: Booking) {
    this.stopRingtone();

    // 1. BroadcastChannel
    try {
      this.broadcastChannel?.postMessage({
        type: 'CALL_RESPONSE',
        bookingRef,
        action: 'cancelled',
      });
    } catch { }

    // 2. LocalStorage cleanup
    try {
      localStorage.removeItem('bms_active_incoming_call');
      localStorage.setItem('bms_call_action', JSON.stringify({ bookingRef, action: 'cancelled' }));
    } catch { }

    // 3. Socket.IO
    this.emitOrQueue('call:cancel', { bookingRef, booking });
  }

  // Check if there is an active incoming call in localStorage on load
  public getStoredIncomingCall(): IncomingCallPayload | null {
    try {
      const stored = localStorage.getItem('bms_active_incoming_call');
      if (!stored) return null;
      const parsed = JSON.parse(stored);
      // Expire if older than 90 seconds
      if (Date.now() - parsed.initiatedAt > 90000) {
        localStorage.removeItem('bms_active_incoming_call');
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  // Event Subscriptions
  public onIncomingCall(handler: IncomingCallHandler): () => void {
    this.incomingCallHandlers.add(handler);
    return () => {
      this.incomingCallHandlers.delete(handler);
    };
  }

  public onCallResponse(handler: CallResponseHandler): () => void {
    this.callResponseHandlers.add(handler);
    return () => {
      this.callResponseHandlers.delete(handler);
    };
  }

  public onBookingCreated(handler: BookingCreatedHandler): () => void {
    this.bookingCreatedHandlers.add(handler);
    return () => {
      this.bookingCreatedHandlers.delete(handler);
    };
  }

  public broadcastBookingCreated(booking: Booking) {
    try {
      this.broadcastChannel?.postMessage({
        type: 'BOOKING_CREATED',
        booking,
      });
    } catch { }

    if (this.socket?.connected) {
      this.socket.emit('booking:created', { booking });
    }
  }

  public onBookingStatusUpdate(handler: BookingStatusUpdateHandler): () => void {
    this.bookingStatusUpdateHandlers.add(handler);
    return () => {
      this.bookingStatusUpdateHandlers.delete(handler);
    };
  }

  public broadcastBookingStatusUpdate(bookingId: string, status: string, reason?: string) {
    try {
      this.broadcastChannel?.postMessage({
        type: 'BOOKING_STATUS_UPDATE',
        bookingId,
        status,
        reason,
      });
    } catch { }

    if (this.socket?.connected) {
      this.socket.emit('booking:status_update', { bookingId, status, reason });
    }
  }

  private notifyBookingStatusUpdate(bookingId: string, status: string, reason?: string) {
    this.bookingStatusUpdateHandlers.forEach(h => {
      try { h(bookingId, status, reason); } catch (e) { console.error(e); }
    });
  }

  private notifyBookingCreated(booking: Booking) {
    this.bookingCreatedHandlers.forEach(h => {
      try { h(booking); } catch (e) { console.error(e); }
    });
  }

  private notifyIncomingCall(payload: IncomingCallPayload) {
    this.incomingCallHandlers.forEach(h => {
      try { h(payload); } catch (e) { console.error(e); }
    });
  }

  private notifyCallResponse(bookingRef: string, action: 'accepted' | 'declined' | 'cancelled', reason?: string) {
    this.stopRingtone();
    this.callResponseHandlers.forEach(h => {
      try { h(bookingRef, action, reason); } catch (e) { console.error(e); }
    });
  }

  // Web Audio API Ringtone generator
  public playRingtone() {
    if (this.isRinging || this.isMuted || typeof window === 'undefined') return;
    this.isRinging = true;

    const playChimeTone = () => {
      if (this.isMuted) return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!this.audioContext) {
          this.audioContext = new AudioCtx();
        }
        if (this.audioContext.state === 'suspended') {
          this.audioContext.resume();
        }

        const now = this.audioContext.currentTime;
        const osc1 = this.audioContext.createOscillator();
        const osc2 = this.audioContext.createOscillator();
        const gain = this.audioContext.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(587.33, now); // D5
        osc1.frequency.exponentialRampToValueAtTime(880.00, now + 0.25); // A5

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(440.00, now); // A4
        osc2.frequency.exponentialRampToValueAtTime(659.25, now + 0.25); // E5

        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.audioContext.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.75);
        osc2.stop(now + 0.75);

        // Second tone pulse after 300ms
        const now2 = now + 0.35;
        const osc3 = this.audioContext.createOscillator();
        const gain2 = this.audioContext.createGain();
        osc3.type = 'sine';
        osc3.frequency.setValueAtTime(783.99, now2); // G5
        gain2.gain.setValueAtTime(0.1, now2);
        gain2.gain.exponentialRampToValueAtTime(0.001, now2 + 0.5);
        osc3.connect(gain2);
        gain2.connect(this.audioContext.destination);
        osc3.start(now2);
        osc3.stop(now2 + 0.55);
      } catch (e) {
        // AudioContext may be blocked before first user gesture
      }
    };

    // Play first tone immediately
    playChimeTone();
    // Repeat every 2.4s
    this.ringInterval = setInterval(playChimeTone, 2400);
  }

  public stopRingtone() {
    this.isRinging = false;
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }
  }

  public toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stopRingtone();
    } else if (this.isRinging) {
      this.playRingtone();
    }
    return this.isMuted;
  }
}

export const callSignal = new CallSignalManager();

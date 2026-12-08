// BookMyStar WebRTC Calling Engine
// Implements 1-to-1 Real-Time Audio & Video with Socket.IO signaling, STUN/TURN, and media stream management

import { io, Socket } from 'socket.io-client';
import { Booking } from '../types';

export type WebRTCConnectionStatus = 
  | 'idle'
  | 'requesting-permissions'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed'
  | 'disconnected';

export interface WebRTCEvents {
  onLocalStream?: (stream: MediaStream) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStatus?: (status: WebRTCConnectionStatus) => void;
  onPeerMediaToggle?: (type: 'audio' | 'video', enabled: boolean) => void;
  onMediaStateChange?: (state: { isMicMuted: boolean; isCameraOff: boolean }) => void;
  onCallStarted?: (data: { startedAt: string; durationSeconds: number }) => void;
  onCallTimeout?: (message: string) => void;
  onPeerEnded?: (reason?: string) => void;
  onError?: (error: string) => void;
  onChatMessage?: (message: { sender: string; text: string; time: string }) => void;
  onDataChannelState?: (state: RTCDataChannelState) => void;
}

export class WebRTCService {
  private pc: RTCPeerConnection | null = null;
  private socket: Socket | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private pendingDataMessages: string[] = [];
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private displayStream: MediaStream | null = null;
  private status: WebRTCConnectionStatus = 'idle';
  private events: WebRTCEvents = {};
  private booking: Booking | null = null;
  private isInfluencer = false;
  private isInitiator = false;
  private roomName = '';
  private callToken = '';
  private isMicMuted = false;
  private isCameraOff = false;
  private facingMode: 'user' | 'environment' = 'user';
  private iceCandidatesQueue: RTCIceCandidateInit[] = [];
  private outgoingIceQueue: RTCIceCandidateInit[] = [];
  private isMakingOffer = false;
  private isJoined = false;
  private iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ];

  constructor(events: WebRTCEvents = {}) {
    this.events = events;
  }

  public setEvents(events: WebRTCEvents) {
    this.events = { ...this.events, ...events };
  }

  private setStatus(newStatus: WebRTCConnectionStatus) {
    this.status = newStatus;
    this.events.onConnectionStatus?.(newStatus);
  }

  /**
   * Start 1-to-1 WebRTC Call Session
   */
  public async joinCall(booking: Booking, isInfluencer: boolean, customIceServers?: RTCIceServer[], callToken?: string) {
    if (this.isJoined) {
      this.leaveCall(false);
    }
    this.isJoined = true;
    this.booking = booking;
    this.isInfluencer = isInfluencer;
    this.callToken = callToken || '';
    this.isMicMuted = false;
    this.isCameraOff = false;
    this.facingMode = 'user';
    this.iceCandidatesQueue = [];
    this.outgoingIceQueue = [];
    const validCustomIce = Array.isArray(customIceServers)
      ? customIceServers.filter(s => s && s.urls && String(s.urls).trim() !== '')
      : [];
    if (validCustomIce.length > 0) {
      this.iceServers = [...validCustomIce, ...this.iceServers];
    }
    this.roomName = `room-${booking.bookingRef.toLowerCase()}`;
    // Fan is typically the initiator of the call session
    this.isInitiator = !isInfluencer;

    this.setStatus('requesting-permissions');

    // 1. Capture Local Media (Audio & Video)
    const isVideoCall = booking.callType === 'video';
    try {
      this.localStream = await this.acquireUserMedia(isVideoCall);
      this.events.onLocalStream?.(this.localStream);
    } catch (mediaErr: any) {
      console.warn('[WebRTC] Media permission/device unavailable:', mediaErr.message);
      // Attempt fallback to audio-only if video failed
      if (isVideoCall && navigator.mediaDevices?.getUserMedia) {
        try {
          this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          this.events.onLocalStream?.(this.localStream);
          this.isCameraOff = true;
        } catch {
          this.isCameraOff = true;
          this.isMicMuted = true;
        }
      } else {
        this.isCameraOff = true;
        this.isMicMuted = true;
      }

      const errorMessage =
        mediaErr.name === 'NotAllowedError' || mediaErr.name === 'PermissionDeniedError'
          ? 'Camera/Mic permission denied. Please allow access in browser settings.'
          : mediaErr.message;
      this.events.onError?.(errorMessage);
    }

    this.events.onMediaStateChange?.({
      isMicMuted: this.isMicMuted,
      isCameraOff: this.isCameraOff,
    });

    if (!this.isJoined) return;

    this.setStatus('connecting');

    // 2. Initialize RTCPeerConnection
    this.initPeerConnection();

    // 3. Connect to Signaling Server & Join Room
    this.initSignalingSocket();
  }

  private async acquireUserMedia(isVideo: boolean): Promise<MediaStream> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const insecureHint = typeof window !== 'undefined' && !window.isSecureContext
        ? 'Camera/Mic requires HTTPS or localhost. Open the HTTPS URL on mobile.'
        : 'Camera/Mic unavailable in this browser. Joined in listen/chat mode.';
      throw new Error(insecureHint);
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };

    if (!isVideo) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
      } catch {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
    }

    // Progressive mobile-friendly video constraint fallbacks
    const videoAttempts: MediaTrackConstraints[] = [
      {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30, max: 30 },
        facingMode: this.facingMode,
      },
      {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: this.facingMode,
      },
      {
        facingMode: this.facingMode,
      },
    ];

    let lastErr: any;
    for (const video of videoAttempts) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video });
      } catch (err: any) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          throw err;
        }
      }
    }

    // Final unconstrained fallback
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    } catch {
      throw lastErr;
    }
  }

  private initPeerConnection() {
    if (this.pc) {
      this.pc.close();
    }

    this.pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 10,
    });

    // Initialize P2P RTCDataChannel (initiator creates channel; responder receives via ondatachannel)
    if (this.isInitiator) {
      const channel = this.pc.createDataChannel('bms-call-data', { ordered: true });
      this.setupDataChannel(channel);
    }
    this.pc.ondatachannel = (event) => {
      if (event.channel) {
        this.setupDataChannel(event.channel);
      }
    };

    // Attach local stream tracks to PeerConnection (or recvonly transceivers if unavailable)
    const hasAudioTrack = Boolean(this.localStream?.getAudioTracks().length);
    const hasVideoTrack = Boolean(this.localStream?.getVideoTracks().length);

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        this.pc?.addTrack(track, this.localStream!);
      });
    }

    if (!hasAudioTrack) {
      this.pc.addTransceiver('audio', { direction: 'recvonly' });
    }
    if (this.booking?.callType === 'video' && !hasVideoTrack) {
      this.pc.addTransceiver('video', { direction: 'recvonly' });
    }

    // Handle incoming remote media tracks
    this.pc.ontrack = (event) => {
      console.log('[WebRTC] Remote track received:', event.track.kind);
      if (!this.remoteStream) {
        this.remoteStream = new MediaStream();
      }
      if (event.streams && event.streams[0]) {
        event.streams[0].getTracks().forEach(t => {
          if (!this.remoteStream?.getTracks().some(existing => existing.id === t.id)) {
            this.remoteStream?.addTrack(t);
          }
        });
      } else if (event.track) {
        if (!this.remoteStream.getTracks().some(existing => existing.id === event.track.id)) {
          this.remoteStream.addTrack(event.track);
        }
      }
      event.track.onunmute = () => {
        if (this.remoteStream) {
          this.events.onRemoteStream?.(new MediaStream(this.remoteStream.getTracks()));
        }
      };
      this.events.onRemoteStream?.(new MediaStream(this.remoteStream.getTracks()));
    };

    // Handle ICE Candidates generated by local browser
    this.pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      if (this.socket?.connected) {
        this.socket.emit('call:ice-candidate', {
          candidate: event.candidate,
          roomName: this.roomName,
        });
      } else {
        this.outgoingIceQueue.push(event.candidate.toJSON ? event.candidate.toJSON() : event.candidate);
      }
    };

    // Connection state listeners
    this.pc.onconnectionstatechange = () => {
      if (!this.pc) return;
      console.log('[WebRTC] PeerConnection State:', this.pc.connectionState);
      switch (this.pc.connectionState) {
        case 'connected':
          this.setStatus('connected');
          break;
        case 'connecting':
          this.setStatus('connecting');
          break;
        case 'disconnected':
          this.setStatus('reconnecting');
          break;
        case 'failed':
          this.setStatus('failed');
          this.attemptIceRestart();
          break;
        case 'closed':
          this.setStatus('disconnected');
          break;
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      if (!this.pc) return;
      console.log('[WebRTC] ICE Connection State:', this.pc.iceConnectionState);
      if (this.pc.iceConnectionState === 'connected' || this.pc.iceConnectionState === 'completed') {
        this.setStatus('connected');
      } else if (this.pc.iceConnectionState === 'disconnected') {
        this.setStatus('reconnecting');
      } else if (this.pc.iceConnectionState === 'failed') {
        this.attemptIceRestart();
      }
    };
  }

  private async drainQueuedCandidates() {
    if (!this.pc || !this.pc.remoteDescription) return;
    while (this.iceCandidatesQueue.length > 0) {
      const cand = this.iceCandidatesQueue.shift();
      if (cand) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(cand));
          console.log('[WebRTC] Drained queued ICE candidate');
        } catch (e: any) {
          console.warn('[WebRTC] Error draining queued candidate:', e);
        }
      }
    }
  }

  private initSignalingSocket() {
    if (this.socket) {
      try {
        this.socket.removeAllListeners();
        this.socket.disconnect();
      } catch {}
      this.socket = null;
    }
    const socketUrl = (import.meta as any).env?.VITE_BACKEND_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000');
    const token = localStorage.getItem('bms_access_token') || '';

    this.socket = io(`${socketUrl}/calls`, {
      transports: ['websocket', 'polling'],
      auth: {
        token,
        callToken: this.callToken || undefined,
        userId: this.booking?.userId,
        influencerId: this.booking?.influencerId,
        role: this.isInfluencer ? 'creator' : 'fan',
        roomName: this.roomName,
        bookingRef: this.booking?.bookingRef,
        durationMinutes: this.booking?.durationMinutes || 15,
      },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      console.log('[WebRTC Signaling] Socket connected to room:', this.roomName);
      this.socket?.emit('call:join', { roomName: this.roomName, bookingRef: this.booking?.bookingRef });
      while (this.outgoingIceQueue.length > 0) {
        const candidate = this.outgoingIceQueue.shift();
        if (candidate) {
          this.socket?.emit('call:ice-candidate', {
            candidate,
            roomName: this.roomName,
          });
        }
      }
    });

    this.socket.on('connect_error', (err) => {
      console.error('[WebRTC Signaling] Socket connection error:', err.message);
      this.events.onError?.(`Call signaling connection failed: ${err.message}`);
    });

    // Both peers present: start WebRTC negotiation
    this.socket.on('call:ready', async () => {
      console.log('[WebRTC Signaling] Both peers ready in room:', this.roomName);
      if (this.isInitiator) {
        await this.createAndSendOffer();
      }
    });

    this.socket.on('call:peer-joined', () => {
      console.log('[WebRTC Signaling] Peer joined room:', this.roomName);
    });

    // Remote SDP Offer received
    this.socket.on('call:offer', async (data: { sdp: RTCSessionDescriptionInit }) => {
      console.log('[WebRTC Signaling] Received call:offer');
      try {
        if (!this.pc) return;
        if (this.pc.signalingState !== 'stable') {
          this.isMakingOffer = false;
          await this.pc.setLocalDescription({ type: 'rollback' });
        }
        await this.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await this.drainQueuedCandidates();
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);

        this.socket?.emit('call:answer', {
          sdp: this.pc.localDescription,
          roomName: this.roomName,
        });
      } catch (err: any) {
        console.error('[WebRTC] Error handling offer:', err);
      }
    });

    // Remote SDP Answer received
    this.socket.on('call:answer', async (data: { sdp: RTCSessionDescriptionInit }) => {
      console.log('[WebRTC Signaling] Received call:answer');
      try {
        if (!this.pc || this.pc.signalingState !== 'have-local-offer') return;
        await this.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await this.drainQueuedCandidates();
      } catch (err: any) {
        console.error('[WebRTC] Error handling answer:', err);
      }
    });

    // Remote ICE candidate received
    this.socket.on('call:ice-candidate', async (data: { candidate: RTCIceCandidateInit }) => {
      if (!data?.candidate) return;
      try {
        if (this.pc && this.pc.remoteDescription && this.pc.remoteDescription.type) {
          await this.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else {
          console.log('[WebRTC] Queued ICE candidate (remoteDescription not set yet)');
          this.iceCandidatesQueue.push(data.candidate);
        }
      } catch (err: any) {
        console.warn('[WebRTC] Error adding ICE candidate:', err);
      }
    });

    // Peer toggled media (camera or mic)
    this.socket.on('call:peer-media-toggle', (data: { type: 'audio' | 'video'; enabled: boolean }) => {
      this.events.onPeerMediaToggle?.(data.type, data.enabled);
    });

    // Backend call timer synchronization
    this.socket.on('call:started', (data: { startedAt: string; durationSeconds: number }) => {
      this.events.onCallStarted?.(data);
    });

    // Backend duration timeout
    this.socket.on('call:timeout', (data: { message: string }) => {
      this.events.onCallTimeout?.(data.message || 'Call duration expired.');
    });

    // Remote participant ended call
    this.socket.on('call:ended', (data: { reason?: string }) => {
      this.events.onPeerEnded?.(data?.reason);
    });

    // Chat message received via room
    this.socket.on('call:chat-message', (data: { sender: string; text: string; time: string }) => {
      this.events.onChatMessage?.(data);
    });
  }

  private async createAndSendOffer() {
    if (!this.pc || this.isMakingOffer || this.pc.signalingState !== 'stable') return;
    this.isMakingOffer = true;
    try {
      console.log('[WebRTC] Creating SDP offer...');
      const offer = await this.pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: this.booking?.callType === 'video',
      });
      await this.pc.setLocalDescription(offer);

      this.socket?.emit('call:offer', {
        sdp: this.pc.localDescription,
        roomName: this.roomName,
      });
    } catch (err: any) {
      console.error('[WebRTC] Error creating offer:', err);
    } finally {
      this.isMakingOffer = false;
    }
  }

  private async attemptIceRestart() {
    if (!this.pc || this.isMakingOffer || !this.socket?.connected) return;
    this.isMakingOffer = true;
    try {
      console.log('[WebRTC] Attempting ICE restart...');
      const offer = await this.pc.createOffer({ iceRestart: true });
      await this.pc.setLocalDescription(offer);
      this.socket?.emit('call:offer', {
        sdp: this.pc.localDescription,
        roomName: this.roomName,
      });
    } catch (err) {
      console.error('[WebRTC] ICE restart failed:', err);
    } finally {
      this.isMakingOffer = false;
    }
  }

  /**
   * Toggle local microphone (mute/unmute)
   */
  public toggleMicrophone(): boolean {
    if (!this.localStream) return false;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      this.isMicMuted = !audioTrack.enabled;
      this.socket?.emit('call:media-toggle', {
        type: 'audio',
        enabled: audioTrack.enabled,
        roomName: this.roomName,
      });
      return this.isMicMuted;
    }
    return false;
  }

  /**
   * Toggle local camera (on/off)
   */
  public toggleCamera(): boolean {
    if (!this.localStream) return false;
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      this.isCameraOff = !videoTrack.enabled;
      this.socket?.emit('call:media-toggle', {
        type: 'video',
        enabled: videoTrack.enabled,
        roomName: this.roomName,
      });
      return this.isCameraOff;
    }
    return false;
  }

  /**
   * Switch between front and rear cameras (Mobile Devices)
   */
  public async switchCamera(): Promise<boolean> {
    if (!this.localStream || this.booking?.callType !== 'video' || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    const prevFacing = this.facingMode;
    const nextFacing: 'user' | 'environment' = prevFacing === 'user' ? 'environment' : 'user';
    const oldVideoTrack = this.localStream.getVideoTracks()[0];

    const acquireNextTrack = async (): Promise<MediaStream> => {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        return await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing },
          audio: false,
        });
      }
    };

    try {
      let newStream: MediaStream;
      try {
        newStream = await acquireNextTrack();
      } catch (err: any) {
        // Mobile hardware often locks the camera exclusively; stop old track first and retry
        if (oldVideoTrack && (err?.name === 'NotReadableError' || err?.name === 'AbortError')) {
          oldVideoTrack.stop();
          newStream = await acquireNextTrack();
        } else {
          throw err;
        }
      }

      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        throw new Error('No video track returned for selected camera');
      }
      newVideoTrack.enabled = !this.isCameraOff;
      this.facingMode = nextFacing;

      if (this.pc) {
        const videoSender = this.pc.getSenders().find(s => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newVideoTrack);
        } else {
          this.pc.addTrack(newVideoTrack, this.localStream);
        }
      }

      if (oldVideoTrack) {
        oldVideoTrack.stop();
        this.localStream.removeTrack(oldVideoTrack);
      }
      this.localStream.addTrack(newVideoTrack);
      this.events.onLocalStream?.(new MediaStream(this.localStream.getTracks()));
      return true;
    } catch (err: any) {
      this.facingMode = prevFacing;
      console.warn('[WebRTC] Camera flip failed:', err);
      return false;
    }
  }

  public getFacingMode(): 'user' | 'environment' {
    return this.facingMode;
  }

  public static isScreenShareSupported(): boolean {
    return Boolean(
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getDisplayMedia === 'function'
    );
  }

  /**
   * Share screen (Desktop & Supported Browsers)
   */
  public async toggleScreenShare(): Promise<boolean> {
    if (this.displayStream) {
      // Revert from screen share to camera
      this.displayStream.getTracks().forEach(t => t.stop());
      this.displayStream = null;

      if (this.localStream && this.pc) {
        const cameraTrack = this.localStream.getVideoTracks()[0];
        const videoSender = this.pc.getSenders().find(s => s.track?.kind === 'video');
        if (videoSender && cameraTrack) {
          await videoSender.replaceTrack(cameraTrack);
        }
      }
      return false;
    }

    try {
      if (!navigator.mediaDevices.getDisplayMedia) {
        throw new Error('Screen sharing is not supported on this browser.');
      }
      this.displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = this.displayStream.getVideoTracks()[0];

      if (this.pc && screenTrack) {
        const videoSender = this.pc.getSenders().find(s => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        }
      }

      screenTrack.onended = () => {
        this.toggleScreenShare();
      };

      return true;
    } catch (err: any) {
      console.warn('[WebRTC] Screen share cancelled or failed:', err);
      return false;
    }
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  public getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }

  public getConnectionStatus(): WebRTCConnectionStatus {
    return this.status;
  }

  public getDataChannelState(): RTCDataChannelState | 'closed' {
    return this.dataChannel?.readyState || 'closed';
  }

  private setupDataChannel(channel: RTCDataChannel) {
    if (this.dataChannel && this.dataChannel !== channel) {
      try { this.dataChannel.close(); } catch {}
    }
    this.dataChannel = channel;

    channel.onopen = () => {
      console.log('[WebRTC DataChannel] Open:', channel.label);
      this.events.onDataChannelState?.('open');
      while (this.pendingDataMessages.length > 0 && channel.readyState === 'open') {
        const raw = this.pendingDataMessages.shift();
        if (raw) {
          try { channel.send(raw); } catch {}
        }
      }
    };

    channel.onclose = () => {
      console.log('[WebRTC DataChannel] Closed');
      this.events.onDataChannelState?.('closed');
    };

    channel.onerror = (err) => {
      console.warn('[WebRTC DataChannel] Error:', err);
    };

    channel.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data));
        if (parsed?.kind === 'chat' && parsed.payload) {
          this.events.onChatMessage?.(parsed.payload);
        } else if (parsed?.kind === 'media-toggle' && parsed.payload) {
          this.events.onPeerMediaToggle?.(parsed.payload.type, parsed.payload.enabled);
        }
      } catch {
        // Ignore malformed non-JSON payloads
      }
    };
  }

  private sendViaDataChannel(kind: 'chat' | 'media-toggle', payload: any): boolean {
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify({ kind, payload }));
        return true;
      } catch (err) {
        console.warn('[WebRTC DataChannel] Send failed, falling back to Socket.IO:', err);
      }
    }
    return false;
  }

  /**
   * Send text message in call chat (prefers P2P RTCDataChannel, falls back to Socket.IO)
   */
  public sendChatMessage(senderOrText: string, maybeText?: string) {
    const sender = maybeText ? senderOrText : (this.isInfluencer ? (this.booking?.influencerName || 'Creator') : (this.booking?.userName || 'Fan'));
    const text = maybeText ? maybeText : senderOrText;

    const message = {
      sender,
      text: text.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const sentP2P = this.sendViaDataChannel('chat', message);
    if (!sentP2P && this.socket?.connected) {
      this.socket.emit('call:chat-message', { ...message, roomName: this.roomName });
    }
    return message;
  }

  /**
   * End call and release hardware & sockets
   */
  public leaveCall(notifyEnd = true) {
    this.isJoined = false;
    this.isMakingOffer = false;
    this.iceCandidatesQueue = [];
    this.outgoingIceQueue = [];
    this.pendingDataMessages = [];
    this.setStatus('disconnected');

    if (this.dataChannel) {
      try { this.dataChannel.close(); } catch {}
      this.dataChannel = null;
    }

    // 1. Stop all tracks from media stream to release camera/mic lights
    if (this.localStream) {
      this.localStream.getTracks().forEach(t => {
        try { t.stop(); } catch {}
      });
      this.localStream = null;
    }

    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach(t => {
        try { t.stop(); } catch {}
      });
      this.remoteStream = null;
    }

    if (this.displayStream) {
      this.displayStream.getTracks().forEach(t => {
        try { t.stop(); } catch {}
      });
      this.displayStream = null;
    }

    // 2. Close WebRTC PeerConnection
    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }

    // 3. Notify signaling server and disconnect
    if (this.socket) {
      try {
        if (notifyEnd && this.roomName) {
          this.socket.emit('call:end', { roomName: this.roomName });
        }
        this.socket.removeAllListeners();
        this.socket.disconnect();
      } catch {}
      this.socket = null;
    }
  }
}

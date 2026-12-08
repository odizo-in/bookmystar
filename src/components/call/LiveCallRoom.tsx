import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { callSignal } from '../../services/callSignal';
import { WebRTCService, WebRTCConnectionStatus } from '../../services/webrtc';
import { callApi, reviewApi, grievanceApi } from '../../services/api';
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  PhoneOff, 
  Share2, 
  MessageSquare, 
  AlertTriangle, 
  ShieldCheck, 
  Maximize2, 
  Sparkles, 
  Star, 
  Send,
  Radio,
  CheckCircle2,
  XCircle,
  X,
  SwitchCamera
} from 'lucide-react';

export const LiveCallRoom: React.FC = () => {
  const { activeCall, endCall, addReview, submitGrievance, showToast, refreshBookings } = useApp();

  const [callStatus, setCallStatus] = useState<'ringing' | 'connected' | 'declined'>(
    activeCall?.isInfluencerPerspective ? 'connected' : 'ringing'
  );
  const callStatusRef = useRef(callStatus);
  callStatusRef.current = callStatus;
  const [declineReason, setDeclineReason] = useState<string>('');

  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  // Draggable PiP offset (relative to top-right anchor)
  const [pipOffset, setPipOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const pipDragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const pipRef = useRef<HTMLDivElement | null>(null);

  // WebRTC Stream & Peer state
  const [webrtcStatus, setWebrtcStatus] = useState<WebRTCConnectionStatus>('idle');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [remotePeerVideoOff, setRemotePeerVideoOff] = useState(false);
  const [remotePeerAudioMuted, setRemotePeerAudioMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  // Media element refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const webrtcRef = useRef<WebRTCService | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  // Remaining duration countdown & elapsed call duration
  const durationSec = (activeCall?.booking.durationMinutes || 10) * 60;
  const [secondsLeft, setSecondsLeft] = useState(durationSec);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // In-call chat messages
  const [chatMessages, setChatMessages] = useState<Array<{ sender: string; text: string; time: string }>>([
    { sender: 'System', text: 'Call session established with 256-bit E2E encryption.', time: '00:00' }
  ]);
  const [newMsg, setNewMsg] = useState('');

  // Review states
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Report issue state
  const [issueCategory, setIssueCategory] = useState<'call' | 'behaviour'>('call');
  const [issueDesc, setIssueDesc] = useState('');

  const booking = activeCall?.booking;
  const isInfluencerPerspective = Boolean(activeCall?.isInfluencerPerspective);

  // Initialize WebRTC Calling Engine
  useEffect(() => {
    if (!booking) return;

    const webrtc = new WebRTCService({
      onLocalStream: (stream) => {
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => {});
        }
      },
      onRemoteStream: (stream) => {
        remoteStreamRef.current = stream;
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play().catch(() => {});
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream;
          remoteAudioRef.current.muted = false;
          remoteAudioRef.current.play()
            .then(() => setAudioBlocked(false))
            .catch(() => setAudioBlocked(true));
        }
        const videoTracks = stream.getVideoTracks();
        setHasRemoteVideo(videoTracks.length > 0);
        setCallStatus('connected');
      },
      onMediaStateChange: ({ isMicMuted: micMuted, isCameraOff: camOff }) => {
        setIsMicMuted(micMuted);
        setIsCameraOff(camOff);
      },
      onConnectionStatus: (status) => {
        setWebrtcStatus(status);
        if (status === 'connected') {
          setCallStatus('connected');
        }
      },
      onPeerMediaToggle: (type, enabled) => {
        if (type === 'video') {
          setRemotePeerVideoOff(!enabled);
        } else if (type === 'audio') {
          setRemotePeerAudioMuted(!enabled);
        }
      },
      onCallStarted: (data) => {
        setCallStatus('connected');
        if (data?.durationSeconds) {
          setSecondsLeft(data.durationSeconds);
        }
      },
      onCallTimeout: (msg) => {
        showToast(msg || 'Call duration limit reached. Session concluding.');
        webrtc.leaveCall(false);
        refreshBookings?.().catch(() => {});
        if (!isInfluencerPerspective) {
          setShowReviewModal(true);
        } else {
          endCall();
        }
      },
      onPeerEnded: () => {
        webrtc.leaveCall(false);
        refreshBookings?.().catch(() => {});
        showToast('Call ended by participant.');
        if (!isInfluencerPerspective) {
          setShowReviewModal(true);
        } else {
          endCall();
        }
      },
      onChatMessage: (incomingMsg) => {
        setChatMessages(prev => [...prev, incomingMsg]);
      },
      onError: (err) => {
        showToast(err);
      }
    });

    webrtcRef.current = webrtc;
    let cancelled = false;
    callApi.getToken(booking.bookingRef)
      .then((res: any) => {
        if (!cancelled) {
          webrtc.joinCall(booking, isInfluencerPerspective, res?.iceServers, res?.callToken);
        }
      })
      .catch(() => {
        if (!cancelled) {
          webrtc.joinCall(booking, isInfluencerPerspective);
        }
      });

    return () => {
      cancelled = true;
      webrtc.leaveCall(callStatusRef.current === 'connected');
      webrtcRef.current = null;
    };
  }, [booking?.bookingRef, isInfluencerPerspective]);

  // Keep video refs synced if stream arrives before or after render (including ringing -> connected transition)
  useEffect(() => {
    if (localVideoRef.current && webrtcRef.current) {
      const localStream = webrtcRef.current.getLocalStream();
      if (localStream) {
        if (localVideoRef.current.srcObject !== localStream) {
          localVideoRef.current.srcObject = localStream;
        }
        localVideoRef.current.play().catch(() => {});
      }
    }
  }, [webrtcStatus, isCameraOff, callStatus]);

  useEffect(() => {
    if (webrtcRef.current) {
      const remoteStream = webrtcRef.current.getRemoteStream();
      if (remoteStream) {
        if (remoteVideoRef.current) {
          if (remoteVideoRef.current.srcObject !== remoteStream) {
            remoteVideoRef.current.srcObject = remoteStream;
          }
          remoteVideoRef.current.play().catch(() => {});
        }
        if (remoteAudioRef.current) {
          if (remoteAudioRef.current.srcObject !== remoteStream) {
            remoteAudioRef.current.srcObject = remoteStream;
          }
          remoteAudioRef.current.play().catch(() => {});
        }
      }
    }
  }, [webrtcStatus, hasRemoteVideo, remotePeerVideoOff, callStatus]);

  // Listen for creator's response if caller is fan
  useEffect(() => {
    if (!booking || isInfluencerPerspective) return;

    const unsub = callSignal.onCallResponse((bookingRef, action, reason) => {
      if (bookingRef === booking.bookingRef) {
        if (action === 'accepted') {
          setCallStatus('connected');
          showToast('Creator joined the call session!');
        } else if (action === 'declined') {
          setCallStatus('declined');
          setDeclineReason(reason || 'Creator is currently busy.');
          webrtcRef.current?.leaveCall(false);
        }
      }
    });

    return () => {
      unsub();
    };
  }, [booking?.bookingRef, isInfluencerPerspective]);

  // Periodically re-emit call:initiate while ringing so creator receives it even after brief reconnects
  useEffect(() => {
    if (!booking || isInfluencerPerspective || callStatus !== 'ringing') return;
    const retryTimer = setInterval(() => {
      callSignal.initiateCall(booking);
    }, 4000);
    return () => clearInterval(retryTimer);
  }, [booking?.bookingRef, isInfluencerPerspective, callStatus]);

  // Start duration countdown only when call is actually connected
  useEffect(() => {
    if (callStatus !== 'connected') return;

    const timer = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          webrtcRef.current?.leaveCall(false);
          refreshBookings?.().catch(() => {});
          if (!isInfluencerPerspective) {
            setShowReviewModal(true);
          } else {
            showToast('Session duration completed.');
            endCall();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [callStatus]);

  if (!activeCall || !booking) return null;

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleToggleMic = () => {
    if (webrtcRef.current) {
      const muted = webrtcRef.current.toggleMicrophone();
      setIsMicMuted(muted);
    } else {
      setIsMicMuted(!isMicMuted);
    }
  };

  const handleToggleCamera = () => {
    if (webrtcRef.current) {
      const camOff = webrtcRef.current.toggleCamera();
      setIsCameraOff(camOff);
    } else {
      setIsCameraOff(!isCameraOff);
    }
  };

  const handleSwitchCamera = async () => {
    if (webrtcRef.current) {
      const ok = await webrtcRef.current.switchCamera();
      if (ok) {
        setFacingMode(webrtcRef.current.getFacingMode());
        showToast(
          webrtcRef.current.getFacingMode() === 'environment'
            ? 'Switched to rear camera'
            : 'Switched to front camera'
        );
      } else {
        showToast('Could not switch camera on this device');
      }
    }
  };

  // Draggable PiP pointer handlers (works seamlessly on mobile touch & desktop mouse)
  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pipDragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pipOffset.x,
      origY: pipOffset.y,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pipDragRef.current.dragging) return;
    const dx = e.clientX - pipDragRef.current.startX;
    const dy = e.clientY - pipDragRef.current.startY;

    const arenaRect = arenaRef.current?.getBoundingClientRect();
    const pipRect = pipRef.current?.getBoundingClientRect();
    let nextX = pipDragRef.current.origX + dx;
    let nextY = pipDragRef.current.origY + dy;

    if (arenaRect && pipRect) {
      const maxLeft = -(arenaRect.width - pipRect.width - 24);
      const maxDown = arenaRect.height - pipRect.height - 24;
      nextX = Math.max(maxLeft, Math.min(0, nextX));
      nextY = Math.max(0, Math.min(maxDown, nextY));
    }

    setPipOffset({ x: nextX, y: nextY });
  };

  const handlePipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pipDragRef.current.dragging) {
      pipDragRef.current.dragging = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const peerName = isInfluencerPerspective ? booking.userName : booking.influencerName;
  const peerAvatar = isInfluencerPerspective ? booking.userAvatar : booking.influencerAvatar;
  const screenShareSupported = WebRTCService.isScreenShareSupported();

  const getCallStateLabel = () => {
    if (callStatus === 'declined') return 'Disconnected';
    if (callStatus === 'ringing') {
      return webrtcStatus === 'requesting-permissions' ? 'Calling...' : 'Ringing...';
    }
    if (webrtcStatus === 'reconnecting') return 'Reconnecting...';
    if (webrtcStatus === 'failed' || webrtcStatus === 'disconnected') return 'Disconnected';
    if (webrtcStatus === 'connected') return 'Connected';
    return 'Connecting...';
  };

  const handleToggleScreenShare = async () => {
    if (webrtcRef.current) {
      const sharing = await webrtcRef.current.toggleScreenShare();
      setIsScreenSharing(sharing);
      showToast(sharing ? 'Screen sharing active.' : 'Screen sharing stopped.');
    } else {
      setIsScreenSharing(!isScreenSharing);
      showToast(!isScreenSharing ? 'Screen sharing active.' : 'Screen sharing stopped.');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsg.trim()) return;

    const msg = {
      sender: isInfluencerPerspective ? booking.influencerName : booking.userName,
      text: newMsg.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    webrtcRef.current?.sendChatMessage(newMsg.trim());
    setChatMessages(prev => [...prev, msg]);
    setNewMsg('');
  };

  const handleEndCallClicked = () => {
    const roomName = `room-${booking.bookingRef.toLowerCase()}`;
    const totalSecs = (booking.durationMinutes || 15) * 60;
    const elapsedSecs = Math.max(1, totalSecs - secondsLeft);
    callApi.endSession(roomName, elapsedSecs, 'NORMAL_COMPLETION')
      .then(() => refreshBookings?.())
      .catch(() => {});

    webrtcRef.current?.leaveCall(true);
    if (!isInfluencerPerspective) {
      setShowReviewModal(true);
    } else {
      showToast('Call ended by host.');
      endCall();
    }
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    const comment = reviewComment || 'Great 1-on-1 session!';
    reviewApi.create({
      bookingRef: booking.bookingRef,
      creatorId: booking.influencerId,
      rating,
      comment,
    }).catch(() => {});
    addReview({
      bookingRef: booking.bookingRef,
      influencerId: booking.influencerId,
      rating,
      comment,
      callType: booking.callType
    });
    setShowReviewModal(false);
    endCall();
  };

  const handleSubmitIssueReport = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = `Call issue reported during ${booking.bookingRef}`;
    const description = issueDesc || 'Technical malfunction experienced during call session.';
    grievanceApi.create({
      category: issueCategory,
      priority: 'HIGH',
      subject,
      description,
      bookingRef: booking.bookingRef,
    }).catch(() => {});
    submitGrievance({
      raisedBy: isInfluencerPerspective ? 'influencer' : 'user',
      submitterId: isInfluencerPerspective ? booking.influencerId : booking.userId,
      submitterName: isInfluencerPerspective ? booking.influencerName : booking.userName,
      submitterRole: isInfluencerPerspective ? 'influencer' : 'user',
      category: issueCategory,
      priority: 'high',
      subject,
      description,
      bookingRef: booking.bookingRef
    });
    setShowReportModal(false);
    showToast('Incident logged. Our 24/7 technical team has been notified.');
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-[#080b12] flex flex-col text-white select-none pt-safe pb-safe pl-safe pr-safe">
      
      {/* Top Header Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3.5 bg-slate-900/90 border-b border-slate-800 backdrop-blur-md shrink-0">
        
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[10px] sm:text-xs font-bold uppercase tracking-wider shrink-0">
            <Radio className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-pulse" />
            <span className="hidden xs:inline sm:inline">LIVE</span>
            <span className="hidden md:inline">SESSION</span>
          </div>

          <div className="min-w-0 text-xs text-slate-300 truncate">
            <span className="font-semibold text-white truncate">{peerName}</span>
            <span className="hidden sm:inline mx-1.5 text-slate-500">•</span>
            <span className="hidden sm:inline">{booking.callType === 'video' ? '1-on-1 Video' : '1-on-1 Voice'} ({booking.durationMinutes}m)</span>
            <span className="hidden lg:inline mx-1.5 text-slate-500">•</span>
            <span className="hidden lg:inline font-mono text-slate-400">Ref: {booking.bookingRef}</span>
          </div>
        </div>

        {/* Center Countdown Timer & Status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1 sm:px-4 sm:py-1.5 rounded-xl border font-mono font-bold text-[11px] sm:text-sm tracking-wide sm:tracking-widest shrink-0 ${
          callStatus === 'ringing' || webrtcStatus === 'reconnecting'
            ? 'bg-amber-950/60 border-amber-500/50 text-amber-300 animate-pulse'
            : callStatus === 'declined' || webrtcStatus === 'disconnected' || webrtcStatus === 'failed'
              ? 'bg-rose-950/60 border-rose-500/50 text-rose-300'
              : secondsLeft < 120 
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-400 animate-pulse' 
                : 'bg-slate-800/80 border-slate-700 text-emerald-400'
        }`}>
          <span>
            {callStatus === 'ringing' 
              ? getCallStateLabel().toUpperCase()
              : callStatus === 'declined'
                ? 'DECLINED'
                : formatTime(secondsLeft)}
          </span>
          <span className="hidden md:inline text-[11px] font-sans font-semibold opacity-80">
            • {getCallStateLabel()}
          </span>
        </div>

        {/* Security / Report Indicator */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>E2E Encrypted</span>
          </div>

          <button
            onClick={() => setShowReportModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-colors min-h-[36px]"
            aria-label="Report Issue"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Report Issue</span>
          </button>
        </div>

      </div>

      {/* Main Video / Voice Stream Arena */}
      <div className="flex-1 min-h-0 relative flex overflow-hidden">
        
        {/* Call Canvas View */}
        <div className="flex-1 min-w-0 min-h-0 relative flex items-center justify-center p-0 sm:p-4">
          
          {/* Main Feed: The other participant */}
          <div
            ref={arenaRef}
            className="relative w-full h-full sm:rounded-2xl overflow-hidden bg-slate-900 sm:border sm:border-slate-800 shadow-2xl flex items-center justify-center group"
          >
            
            {callStatus === 'declined' ? (
              <div className="flex flex-col items-center justify-center p-6 sm:p-8 mx-4 text-center max-w-md space-y-4 bg-slate-950/80 rounded-3xl border border-rose-500/30 shadow-2xl">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto border border-rose-500/30">
                  <PhoneOff className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-black text-white">Call Was Declined</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {declineReason || 'The creator is currently busy or unavailable. Your paid booking session remains valid.'}
                </p>
                <button
                  onClick={() => endCall()}
                  className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all border border-slate-700 cursor-pointer"
                >
                  Return to Bookings
                </button>
              </div>
            ) : callStatus === 'ringing' ? (
              <div className="flex flex-col items-center justify-center p-5 sm:p-8 text-center max-w-md space-y-5 sm:space-y-6">
                <div className="relative">
                  <span className="absolute -inset-4 rounded-full bg-brand-500/20 animate-ping opacity-75" />
                  <span className="absolute -inset-2 rounded-full bg-brand-500/40 animate-pulse opacity-90" />
                  <img
                    src={peerAvatar}
                    alt={peerName}
                    className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover ring-4 ring-brand-500 shadow-2xl"
                  />
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30 text-xs font-bold uppercase tracking-wider animate-pulse">
                    <Radio className="w-3.5 h-3.5" />
                    <span>{getCallStateLabel()}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-white">
                    Calling {peerName}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed px-2">
                    {booking.callType === 'voice'
                      ? 'Connecting encrypted HD voice call. Waiting for participant to accept...'
                      : 'Incoming call notification sent. Waiting for creator to accept...'}
                  </p>
                </div>

                <button
                  onClick={() => endCall()}
                  className="px-6 py-3 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-rose-600/30 cursor-pointer min-h-[44px]"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Cancel Call</span>
                </button>
              </div>
            ) : booking.callType === 'video' ? (
              <div className="relative w-full h-full flex items-center justify-center bg-black overflow-hidden">
                {/* Real Remote WebRTC Video (muted here; audio plays via remoteAudioRef so video autoplay is never blocked) */}
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`absolute inset-0 w-full h-full object-cover filter brightness-95 transition-opacity duration-300 ${(!hasRemoteVideo || remotePeerVideoOff) ? 'opacity-0' : 'opacity-100'}`}
                />

                {/* Remote Avatar Fallback when peer video is off or connecting */}
                {(!hasRemoteVideo || remotePeerVideoOff) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 space-y-4 text-center z-10">
                    <div className="relative">
                      <img
                        src={peerAvatar}
                        alt={peerName}
                        className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover ring-4 ring-brand-500 shadow-2xl"
                      />
                      <div className="absolute inset-0 rounded-full ring-8 ring-brand-500/20 animate-pulse" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm sm:text-base font-bold text-white">
                        {peerName}
                      </p>
                      <p className="text-xs text-slate-400">
                        {remotePeerVideoOff
                          ? 'Participant turned camera off'
                          : isInfluencerPerspective
                            ? 'Waiting for fan...'
                            : 'Waiting for creator...'}
                      </p>
                    </div>
                  </div>
                )}
                
                {/* Gradient Overlay for high-end aesthetic */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/40 pointer-events-none" />

                {/* Participant Name & Status Overlay */}
                <div className="absolute bottom-3 left-3 sm:bottom-6 sm:left-6 flex items-center gap-2.5 sm:gap-3 bg-black/60 backdrop-blur-md px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl border border-white/10 z-20 max-w-[65%] sm:max-w-none">
                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`w-1 h-2.5 sm:h-3 ${remotePeerAudioMuted ? 'bg-rose-400' : 'bg-emerald-400'} rounded-full animate-bounce`} style={{ animationDelay: '0ms' }} />
                    <span className={`w-1 h-4 sm:h-6 ${remotePeerAudioMuted ? 'bg-rose-400' : 'bg-emerald-400'} rounded-full animate-bounce`} style={{ animationDelay: '150ms' }} />
                    <span className={`w-1 h-3 sm:h-4 ${remotePeerAudioMuted ? 'bg-rose-400' : 'bg-emerald-400'} rounded-full animate-bounce`} style={{ animationDelay: '300ms' }} />
                  </div>
                  <div className="text-xs truncate">
                    <span className="font-bold text-white">{peerName}</span>
                    {remotePeerAudioMuted && <span className="text-[10px] text-rose-400 ml-1.5">(Muted)</span>}
                    <span className="hidden sm:inline text-[10px] text-emerald-400 ml-2 font-mono">{getCallStateLabel()}</span>
                  </div>
                </div>
              </div>
            ) : (
              /* Mobile-First Voice Call Mode Audio Screen */
              <div className="flex flex-col items-center justify-center text-center p-5 sm:p-8 w-full max-w-md space-y-5 sm:space-y-6">
                <div className="relative">
                  <img
                    src={peerAvatar}
                    alt={peerName}
                    className="w-28 h-28 sm:w-36 sm:h-36 rounded-full object-cover ring-4 ring-brand-500/50 shadow-2xl"
                  />
                  <div className={`absolute inset-0 rounded-full ring-8 ${webrtcStatus === 'connected' ? 'ring-emerald-500/25' : 'ring-brand-500/20'} animate-pulse`} />
                </div>

                <div className="space-y-1.5">
                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                    webrtcStatus === 'connected'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : webrtcStatus === 'reconnecting'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 animate-pulse'
                        : 'bg-brand-500/15 text-brand-300 border-brand-500/30'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${webrtcStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400 animate-ping'}`} />
                    <span>{getCallStateLabel()}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-white">{peerName}</h3>
                  <p className="text-xs font-mono text-slate-300">
                    Duration: <span className="text-white font-bold">{formatTime(elapsedSeconds)}</span>
                  </p>
                  {remotePeerAudioMuted && (
                    <p className="text-[11px] text-rose-400 font-semibold">Participant microphone is muted</p>
                  )}
                </div>

                {/* Audio visualizer spectrum bars */}
                <div className="flex items-center justify-center gap-1 sm:gap-1.5 h-10 sm:h-12">
                  {[40, 75, 95, 60, 85, 100, 70, 90, 45, 80, 65, 85].map((h, i) => (
                    <div
                      key={i}
                      className={`w-1.5 rounded-full transition-all duration-150 ${
                        webrtcStatus === 'connected'
                          ? 'bg-gradient-to-t from-brand-500 to-amber-300 animate-pulse'
                          : 'bg-slate-700'
                      }`}
                      style={{ height: `${webrtcStatus === 'connected' ? h : 25}%`, animationDelay: `${i * 100}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Hidden Audio element for remote audio stream playback */}
            <audio ref={remoteAudioRef} autoPlay playsInline />

            {/* Insecure HTTP LAN Warning Banner (Camera/Mic requires HTTPS on non-localhost devices) */}
            {typeof window !== 'undefined' && !window.isSecureContext && (
              <div className="absolute top-3 left-3 right-28 sm:right-52 z-30 p-3 rounded-xl bg-amber-500/95 text-slate-950 text-xs font-bold shadow-lg flex flex-wrap items-center justify-between gap-2">
                <span>Camera/Mic requires HTTPS on LAN IPs.</span>
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = `https://${window.location.host}${window.location.pathname}${window.location.search}`;
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-950 text-white text-[11px] font-extrabold cursor-pointer"
                >
                  Switch to HTTPS
                </button>
              </div>
            )}

            {/* Mobile Autoplay Audio Unlock Prompt (shown only if browser blocked autoplay) */}
            {audioBlocked && (
              <button
                type="button"
                onClick={() => {
                  if (remoteAudioRef.current) {
                    remoteAudioRef.current.muted = false;
                    remoteAudioRef.current.play()
                      .then(() => setAudioBlocked(false))
                      .catch(() => {});
                  }
                }}
                className="absolute top-3 left-3 sm:top-5 sm:left-5 z-30 px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold shadow-lg animate-pulse cursor-pointer"
              >
                Tap to Enable Audio
              </button>
            )}

            {/* Draggable Self Picture-in-Picture (PiP) Feed (Video Calls Only) */}
            {booking.callType === 'video' && (
              <div
                ref={pipRef}
                onPointerDown={handlePipPointerDown}
                onPointerMove={handlePipPointerMove}
                onPointerUp={handlePipPointerUp}
                onPointerCancel={handlePipPointerUp}
                style={{ transform: `translate3d(${pipOffset.x}px, ${pipOffset.y}px, 0)` }}
                className="absolute top-3 right-3 sm:top-5 sm:right-5 w-24 sm:w-44 aspect-[3/4] sm:aspect-video max-h-[30dvh] rounded-xl overflow-hidden bg-slate-950 border-2 border-slate-700/90 shadow-2xl z-20 touch-none cursor-grab active:cursor-grabbing"
                title="Drag to move preview"
              >
                <div className="relative w-full h-full">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover transition-opacity duration-200 ${facingMode === 'user' ? 'transform -scale-x-100' : ''} ${isCameraOff ? 'opacity-0' : 'opacity-100'}`}
                  />
                  {isCameraOff && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-800 text-slate-400 text-[10px] sm:text-xs p-1 text-center">
                      <VideoOff className="w-4 h-4 sm:w-5 sm:h-5 mb-1" />
                      <span>Camera Off</span>
                    </div>
                  )}
                  <div className="absolute bottom-1 left-1.5 text-[10px] bg-black/65 px-1.5 py-0.5 rounded text-white font-medium flex items-center gap-1 z-10">
                    <span>You</span>
                    {isMicMuted && <span className="text-rose-400">(Muted)</span>}
                  </div>
                </div>
              </div>
            )}

          </div>

        </div>

        {/* In-Call Chat Sidebar (Drawer overlay on mobile, sidebar on md+) */}
        {showChat && (
          <div className="fixed inset-0 z-40 md:static md:inset-auto md:z-auto w-full md:w-80 border-l border-slate-800 bg-slate-900/95 backdrop-blur-md flex flex-col h-full pt-safe pb-safe">
            <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-brand-400" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">In-Call Messages</h4>
              </div>
              <button
                onClick={() => setShowChat(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-3 overflow-y-auto space-y-2.5 text-xs">
              {chatMessages.map((msg, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-slate-800/70 border border-slate-700/50">
                  <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="font-semibold text-brand-300">{msg.sender}</span>
                    <span>{msg.time}</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{msg.text}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendChat} className="p-3 border-t border-slate-800 flex gap-2">
              <input
                type="text"
                value={newMsg}
                onChange={e => setNewMsg(e.target.value)}
                placeholder="Type a note or message..."
                className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-brand-500"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white transition-colors"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

      </div>

      {/* Bottom Call Action Controls Bar (One-Handed Mobile Accessible) */}
      <div className="py-2.5 px-3 sm:py-4 sm:px-6 bg-slate-950/95 border-t border-slate-800/80 flex items-center justify-center gap-2 sm:gap-4 z-30 shrink-0">
        
        {/* Toggle Mic */}
        <button
          onClick={handleToggleMic}
          className={`p-3 sm:p-3.5 min-w-[44px] min-h-[44px] rounded-full transition-all cursor-pointer flex items-center justify-center ${
            isMicMuted 
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30' 
              : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
          }`}
          title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
          aria-label={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
        >
          {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        {/* Toggle Camera (if video call) */}
        {booking.callType === 'video' && (
          <button
            onClick={handleToggleCamera}
            className={`p-3 sm:p-3.5 min-w-[44px] min-h-[44px] rounded-full transition-all cursor-pointer flex items-center justify-center ${
              isCameraOff 
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30' 
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
            }`}
            title={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
            aria-label={isCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
          >
            {isCameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </button>
        )}

        {/* Switch / Flip Camera (if video call) */}
        {booking.callType === 'video' && (
          <button
            onClick={handleSwitchCamera}
            className="p-3 sm:p-3.5 min-w-[44px] min-h-[44px] rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-all cursor-pointer flex items-center justify-center"
            title="Switch Front/Rear Camera"
            aria-label="Switch Front/Rear Camera"
          >
            <SwitchCamera className="w-5 h-5" />
          </button>
        )}

        {/* Screen Share (shown only on browsers supporting getDisplayMedia) */}
        {booking.callType === 'video' && screenShareSupported && (
          <button
            onClick={handleToggleScreenShare}
            className={`p-3 sm:p-3.5 min-w-[44px] min-h-[44px] rounded-full transition-all cursor-pointer flex items-center justify-center ${
              isScreenSharing 
                ? 'bg-brand-600 text-white border border-brand-400' 
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
            }`}
            title="Share Screen"
            aria-label="Share Screen"
          >
            <Share2 className="w-5 h-5" />
          </button>
        )}

        {/* In-Call Chat Button */}
        <button
          onClick={() => setShowChat(!showChat)}
          className={`p-3 sm:p-3.5 min-w-[44px] min-h-[44px] rounded-full transition-all cursor-pointer flex items-center justify-center ${
            showChat 
              ? 'bg-brand-600 text-white' 
              : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
          }`}
          title="Chat & Notes"
          aria-label="Chat & Notes"
        >
          <MessageSquare className="w-5 h-5" />
        </button>

        {/* End Call Button */}
        <button
          onClick={handleEndCallClicked}
          className="flex items-center justify-center gap-2 py-3 px-4 sm:px-6 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          aria-label="End Call"
        >
          <PhoneOff className="w-5 h-5" />
          <span className="hidden xs:inline sm:inline">End Call</span>
        </button>

      </div>

      {/* Post-Call Review Modal (For User) */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5 shadow-2xl">
            <div className="text-center space-y-2">
              <img src={booking.influencerAvatar} alt={booking.influencerName} className="w-16 h-16 rounded-full mx-auto object-cover ring-2 ring-brand-500 shadow-glow" />
              <h3 className="text-lg font-bold text-white">How was your session with {booking.influencerName}?</h3>
              <p className="text-xs text-slate-400">Your feedback helps creators and keeps BookMyStar quality high.</p>
            </div>

            {/* Star Rating Selector */}
            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRating(s)}
                  className="p-1 text-slate-500 hover:text-amber-400 transition-colors"
                >
                  <Star className={`w-8 h-8 ${s <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-4">
              <textarea
                value={reviewComment}
                onChange={e => setReviewComment(e.target.value)}
                placeholder="Share your experience (e.g. insightful gameplay tips, inspiring career guidance)..."
                rows={3}
                className="w-full p-3 text-xs rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-brand-500"
              />

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-brand-500 text-white font-bold text-xs shadow-glow"
                >
                  Submit Review & Exit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReviewModal(false);
                    endCall();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Skip
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Issue / Grievance Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="text-sm font-bold text-white">Report Call Interruption / Issue</h3>
              </div>
              <button onClick={() => setShowReportModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitIssueReport} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Issue Category</label>
                <select
                  value={issueCategory}
                  onChange={e => setIssueCategory(e.target.value as any)}
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none"
                >
                  <option value="call">Technical Call Failure (Audio / Video Dropped)</option>
                  <option value="behaviour">Inappropriate Participant Conduct / Boundary Violation</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Description</label>
                <textarea
                  value={issueDesc}
                  onChange={e => setIssueDesc(e.target.value)}
                  placeholder="Detail what occurred so the operations team can verify server diagnostics..."
                  rows={3}
                  className="w-full p-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none"
                  required
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md"
                >
                  Submit Incident Report
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};


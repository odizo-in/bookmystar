import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { BookingStatus, Booking } from '../../types';
import { callSignal } from '../../services/callSignal';
import { isBookingForInfluencer, computeEndTime } from '../../utils/bookingUtils';
import {
  Calendar,
  Clock,
  Video,
  PhoneCall,
  PhoneOff,
  Radio,
  CheckCircle2,
  XCircle,
  AlertCircle,
  User,
  Mail,
  Phone,
  FileText,
  Volume2,
  VolumeX,
  Sparkles,
  RotateCw
} from 'lucide-react';
import { InvoiceModal } from '../modals/InvoiceModal';

export const InfluencerBookings: React.FC = () => {
  const {
    currentInfluencer,
    bookings,
    refreshBookings,
    startCall,
    cancelBooking,
    acceptBooking,
    rejectBooking,
    showToast,
    settings,
    incomingCall,
    acceptIncomingCall,
    declineIncomingCall
  } = useApp();

  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'accepted' | 'upcoming' | 'completed' | 'cancelled'>('all');
  const [selectedInvoiceBooking, setSelectedInvoiceBooking] = useState<Booking | null>(null);
  const [ringingSeconds, setRingingSeconds] = useState(0);
  const [isRingtoneMuted, setIsRingtoneMuted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Sync bookings from backend on component mount
  useEffect(() => {
    if (currentInfluencer) {
      refreshBookings(currentInfluencer.id || currentInfluencer.handle);
    }
  }, [currentInfluencer?.id, currentInfluencer?.handle]);

  const handleManualSync = async () => {
    setIsRefreshing(true);
    try {
      await refreshBookings(currentInfluencer?.id || currentInfluencer?.handle);
      showToast('Live bookings synchronized with database.');
    } catch {
      showToast('Error syncing bookings.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const creatorBookings = bookings.filter(b => isBookingForInfluencer(b, currentInfluencer));

  const filteredBookings = creatorBookings.filter(b => {
    if (activeTab === 'all') return true;
    return b.bookingStatus === activeTab;
  });

  // Check if there is an active incoming call targeting this logged-in creator
  const isIncomingForMe = Boolean(
    incomingCall &&
    currentInfluencer &&
    isBookingForInfluencer(incomingCall.booking, currentInfluencer)
  );

  // Play sound and count duration while ringing
  useEffect(() => {
    if (!isIncomingForMe) {
      setRingingSeconds(0);
      callSignal.stopRingtone();
      return;
    }

    callSignal.playRingtone();

    const interval = setInterval(() => {
      setRingingSeconds(prev => prev + 1);
    }, 1000);

    return () => {
      clearInterval(interval);
      callSignal.stopRingtone();
    };
  }, [isIncomingForMe]);

  return (
    <div className="space-y-6 pb-6">

      {/* Real-time Incoming Call Banner (Prominent Alert on Fan Booking Page) */}
      {isIncomingForMe && incomingCall && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-600 to-slate-900 p-6 sm:p-7 text-white shadow-2xl shadow-emerald-500/25 ring-4 ring-emerald-400/40 animate-pulse transition-all">
          {/* Decorative ambient background glows */}
          <div className="absolute -top-16 -right-16 w-52 h-52 rounded-full bg-emerald-300/15 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-52 h-52 rounded-full bg-teal-300/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            
            {/* Caller Info & Pulsing Avatar */}
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="relative shrink-0">
                <span className="absolute -inset-1.5 rounded-2xl bg-emerald-400 animate-ping opacity-70" />
                <span className="absolute -inset-1 rounded-2xl bg-emerald-300 animate-pulse opacity-90" />
                <img
                  src={incomingCall.booking.userAvatar}
                  alt={incomingCall.booking.userName}
                  className="relative w-16 h-16 sm:w-18 sm:h-18 rounded-2xl object-cover ring-2 ring-white shadow-lg"
                />
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white shadow">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/20 text-emerald-200 border border-white/20 backdrop-blur-sm">
                    Incoming {incomingCall.booking.callType} Call
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 font-mono">
                    Ringing {ringingSeconds}s
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {incomingCall.booking.userName} is calling you now!
                </h2>

                <p className="text-xs text-emerald-100/90 flex flex-wrap items-center gap-2 font-medium">
                  <span>Ref: <strong className="font-mono text-white">{incomingCall.booking.bookingRef}</strong></span>
                  <span>•</span>
                  <span>{incomingCall.booking.durationMinutes} Minutes Session</span>
                  <span>•</span>
                  <span className="text-emerald-300 font-bold">+₹{incomingCall.booking.influencerEarnings} Net Payout</span>
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-3 self-end lg:self-center">
              
              {/* Ringtone Mute/Unmute */}
              <button
                onClick={() => {
                  const muted = callSignal.toggleMute();
                  setIsRingtoneMuted(muted);
                }}
                className="p-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white/90 border border-white/20 transition-all cursor-pointer"
                title={isRingtoneMuted ? 'Unmute Ringtone' : 'Mute Ringtone'}
              >
                {isRingtoneMuted ? <VolumeX className="w-5 h-5 text-rose-300" /> : <Volume2 className="w-5 h-5 text-emerald-300" />}
              </button>

              {/* Decline Call */}
              <button
                onClick={() => declineIncomingCall(incomingCall.booking, 'Creator declined call.')}
                className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-rose-600/90 text-white text-xs font-bold border border-white/20 transition-all cursor-pointer flex items-center gap-2 hover:border-rose-400"
              >
                <PhoneOff className="w-4 h-4 text-rose-300" />
                <span>Decline</span>
              </button>

              {/* Accept & Join Call */}
              <button
                onClick={() => acceptIncomingCall(incomingCall.booking)}
                className="px-6 py-3 rounded-2xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-black shadow-xl transition-all transform hover:scale-105 cursor-pointer flex items-center gap-2.5"
              >
                <PhoneCall className="w-4 h-4 text-emerald-600 animate-bounce" />
                <span>Accept & Join Call</span>
              </button>

            </div>

          </div>
        </div>
      )}

      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Call Booking Schedule</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleManualSync}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200/90 hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
            title="Refresh bookings from server"
          >
            <RotateCw className={`w-3.5 h-3.5 text-brand-500 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Syncing...' : 'Sync Database'}</span>
          </button>

          <div className="px-4 py-2 rounded-xl bg-white border border-slate-200/90 shadow-sm ring-1 ring-slate-900/5 text-xs">
            <span className="text-slate-500 font-medium">Total Bookings: </span>
            <span className="font-extrabold text-brand-600">{creatorBookings.length}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {(['all', 'pending', 'accepted', 'upcoming', 'completed', 'cancelled'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`capitalize px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeTab === tab
              ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-500/25'
              : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200/90 shadow-2xs'
              }`}
          >
            {tab} ({tab === 'all' ? creatorBookings.length : creatorBookings.filter(b => b.bookingStatus === tab).length})
          </button>
        ))}
      </div>

      {/* Booking List */}
      {filteredBookings.length === 0 ? (
        <div className="p-12 sm:p-16 text-center rounded-3xl bg-white border border-slate-200/90 space-y-4 shadow-md ring-1 ring-slate-900/5 hover:shadow-lg transition-all">
          <div className="w-14 h-14 rounded-2xl bg-brand-50 border border-brand-200/80 text-brand-600 flex items-center justify-center mx-auto shadow-2xs">
            <Calendar className="w-7 h-7 text-brand-600" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-900">No {activeTab} bookings found</h3>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map(b => {
            const isCardIncoming = isIncomingForMe && incomingCall?.booking.id === b.id;

            return (
              <div
                key={b.id}
                className={`rounded-3xl p-5 sm:p-6 transition-all space-y-4 ${
                  isCardIncoming
                    ? 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/50 border-2 border-emerald-500 shadow-xl shadow-emerald-500/20 ring-4 ring-emerald-500/20 animate-pulse'
                    : 'bg-white border border-slate-200/90 shadow-md ring-1 ring-slate-900/5 hover:shadow-lg'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3.5">
                    <div className="relative">
                      {isCardIncoming && (
                        <span className="absolute -inset-1 rounded-2xl bg-emerald-400 animate-ping opacity-75" />
                      )}
                      <img
                        src={b.userAvatar}
                        alt={b.userName}
                        className="relative w-12 h-12 rounded-2xl object-cover ring-2 ring-slate-100"
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{b.userName}</h3>
                        {isCardIncoming ? (
                          <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white flex items-center gap-1.5 shadow-md shadow-emerald-600/30 animate-bounce">
                            <Radio className="w-3 h-3 animate-spin" />
                            INCOMING CALL NOW
                          </span>
                        ) : (
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                            b.bookingStatus === 'pending'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : b.bookingStatus === 'accepted'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : b.bookingStatus === 'upcoming'
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                  : b.bookingStatus === 'completed'
                                    ? 'bg-teal-50 text-teal-700 border border-teal-200'
                                    : b.bookingStatus === 'rejected'
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                      : 'bg-slate-100 text-slate-600'
                          }`}>
                            {b.bookingStatus === 'pending' ? 'Pending Approval' : b.bookingStatus}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                        <span className="font-semibold text-brand-600">Creator: {currentInfluencer?.name || b.influencerName}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5" /> {b.userEmail}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5" /> {b.userPhone}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col sm:items-end justify-between text-right">
                    <div className="text-xs font-bold text-slate-700">Booking Ref: <span className="font-mono text-brand-600">{b.bookingRef}</span></div>
                    <div className="text-sm font-black text-emerald-600 mt-0.5">
                      +₹{b.influencerEarnings} Net Payout
                    </div>
                    <div className="text-[10px] text-slate-400">Gross: ₹{b.amount} ({settings.commissionRate}% fee: ₹{b.commissionAmount})</div>
                  </div>
                </div>

                {/* Call Details */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs">
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Session Type</span>
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 mt-0.5 capitalize">
                      {b.callType === 'video' ? <Video className="w-3.5 h-3.5 text-brand-500" /> : <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />}
                      <span>{b.callType} Call ({b.durationMinutes} Minutes)</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs">
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Scheduled Time Slot</span>
                    <div className="space-y-0.5 mt-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Calendar className="w-3.5 h-3.5 text-brand-500" />
                        <span>{b.scheduledDate}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{b.scheduledTime} - {computeEndTime(b.scheduledTime, b.durationMinutes)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs">
                    <span className="text-[10px] text-slate-500 font-bold uppercase block">Payment Verification</span>
                    <div className="font-mono font-bold text-emerald-700 mt-0.5 uppercase">
                      Paid via {b.paymentMethod}
                    </div>
                  </div>
                </div>

                {/* Rejection Note if any */}
                {b.rejectionReason && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span><strong>Declined:</strong> {b.rejectionReason}</span>
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    onClick={() => setSelectedInvoiceBooking(b)}
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-600 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>View Customer Receipt</span>
                  </button>

                  {/* Pending Booking Accept / Reject Actions */}
                  {b.bookingStatus === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => rejectBooking(b.id, 'Creator schedule conflict')}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        onClick={() => acceptBooking(b.id)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/25 transition-all transform hover:scale-105 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accept Booking</span>
                      </button>
                    </div>
                  )}

                  {/* Accepted or Upcoming Call Actions */}
                  {(b.bookingStatus === 'accepted' || b.bookingStatus === 'upcoming') && (
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto justify-end">
                      {isCardIncoming ? (
                        <>
                          <button
                            onClick={() => declineIncomingCall(b, 'Creator declined call.')}
                            className="px-4 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <PhoneOff className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </button>
                          <button
                            onClick={() => acceptIncomingCall(b)}
                            className="flex items-center gap-2 py-2.5 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs shadow-lg shadow-emerald-600/30 transition-all transform hover:scale-105 cursor-pointer animate-pulse"
                          >
                            <PhoneCall className="w-4 h-4 animate-bounce" />
                            <span>Answer Incoming Call</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => cancelBooking(b.id, 'Creator had an emergency scheduling conflict')}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                          >
                            Decline / Reschedule
                          </button>

                          <button
                            onClick={() => startCall(b, true)}
                            className="flex items-center gap-2 py-2 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md transition-all transform hover:scale-105 cursor-pointer"
                          >
                            <Radio className="w-3.5 h-3.5 animate-pulse" />
                            <span>Join Call</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

              </div>
            );
          })}
        </div>
      )}

      {selectedInvoiceBooking && (
        <InvoiceModal
          booking={selectedInvoiceBooking}
          onClose={() => setSelectedInvoiceBooking(null)}
        />
      )}

    </div>
  );
};

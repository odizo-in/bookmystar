import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { GrievanceTicket } from '../../types';
import {
  Star,
  Flag,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  LifeBuoy,
  CheckCircle2,
  AlertCircle,
  Plus,
  Send,
  X,
  Clock,
  Video,
  PhoneCall,
  MessageSquare,
  Sparkles,
  Award
} from 'lucide-react';

export const InfluencerReviewsGrievances: React.FC = () => {
  const {
    currentInfluencer,
    reviews,
    grievances,
    flagReview,
    submitGrievance,
    replyToGrievance,
    showToast
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'reviews' | 'grievances'>('reviews');
  const [showGrievanceModal, setShowGrievanceModal] = useState(false);
  const [reportSubject, setReportSubject] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportCategory, setReportCategory] = useState<GrievanceTicket['category']>('behaviour');

  // Flag review modal
  const [flaggingReviewId, setFlaggingReviewId] = useState<string | null>(null);
  const [flagReason, setFlagReason] = useState('');

  // ESC key and body scroll lock for modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (flaggingReviewId) setFlaggingReviewId(null);
        if (showGrievanceModal) setShowGrievanceModal(false);
      }
    };
    if (flaggingReviewId || showGrievanceModal) {
      const originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = originalBodyOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [flaggingReviewId, showGrievanceModal]);

  if (!currentInfluencer) return null;

  // Reviews for this creator
  const creatorReviews = reviews.filter(r => r.influencerId === currentInfluencer.id);

  // Grievances involving this creator (raised by them or raised against them)
  const creatorGrievances = grievances.filter(
    g => g.submitterId === currentInfluencer.id || g.targetId === currentInfluencer.id
  );

  const averageRating = currentInfluencer.rating > 0
    ? currentInfluencer.rating.toFixed(1)
    : creatorReviews.length > 0
      ? (creatorReviews.reduce((acc, r) => acc + r.rating, 0) / creatorReviews.length).toFixed(1)
      : '5.0';

  const fiveStarCount = creatorReviews.filter(r => r.rating === 5).length;
  const positivePercentage = creatorReviews.length > 0
    ? Math.round((creatorReviews.filter(r => r.rating >= 4).length / creatorReviews.length) * 100)
    : 100;

  const handleFlagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!flaggingReviewId || !flagReason.trim()) return;

    flagReview(flaggingReviewId, flagReason.trim());
    setFlaggingReviewId(null);
    setFlagReason('');
    showToast('Review flagged for administrative review.');
  };

  const handleGrievanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportSubject.trim() || !reportDesc.trim()) return;

    submitGrievance({
      raisedBy: 'influencer',
      submitterId: currentInfluencer.id,
      submitterName: currentInfluencer.name,
      submitterRole: 'influencer',
      category: reportCategory,
      priority: 'high',
      subject: reportSubject.trim(),
      description: reportDesc.trim()
    });

    setReportSubject('');
    setReportDesc('');
    setShowGrievanceModal(false);
    showToast('Safety report submitted to platform moderation team.');
  };

  return (
    <div className="space-y-6 pb-6 max-w-5xl font-sans">

      {/* Header & Section Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/70">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Fan Reviews & Safety Reports
          </h1>
        </div>

        {/* Tab Toggle Buttons */}
        <div className="inline-flex items-center p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-sm ring-1 ring-slate-900/5">
          <button
            onClick={() => setActiveSubTab('reviews')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeSubTab === 'reviews'
              ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-500/25'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
          >
            Fan Reviews ({creatorReviews.length})
          </button>
          <button
            onClick={() => setActiveSubTab('grievances')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeSubTab === 'grievances'
              ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-500/25'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
          >
            Safety Grievances ({creatorGrievances.length})
          </button>
        </div>
      </div>

      {/* SUBTAB 1: FAN REVIEWS */}
      {activeSubTab === 'reviews' && (
        <div className="space-y-5 animate-fadeIn">

          {/* Premium Rating Summary Card */}
          <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-7 shadow-md shadow-slate-200/50 ring-1 ring-slate-900/5">
            {/* Subtle background ambient accents */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-[#6D3DF5]/5 via-[#FF8A35]/5 to-transparent rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">

              {/* Score & Stars */}
              <div className="flex items-center gap-5">
                <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200/90 shadow-2xs shrink-0">
                  <span className="text-3xl font-black text-slate-900 tracking-tight">
                    {averageRating}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map(s => (
                      <Star key={s} className="w-4 h-4 fill-amber-400 text-amber-400" />
                    ))}
                    <span className="text-xs font-extrabold text-slate-900 ml-1.5">
                      Verified Score
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Calculated from <strong className="text-slate-800 font-bold">{creatorReviews.length}</strong> verified fan session ratings
                  </p>
                </div>
              </div>

              {/* Quality Indicators */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 border-t sm:border-t-0 sm:border-l border-slate-200/70 pt-4 sm:pt-0 sm:pl-6">
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Satisfaction
                  </span>
                  <span className="text-sm font-black text-emerald-600 mt-0.5 block">
                    {positivePercentage}% Positive
                  </span>
                </div>

                <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 shadow-2xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    5-Star Reviews
                  </span>
                  <span className="text-sm font-black text-slate-800 mt-0.5 block">
                    {fiveStarCount} / {creatorReviews.length}
                  </span>
                </div>

                <div className="px-3.5 py-2 rounded-xl bg-purple-50/80 border border-purple-200 text-purple-700 shadow-2xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="text-xs font-bold">100% Genuine Fans</span>
                </div>
              </div>

            </div>
          </div>

          {/* Review Items List or Empty State */}
          {creatorReviews.length === 0 ? (
            <div className="p-12 sm:p-16 text-center rounded-3xl bg-white border border-slate-200/90 shadow-md shadow-slate-200/50 ring-1 ring-slate-900/5 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-amber-50/90 border-2 border-amber-200/80 text-amber-500 flex items-center justify-center mx-auto shadow-xs ring-4 ring-amber-50/50">
                <Star className="w-8 h-8 text-amber-500 fill-amber-400/20" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  No Fan Reviews Yet
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  Ratings and constructive feedback from fans after completing 1-on-1 audio or video calls will automatically appear here.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {creatorReviews.map(rev => (
                <div
                  key={rev.id}
                  className={`rounded-2xl p-4 sm:p-5 border transition-all space-y-3 ${rev.isFlagged
                    ? 'bg-rose-50/40 border-rose-200/80 shadow-xs'
                    : 'bg-white border border-slate-200/90 shadow-md shadow-slate-200/50 ring-1 ring-slate-900/5 hover:shadow-lg'
                    }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">

                    {/* User Info */}
                    <div className="flex items-center gap-3">
                      <img
                        src={rev.userAvatar}
                        alt={rev.userName}
                        className="w-10 h-10 rounded-full object-cover ring-2 ring-slate-100 shadow-2xs shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">{rev.userName}</span>
                          <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/70">
                            Ref: {rev.bookingRef}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-0.5 text-amber-400">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${i < rev.rating
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-200 fill-slate-100'
                                }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Flag / Report Button */}
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {!rev.isFlagged ? (
                        <button
                          onClick={() => setFlaggingReviewId(rev.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-slate-200/70 hover:border-rose-200 transition-colors cursor-pointer"
                          title="Report abusive or fake review to moderators"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>Report</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>Flagged for Admin Review</span>
                        </span>
                      )}
                    </div>

                  </div>

                  {/* Review Text */}
                  <p className="text-slate-700 text-xs sm:text-sm leading-relaxed pl-1 border-l-2 border-purple-200">
                    "{rev.comment}"
                  </p>

                  {/* Review Metadata Footer */}
                  <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                      {rev.callType === 'video' ? (
                        <Video className="w-3.5 h-3.5 text-purple-600" />
                      ) : (
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      <span>{rev.callType === 'video' ? '1-on-1 Video Session' : '1-on-1 Voice Call'}</span>
                    </span>
                    <span className="flex items-center gap-1 text-slate-400">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{rev.createdAt}</span>
                    </span>
                  </div>

                </div>
              ))}
            </div>
          )}

        </div>
      )}

      {/* SUBTAB 2: SAFETY GRIEVANCES */}
      {activeSubTab === 'grievances' && (
        <div className="space-y-5 animate-fadeIn">

          {/* Grievance Action Bar */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white border border-slate-200/90 shadow-md shadow-slate-200/50 ring-1 ring-slate-900/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                Creator Safety & Grievance Tickets
              </h3>
              <p className="text-xs text-slate-500">
                Track formal reports filed regarding user conduct, policy infringements, or platform safety.
              </p>
            </div>

            <button
              onClick={() => setShowGrievanceModal(true)}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-all cursor-pointer shrink-0"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Report User Misconduct</span>
            </button>
          </div>

          {/* Grievance Tickets List or Empty State */}
          {creatorGrievances.length === 0 ? (
            <div className="p-12 sm:p-16 text-center rounded-3xl bg-white border border-slate-200/90 shadow-md shadow-slate-200/50 ring-1 ring-slate-900/5 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-50 border-2 border-emerald-200/80 text-emerald-600 flex items-center justify-center mx-auto shadow-xs ring-4 ring-emerald-50/50">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  Zero Safety Complaints
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  All your fan sessions have met community safety standards. There are no active grievances or conduct reports on file.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {creatorGrievances.map(ticket => {
                const isResolved = ticket.status.toLowerCase().includes('resolved');
                const isUnderReview = ticket.status.toLowerCase().includes('review') || ticket.status.toLowerCase().includes('investigating');

                return (
                  <div
                    key={ticket.id}
                    className="rounded-2xl p-5 bg-white border border-slate-200/90 shadow-md shadow-slate-200/50 ring-1 ring-slate-900/5 hover:shadow-lg transition-all space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-[#6D3DF5] bg-purple-50 px-2.5 py-1 rounded-lg border border-purple-100">
                        {ticket.ticketRef}
                      </span>
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase border ${isResolved
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isUnderReview
                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                        Status: {ticket.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{ticket.subject}</h4>
                      <p className="text-slate-600 text-xs sm:text-sm mt-1 leading-relaxed">
                        {ticket.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between flex-wrap gap-2">
                      <span>Filed: {ticket.createdAt}</span>
                      <span className="capitalize font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
                        Category: {ticket.category}
                      </span>
                    </div>

                    {ticket.responses.length > 0 && (
                      <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
                        <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block">
                          Moderation Update Thread:
                        </span>
                        {ticket.responses.map(r => (
                          <div key={r.id} className="text-xs text-slate-700">
                            <strong className="text-slate-900 font-bold">{r.sender}:</strong> {r.message}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

        </div>
      )}

      {/* MODAL 1: Flag Review Modal */}
      {flaggingReviewId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFlaggingReviewId(null);
          }}
        >
          <div className="relative w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 space-y-4 shadow-2xl">
            {/* Top Close Button */}
            <button
              onClick={() => setFlaggingReviewId(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
              title="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <Flag className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Report Inappropriate Feedback
                </h3>
                <p className="text-xs text-slate-500">
                  Submit this review to platform admins for policy evaluation.
                </p>
              </div>
            </div>

            <form onSubmit={handleFlagSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Reason for Reporting
                </label>
                <textarea
                  value={flagReason}
                  onChange={e => setFlagReason(e.target.value)}
                  placeholder="Explain why this review violates platform terms (e.g. abusive language, spam, harassment)..."
                  rows={3}
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-xs transition-all"
                  required
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setFlaggingReviewId(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md shadow-rose-600/25 transition-all cursor-pointer"
                >
                  Submit for Admin Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Report User Misconduct Modal */}
      {showGrievanceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGrievanceModal(false);
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 space-y-4 shadow-2xl">
            {/* Top Close Button */}
            <button
              onClick={() => setShowGrievanceModal(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
              title="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Report User Misconduct
                </h3>
                <p className="text-xs text-slate-500">
                  Submit a confidential incident report to trust & safety officers.
                </p>
              </div>
            </div>

            <form onSubmit={handleGrievanceSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Incident Category
                </label>
                <select
                  value={reportCategory}
                  onChange={e => setReportCategory(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all font-medium cursor-pointer"
                >
                  <option value="behaviour">Inappropriate User Behaviour / Harassment</option>
                  <option value="technical">Call Disruption / Technical Abuses</option>
                  <option value="payment">Financial or Payment Misrepresentation</option>
                  <option value="other">Other Platform Policy Violation</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Subject / Summary
                </label>
                <input
                  type="text"
                  value={reportSubject}
                  onChange={e => setReportSubject(e.target.value)}
                  placeholder="e.g. Fan made non-professional remarks during coaching call"
                  className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-xs transition-all"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  Details & Supporting Context
                </label>
                <textarea
                  value={reportDesc}
                  onChange={e => setReportDesc(e.target.value)}
                  placeholder="Provide call timestamps, specific remarks, or harassment details..."
                  rows={4}
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 text-xs transition-all"
                  required
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowGrievanceModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-bold text-xs shadow-md shadow-rose-600/25 transition-all cursor-pointer"
                >
                  File Complaint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

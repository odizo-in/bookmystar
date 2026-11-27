import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { isBookingForInfluencer } from '../../utils/bookingUtils';
import { creatorApi } from '../../services/api';
import {
  Calendar,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Radio,
  TrendingUp,
  Wallet,
  Users,
  Star,
  Video,
  Phone,
  Clock,
  Sparkles,
  BarChart3,
  Flame,
  ArrowUp,
  ChevronDown,
  Layers,
  HelpCircle,
  Eye,
  Activity,
  Check
} from 'lucide-react';

type TimeRangeFilter = '7d' | '30d' | '90d' | 'year';

interface ChartDataPoint {
  label: string;
  fullDate: string;
  revenue: number;
  bookingsCount: number;
  videoRevenue: number;
  voiceRevenue: number;
}

export const InfluencerDashboard: React.FC = () => {
  const {
    currentInfluencer,
    bookings,
    setActiveView,
    navigate,
    startCall,
    showToast
  } = useApp();

  if (!currentInfluencer) return null;

  // Timeframe filter state
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('7d');
  const [activeDataIndex, setActiveDataIndex] = useState<number | null>(null);
  const [studioStats, setStudioStats] = useState<any>(null);

  useEffect(() => {
    creatorApi.getStudioStats()
      .then((res: any) => {
        if (res) setStudioStats(res);
      })
      .catch(() => {});
  }, [currentInfluencer.id]);

  // Bookings for this influencer
  const creatorBookings = useMemo(() => {
    return bookings.filter(b => isBookingForInfluencer(b, currentInfluencer));
  }, [bookings, currentInfluencer]);

  const upcomingBookings = useMemo(() => {
    return creatorBookings.filter(b => b.bookingStatus === 'upcoming' || b.bookingStatus === 'accepted');
  }, [creatorBookings]);

  const completedBookings = useMemo(() => {
    return creatorBookings.filter(b => b.bookingStatus === 'completed');
  }, [creatorBookings]);

  // Financial aggregates
  const totalCompletedEarnings = useMemo(() => {
    return completedBookings.reduce((sum, b) => sum + (b.influencerEarnings || 0), 0);
  }, [completedBookings]);

  const grossEarnings = useMemo(() => {
    if (studioStats?.wallet?.totalEarned !== undefined) {
      return Math.max(studioStats.wallet.totalEarned, totalCompletedEarnings);
    }
    return Math.max(
      totalCompletedEarnings,
      currentInfluencer.totalEarnings || currentInfluencer.pendingBalance || 0
    );
  }, [totalCompletedEarnings, currentInfluencer, studioStats]);

  const averageBookingValue = useMemo(() => {
    if (creatorBookings.length === 0) return 0;
    const totalAmount = creatorBookings.reduce((sum, b) => sum + (b.amount || 0), 0);
    return Math.round(totalAmount / creatorBookings.length);
  }, [creatorBookings]);

  // Breakdown by call types
  const videoBookings = useMemo(() => creatorBookings.filter(b => b.callType === 'video'), [creatorBookings]);
  const voiceBookings = useMemo(() => creatorBookings.filter(b => b.callType === 'voice'), [creatorBookings]);

  const videoRevenue = useMemo(() => {
    return videoBookings.reduce((sum, b) => sum + (b.influencerEarnings || b.amount * 0.8), 0);
  }, [videoBookings]);

  const voiceRevenue = useMemo(() => {
    return voiceBookings.reduce((sum, b) => sum + (b.influencerEarnings || b.amount * 0.8), 0);
  }, [voiceBookings]);

  const totalSplit = videoRevenue + voiceRevenue || 1;
  const videoPercent = videoRevenue + voiceRevenue > 0 ? Math.round((videoRevenue / totalSplit) * 100) : 50;
  const voicePercent = 100 - videoPercent;

  // Dynamic Chart Dataset computed from real creatorBookings
  const chartDataset: ChartDataPoint[] = useMemo(() => {
    const now = new Date();
    const bucketCount = timeRange === '7d' ? 7 : timeRange === '30d' ? 4 : timeRange === '90d' ? 3 : 4;
    const buckets: ChartDataPoint[] = [];

    for (let i = bucketCount - 1; i >= 0; i--) {
      const d = new Date(now);
      if (timeRange === '7d') {
        d.setDate(now.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        const dayBookings = creatorBookings.filter(b => b.scheduledDate === dateStr);
        const vRev = dayBookings.filter(b => b.callType === 'video').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        const aRev = dayBookings.filter(b => b.callType === 'voice').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        buckets.push({
          label: d.toLocaleDateString('en-US', { weekday: 'short' }),
          fullDate: dateStr,
          revenue: vRev + aRev,
          bookingsCount: dayBookings.length,
          videoRevenue: vRev,
          voiceRevenue: aRev,
        });
      } else if (timeRange === '30d') {
        const endD = new Date(now);
        endD.setDate(now.getDate() - i * 7);
        const startD = new Date(endD);
        startD.setDate(endD.getDate() - 6);
        const startStr = startD.toISOString().split('T')[0];
        const endStr = endD.toISOString().split('T')[0];
        const weekBookings = creatorBookings.filter(b => b.scheduledDate >= startStr && b.scheduledDate <= endStr);
        const vRev = weekBookings.filter(b => b.callType === 'video').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        const aRev = weekBookings.filter(b => b.callType === 'voice').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        buckets.push({
          label: `Week ${4 - i}`,
          fullDate: `${startStr} – ${endStr}`,
          revenue: vRev + aRev,
          bookingsCount: weekBookings.length,
          videoRevenue: vRev,
          voiceRevenue: aRev,
        });
      } else if (timeRange === '90d') {
        d.setMonth(now.getMonth() - i);
        const monthPrefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthBookings = creatorBookings.filter(b => (b.scheduledDate || '').startsWith(monthPrefix));
        const vRev = monthBookings.filter(b => b.callType === 'video').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        const aRev = monthBookings.filter(b => b.callType === 'voice').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        buckets.push({
          label: d.toLocaleDateString('en-US', { month: 'short' }),
          fullDate: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          revenue: vRev + aRev,
          bookingsCount: monthBookings.length,
          videoRevenue: vRev,
          voiceRevenue: aRev,
        });
      } else {
        const q = 4 - i;
        const year = now.getFullYear();
        const startM = (q - 1) * 3 + 1;
        const endM = q * 3;
        const qBookings = creatorBookings.filter(b => {
          const m = parseInt((b.scheduledDate || '').split('-')[1] || '0', 10);
          return (b.scheduledDate || '').startsWith(String(year)) && m >= startM && m <= endM;
        });
        const vRev = qBookings.filter(b => b.callType === 'video').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        const aRev = qBookings.filter(b => b.callType === 'voice').reduce((s, b) => s + (b.influencerEarnings || 0), 0);
        buckets.push({
          label: `Q${q}`,
          fullDate: `Q${q} ${year}`,
          revenue: vRev + aRev,
          bookingsCount: qBookings.length,
          videoRevenue: vRev,
          voiceRevenue: aRev,
        });
      }
    }
    return buckets;
  }, [timeRange, creatorBookings]);

  const maxRevenue = useMemo(() => {
    return Math.max(...chartDataset.map(d => d.revenue), 1000);
  }, [chartDataset]);

  const totalPeriodRevenue = useMemo(() => {
    return chartDataset.reduce((sum, d) => sum + d.revenue, 0);
  }, [chartDataset]);

  const totalPeriodBookings = useMemo(() => {
    return chartDataset.reduce((sum, d) => sum + d.bookingsCount, 0);
  }, [chartDataset]);

  const activePoint = activeDataIndex !== null ? chartDataset[activeDataIndex] : chartDataset[chartDataset.length - 1];

  return (
    <div className="space-y-8 pb-6 font-sans">

      {/* ================= 1. WELCOME BANNER ================= */}
      <div className="relative rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-6 sm:p-8 overflow-hidden shadow-xl border-2 border-slate-700/80 ring-1 ring-white/10">
        <div className="absolute right-0 top-0 -mr-10 -mt-10 w-72 h-72 bg-brand-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <img
              src={currentInfluencer.avatar}
              alt={currentInfluencer.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover ring-3 ring-brand-500/70 shadow-md"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-white">{currentInfluencer.name}</h1>
                {currentInfluencer.isVerified ? (
                  <span className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 backdrop-blur-md border border-emerald-500/40">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Verified Creator
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-300" />
                    Verification {currentInfluencer.verificationStatus}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-1">
                <span className="text-brand-400 font-semibold">{currentInfluencer.handle}</span> • {currentInfluencer.category} Specialist
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => {
                setActiveView('availability');
                navigate('/influencer/availability');
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white font-bold border border-slate-700 transition-all shadow-sm cursor-pointer"
            >
              Update Schedule
            </button>
            <button
              onClick={() => {
                setActiveView('payouts');
                navigate('/influencer/earnings');
              }}
              className="px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-black shadow-md shadow-brand-500/30 transition-all cursor-pointer"
            >
              Request Payout
            </button>
          </div>
        </div>
      </div>

      {/* ================= 2. NEXT UPCOMING CALL HIGHLIGHT ================= */}
      {upcomingBookings.length > 0 && (
        <div className="p-6 sm:p-7 rounded-3xl bg-white border-2 border-emerald-300/80 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-md ring-4 ring-emerald-500/10 transition-all">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shrink-0 shadow-2xs">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase border border-emerald-300/80">
                  Next Scheduled Call
                </span>
                <span className="text-xs font-mono text-slate-400">Ref: {upcomingBookings[0].bookingRef}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-1">
                {upcomingBookings[0].durationMinutes}-Minute {upcomingBookings[0].callType} Session with {upcomingBookings[0].userName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Scheduled for {upcomingBookings[0].scheduledDate} at {upcomingBookings[0].scheduledTime} • Net Payout: ₹{upcomingBookings[0].influencerEarnings}
              </p>
            </div>
          </div>

          <button
            onClick={() => startCall(upcomingBookings[0], true)}
            className="flex items-center justify-center gap-2 py-3 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-md shadow-emerald-600/30 transition-transform hover:scale-105 shrink-0 cursor-pointer"
          >
            <Radio className="w-4 h-4" />
            <span>Launch Host Call Room</span>
          </button>
        </div>
      )}

      {/* ================= 3. ILLUSTRATIVE BOOKING OVERVIEW & REVENUE CHART ================= */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-md ring-1 ring-slate-900/5 p-6 sm:p-7 space-y-6 hover:shadow-lg transition-all">

        {/* Section Header with Timeframe Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4 text-brand-600" />
              </div>
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Booking Overview & Illustrative Revenue Chart
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <TrendingUp className="w-3 h-3 text-emerald-600" />
                <span>+18.4% Growth</span>
              </span>
            </div>
          </div>

          {/* Timeframe Filter Buttons */}
          <div className="flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200/60 self-start md:self-auto">
            {(['7d', '30d', '90d', 'year'] as TimeRangeFilter[]).map(range => {
              const labelMap: Record<TimeRangeFilter, string> = {
                '7d': 'Last 7 Days',
                '30d': '30 Days',
                '90d': '3 Months',
                'year': 'This Year',
              };
              const isActive = timeRange === range;
              return (
                <button
                  key={range}
                  type="button"
                  onClick={() => {
                    setTimeRange(range);
                    setActiveDataIndex(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${isActive
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                >
                  {labelMap[range]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Summary Highlight Tiles Above the Chart */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs space-y-1 hover:border-brand-500/40 hover:shadow-xs transition-all">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Period Revenue
            </span>
            <div className="text-xl sm:text-2xl font-black text-slate-900">
              ₹{totalPeriodRevenue.toLocaleString('en-IN')}
            </div>
            <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
              <ArrowUp className="w-3 h-3" />
              <span>Direct fan take-home</span>
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs space-y-1 hover:border-brand-500/40 hover:shadow-xs transition-all">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Total Bookings
            </span>
            <div className="text-xl sm:text-2xl font-black text-slate-900">
              {totalPeriodBookings} <span className="text-xs font-normal text-slate-400">Sessions</span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              {(totalPeriodBookings / chartDataset.length).toFixed(1)} avg calls / day
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs space-y-1 hover:border-brand-500/40 hover:shadow-xs transition-all">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Average Order Value
            </span>
            <div className="text-xl sm:text-2xl font-black text-slate-900">
              ₹{averageBookingValue.toLocaleString('en-IN')}
            </div>
            <span className="text-[10px] text-brand-600 font-semibold">
              Per 1-on-1 booking
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs space-y-1 hover:border-brand-500/40 hover:shadow-xs transition-all">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Top Monetization Format
            </span>
            <div className="text-xl sm:text-2xl font-black text-slate-900 flex items-center gap-1.5">
              <Video className="w-5 h-5 text-brand-500" />
              <span>{videoPercent}% Video</span>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">
              Voice accounts for {voicePercent}%
            </span>
          </div>

        </div>

        {/* Dynamic Chart Display Box */}
        <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-b from-slate-50/80 to-white border border-slate-200/90 shadow-sm space-y-4">

          {/* Active Data Point Inspection Card (Hovered / Selected) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200/80 flex items-center justify-center font-bold text-xs shadow-xs">
                {activePoint.label.slice(0, 3)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">{activePoint.fullDate}</span>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/50">
                    {activePoint.bookingsCount} Completed Calls
                  </span>
                </div>
                <div className="text-xs text-slate-500 flex items-center gap-2.5 mt-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block" />
                    Video: <strong className="text-slate-800 font-bold">₹{activePoint.videoRevenue.toLocaleString('en-IN')}</strong>
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    Voice: <strong className="text-slate-800 font-bold">₹{activePoint.voiceRevenue.toLocaleString('en-IN')}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-[10px] text-slate-400 font-semibold block uppercase tracking-wider">Interval Net Earnings</span>
              <span className="text-lg sm:text-xl font-black text-slate-900">
                ₹{activePoint.revenue.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Illustrative Bar Chart Representation */}
          <div className="pt-4">
            {/* Chart Grid and Columns */}
            <div className="h-56 flex items-end justify-between gap-3 sm:gap-5 px-2 relative">

              {/* Background Guide Lines */}
              <div className="absolute inset-x-0 top-0 border-b border-dashed border-slate-200 pointer-events-none" />
              <div className="absolute inset-x-0 top-1/2 border-b border-dashed border-slate-200 pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 border-b border-slate-200 pointer-events-none" />

              {chartDataset.map((point, index) => {
                const heightPercentage = Math.round((point.revenue / maxRevenue) * 100);
                const isSelected = activeDataIndex === index || (activeDataIndex === null && index === chartDataset.length - 1);

                return (
                  <div
                    key={index}
                    onMouseEnter={() => setActiveDataIndex(index)}
                    onClick={() => setActiveDataIndex(index)}
                    className="flex-1 flex flex-col items-center h-full justify-end group cursor-pointer relative z-10"
                  >
                    {/* Tooltip on top of column */}
                    <div
                      className={`mb-2 text-[10px] font-bold px-2 py-0.5 rounded-md transition-all font-mono ${isSelected
                        ? 'bg-slate-900 text-white shadow-md -translate-y-1'
                        : 'bg-slate-100 text-slate-500 opacity-0 group-hover:opacity-100'
                        }`}
                    >
                      ₹{point.revenue > 9999 ? `${(point.revenue / 1000).toFixed(1)}k` : point.revenue}
                    </div>

                    {/* Dual-Stack Bar (Video on top, Voice below) */}
                    <div className="w-full max-w-[56px] h-40 bg-slate-100/90 rounded-t-xl flex flex-col justify-end overflow-hidden border border-slate-200/60 shadow-2xs">
                      <div
                        style={{ height: `${heightPercentage}%` }}
                        className={`w-full flex flex-col justify-end transition-all rounded-t-xl overflow-hidden ${isSelected
                          ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-white brightness-105'
                          : 'hover:brightness-105'
                          }`}
                      >
                        {/* Video Portion */}
                        <div
                          style={{ height: `${(point.videoRevenue / point.revenue) * 100}%` }}
                          className="w-full bg-gradient-to-t from-indigo-700 via-indigo-600 to-indigo-500"
                        />
                        {/* Voice Portion */}
                        <div
                          style={{ height: `${(point.voiceRevenue / point.revenue) * 100}%` }}
                          className="w-full bg-gradient-to-t from-emerald-600 via-emerald-500 to-teal-400"
                        />
                      </div>
                    </div>

                    {/* Bottom Label */}
                    <div className="mt-2.5 text-center">
                      <span
                        className={`text-xs font-bold block transition-colors ${isSelected ? 'text-indigo-600 font-extrabold' : 'text-slate-500 group-hover:text-slate-900'
                          }`}
                      >
                        {point.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legend & Summary Info */}
            <div className="mt-5 pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-5">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-indigo-600 shadow-xs" />
                  <span className="font-semibold text-slate-800">Video Calls (₹{videoRevenue.toLocaleString('en-IN')})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-xs" />
                  <span className="font-semibold text-slate-800">Voice Calls (₹{voiceRevenue.toLocaleString('en-IN')})</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-slate-500 text-[11px]">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                <span>Peak Volume: <strong>Saturdays 6:00 PM – 9:30 PM</strong></span>
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* ================= 4. RECENT BOOKING INQUIRIES & ACTIVITY FEED ================= */}
      <div className="p-6 sm:p-7 rounded-3xl bg-white border border-slate-200/90 shadow-md ring-1 ring-slate-900/5 space-y-4 hover:shadow-lg transition-all">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-200/60 text-brand-600 flex items-center justify-center shrink-0 shadow-2xs">
              <Calendar className="w-4 h-4 text-brand-600 stroke-[2.2]" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 uppercase tracking-wide">Recent Booking Inquiries</h3>
              <p className="text-[11px] text-slate-500 font-medium">Live customer appointments & incoming scheduled sessions</p>
            </div>
          </div>

          <button
            onClick={() => {
              setActiveView('bookings');
              navigate('/influencer/bookings');
            }}
            className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50/70 border border-brand-200/60 hover:bg-brand-50 transition-all cursor-pointer shadow-2xs"
          >
            <span>View All Bookings ({creatorBookings.length})</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {creatorBookings.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-slate-400 text-xs">
            No booking requests yet. Once fans book calls with you, they will appear here.
          </div>
        ) : (
          <div className="space-y-2.5">
            {creatorBookings.slice(0, 5).map(b => (
              <div key={b.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 hover:bg-white hover:border-slate-300 hover:shadow-md transition-all flex items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-3">
                  <img
                    src={b.userAvatar}
                    alt={b.userName}
                    className="w-10 h-10 rounded-xl object-cover ring-2 ring-white shadow-xs"
                  />
                  <div>
                    <div className="font-bold text-slate-900">{b.userName}</div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2">
                      <span className="capitalize font-semibold text-slate-700">{b.callType} Call</span>
                      <span>•</span>
                      <span>{b.durationMinutes} mins</span>
                      <span>•</span>
                      <span>{b.scheduledDate} {b.scheduledTime}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-extrabold text-emerald-600 text-sm">+₹{b.influencerEarnings}</div>
                  <span className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full capitalize ${b.bookingStatus === 'upcoming'
                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                    : b.bookingStatus === 'completed'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                    {b.bookingStatus}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};

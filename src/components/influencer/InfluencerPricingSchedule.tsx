import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DayScheduleItem,
  TimeIntervalItem,
  BookingPreferencesConfig,
  CustomDateOverrideConfig,
  Booking
} from '../../types';
import {
  Clock,
  Save,
  Trash2,
  Plus,
  CheckCircle2,
  RotateCcw,
  Copy,
  Check,
  X,
  Sliders,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronUp,
  Globe,
  AlertTriangle,
  Coffee,
  Eye
} from 'lucide-react';

// Predefined Days of the Week
const ALL_DAYS: { day: DayScheduleItem['day']; short: DayScheduleItem['short'] }[] = [
  { day: 'Monday', short: 'Mon' },
  { day: 'Tuesday', short: 'Tue' },
  { day: 'Wednesday', short: 'Wed' },
  { day: 'Thursday', short: 'Thu' },
  { day: 'Friday', short: 'Fri' },
  { day: 'Saturday', short: 'Sat' },
  { day: 'Sunday', short: 'Sun' },
];

// Time Options in 30-minute intervals
const TIME_OPTIONS = [
  '06:00 AM', '06:30 AM', '07:00 AM', '07:30 AM',
  '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM',
  '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
  '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM',
  '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM',
  '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM',
  '06:00 PM', '06:30 PM', '07:00 PM', '07:30 PM',
  '08:00 PM', '08:30 PM', '09:00 PM', '09:30 PM',
  '10:00 PM', '10:30 PM', '11:00 PM', '11:30 PM'
];

// Preset blackout / override reasons
const OVERRIDE_REASON_PRESETS = [
  'Personal Time Off',
  'Vacation & Travel',
  'Holiday / Festival',
  'Content Shoot & Production',
  'Health & Medical Leave',
  'Family Commitment',
  'Other / Custom Reason'
];

// Helper: Convert time string ("09:00 AM") to minutes from midnight
function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return 0;
  let hour = parseInt(match[1], 10);
  const min = parseInt(match[2], 10) || 0;
  const ampm = match[3]?.toUpperCase();

  if (ampm) {
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
  } else if (hour >= 24) {
    hour = 0;
  }
  return hour * 60 + min;
}

// Helper: Convert minutes from midnight to 12-hour formatted time ("09:00 AM")
function minutesToTime(minutes: number): string {
  const normalized = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  let hour24 = Math.floor(normalized / 60);
  const min = normalized % 60;
  const isPm = hour24 >= 12;
  let hour12 = hour24 % 12;
  if (hour12 === 0) hour12 = 12;
  const hPadded = String(hour12).padStart(2, '0');
  const mPadded = String(min).padStart(2, '0');
  return `${hPadded}:${mPadded} ${isPm ? 'PM' : 'AM'}`;
}

// Validate day intervals
function validateDayIntervals(intervals: TimeIntervalItem[]): { valid: boolean; error?: string } {
  for (let i = 0; i < intervals.length; i++) {
    const startM = timeToMinutes(intervals[i].start);
    const endM = timeToMinutes(intervals[i].end);
    if (startM >= endM) {
      return {
        valid: false,
        error: `End time (${intervals[i].end}) must be strictly after start time (${intervals[i].start}).`
      };
    }
  }

  for (let i = 0; i < intervals.length; i++) {
    const aStart = timeToMinutes(intervals[i].start);
    const aEnd = timeToMinutes(intervals[i].end);
    for (let j = i + 1; j < intervals.length; j++) {
      const bStart = timeToMinutes(intervals[j].start);
      const bEnd = timeToMinutes(intervals[j].end);
      if (aStart < bEnd && aEnd > bStart) {
        return {
          valid: false,
          error: `Time interval ${intervals[i].start}–${intervals[i].end} overlaps with ${intervals[j].start}–${intervals[j].end}.`
        };
      }
    }
  }

  return { valid: true };
}

export const InfluencerPricingSchedule: React.FC = () => {
  const {
    currentInfluencer,
    updateInfluencerAvailability,
    bookings,
    showToast,
    setActiveView,
    setSelectedInfluencerId
  } = useApp();

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // --- Initial Schedule Generator ---
  const initialWeeklySchedule: DayScheduleItem[] = useMemo(() => {
    if (currentInfluencer.availability?.weeklySchedule && currentInfluencer.availability.weeklySchedule.length === 7) {
      return currentInfluencer.availability.weeklySchedule;
    }

    const hasLegacyDays = Array.isArray(currentInfluencer.availability?.days) && currentInfluencer.availability.days.length > 0;

    return ALL_DAYS.map(d => {
      const isEnabled = hasLegacyDays
        ? currentInfluencer.availability!.days.includes(d.short)
        : d.short !== 'Sun';
      return {
        day: d.day,
        short: d.short,
        enabled: isEnabled,
        intervals: isEnabled ? [
          { id: `int-${d.short}-1`, start: '09:00 AM', end: '05:00 PM' }
        ] : [
          { id: `int-${d.short}-1`, start: '09:00 AM', end: '05:00 PM' }
        ]
      };
    });
  }, [currentInfluencer.availability]);

  // --- Core State ---
  const [weeklySchedule, setWeeklySchedule] = useState<DayScheduleItem[]>(initialWeeklySchedule);
  const [blockedDates, setBlockedDates] = useState<string[]>(currentInfluencer.availability?.blockedDates || []);
  const [isTakingBookings, setIsTakingBookings] = useState<boolean>(
    currentInfluencer.availability?.isTakingBookings !== false
  );

  // Booking Preferences
  const [preferences, setPreferences] = useState<BookingPreferencesConfig>(
    currentInfluencer.availability?.preferences || {
      minNoticeHours: 2,
      maxAdvanceDays: 30,
      bufferMinutes: 10,
      maxBookingsPerDay: 8,
      allowedDurations: [15, 30, 45, 60]
    }
  );

  // Custom date overrides (unavailable dates or extra available dates)
  const [customOverrides, setCustomOverrides] = useState<Record<string, CustomDateOverrideConfig>>(
    currentInfluencer.availability?.customDateOverrides || {}
  );

  // Collapsible Sections
  const [specificDatesOpen, setSpecificDatesOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  // Modals
  const [copyModalDayIndex, setCopyModalDayIndex] = useState<number | null>(null);
  const [copyTargetDays, setCopyTargetDays] = useState<number[]>([]);

  // Add Date Override Modal
  const [showAddOverrideModal, setShowAddOverrideModal] = useState(false);
  const [overrideDate, setOverrideDate] = useState(todayStr);
  const [overrideType, setOverrideType] = useState<'unavailable' | 'extra_hours'>('unavailable');
  const [overrideStartTime, setOverrideStartTime] = useState('10:00 AM');
  const [overrideEndTime, setOverrideEndTime] = useState('02:00 PM');
  const [overrideReasonPreset, setOverrideReasonPreset] = useState(OVERRIDE_REASON_PRESETS[0]);
  const [overrideCustomReason, setOverrideCustomReason] = useState('');
  const [overrideClashWarning, setOverrideClashWarning] = useState<string | null>(null);

  // Clash Confirmation Modal
  const [showClashConfirmModal, setShowClashConfirmModal] = useState(false);
  const [pendingClashAction, setPendingClashAction] = useState<(() => void) | null>(null);
  const [pendingClashBookings, setPendingClashBookings] = useState<Booking[]>([]);

  // Feedback & Saving
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessBanner, setSaveSuccessBanner] = useState(false);

  // ESC key and body scroll lock for modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (copyModalDayIndex !== null) setCopyModalDayIndex(null);
        if (showAddOverrideModal) setShowAddOverrideModal(false);
        if (showClashConfirmModal) setShowClashConfirmModal(false);
      }
    };
    if (copyModalDayIndex !== null || showAddOverrideModal || showClashConfirmModal) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [copyModalDayIndex, showAddOverrideModal, showClashConfirmModal]);

  // Influencer confirmed bookings
  const creatorBookings = useMemo(() => {
    return bookings.filter(b => b.influencerId === currentInfluencer.id);
  }, [bookings, currentInfluencer.id]);

  const getBookingsForDate = (dateStr: string) => {
    return creatorBookings.filter(b => b.scheduledDate === dateStr && b.bookingStatus !== 'cancelled' && b.bookingStatus !== 'rejected');
  };

  // Available hours this week
  const totalWeeklyHours = useMemo(() => {
    let totalMinutes = 0;
    weeklySchedule.forEach(d => {
      if (d.enabled) {
        d.intervals.forEach(inv => {
          const start = timeToMinutes(inv.start);
          const end = timeToMinutes(inv.end);
          if (end > start) {
            totalMinutes += (end - start);
          }
        });
      }
    });
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `${hrs}.${Math.round((mins / 60) * 10)}` : `${hrs}`;
  }, [weeklySchedule]);

  const activeDaysCount = useMemo(() => {
    return weeklySchedule.filter(d => d.enabled).length;
  }, [weeklySchedule]);

  // List of all date overrides
  const allDateOverrides = useMemo(() => {
    const dates = new Set([...blockedDates, ...Object.keys(customOverrides)]);
    return Array.from(dates).sort().map(d => {
      const override = customOverrides[d];
      const isUnavailable = blockedDates.includes(d) || override?.isUnavailable !== false;
      return {
        date: d,
        isUnavailable,
        intervals: override?.intervals,
        note: override?.note || (isUnavailable ? 'Unavailable / Off' : 'Custom Available Hours')
      };
    });
  }, [blockedDates, customOverrides]);

  // Track Unsaved Changes
  const isDirty = useMemo(() => {
    const origSchedule = JSON.stringify(initialWeeklySchedule);
    const currSchedule = JSON.stringify(weeklySchedule);
    const origBlocked = JSON.stringify((currentInfluencer.availability?.blockedDates || []).slice().sort());
    const currBlocked = JSON.stringify(blockedDates.slice().sort());
    const origStatus = currentInfluencer.availability?.isTakingBookings !== false;
    const origPref = JSON.stringify(currentInfluencer.availability?.preferences || {});
    const currPref = JSON.stringify(preferences);
    const origOverrides = JSON.stringify(currentInfluencer.availability?.customDateOverrides || {});
    const currOverrides = JSON.stringify(customOverrides);

    return origSchedule !== currSchedule ||
      origBlocked !== currBlocked ||
      origStatus !== isTakingBookings ||
      origPref !== currPref ||
      origOverrides !== currOverrides;
  }, [weeklySchedule, blockedDates, isTakingBookings, preferences, customOverrides, initialWeeklySchedule, currentInfluencer.availability]);

  // --- HANDLERS: WEEKLY SCHEDULE ---
  const handleToggleDay = (dayIdx: number) => {
    setWeeklySchedule(prev => prev.map((item, idx) => {
      if (idx !== dayIdx) return item;
      const nextEnabled = !item.enabled;
      return {
        ...item,
        enabled: nextEnabled,
        intervals: nextEnabled && item.intervals.length === 0 ? [
          { id: `int-${item.short}-1`, start: '09:00 AM', end: '05:00 PM' }
        ] : item.intervals
      };
    }));
  };

  const handleUpdateInterval = (dayIdx: number, intervalIdx: number, field: 'start' | 'end', val: string) => {
    setWeeklySchedule(prev => prev.map((item, dIdx) => {
      if (dIdx !== dayIdx) return item;
      const updatedIntervals = item.intervals.map((inv, iIdx) => {
        if (iIdx !== intervalIdx) return inv;
        return { ...inv, [field]: val };
      });
      return { ...item, intervals: updatedIntervals };
    }));
  };

  const handleAddInterval = (dayIdx: number) => {
    setWeeklySchedule(prev => prev.map((item, idx) => {
      if (idx !== dayIdx) return item;
      const lastInv = item.intervals[item.intervals.length - 1];
      let newStart = '02:00 PM';
      let newEnd = '06:00 PM';

      if (lastInv) {
        const lastEndMin = timeToMinutes(lastInv.end);
        if (lastEndMin + 120 <= 23 * 60) {
          newStart = minutesToTime(lastEndMin + 60);
          newEnd = minutesToTime(lastEndMin + 180);
        }
      }

      return {
        ...item,
        intervals: [
          ...item.intervals,
          { id: `int-${item.short}-${Date.now()}`, start: newStart, end: newEnd }
        ]
      };
    }));
  };

  const handleRemoveInterval = (dayIdx: number, intervalIdx: number) => {
    setWeeklySchedule(prev => prev.map((item, idx) => {
      if (idx !== dayIdx) return item;
      if (item.intervals.length <= 1) {
        return { ...item, enabled: false };
      }
      return {
        ...item,
        intervals: item.intervals.filter((_, iIdx) => iIdx !== intervalIdx)
      };
    }));
  };

  // Quick preset template for week
  const handleApplyWeeklyTemplate = (templateKey: string) => {
    setWeeklySchedule(prev => prev.map(item => {
      const isWeekend = item.short === 'Sat' || item.short === 'Sun';

      switch (templateKey) {
        case 'weekdays-9-5':
          return {
            ...item,
            enabled: !isWeekend,
            intervals: !isWeekend ? [{ id: `int-${item.short}-1`, start: '09:00 AM', end: '05:00 PM' }] : item.intervals
          };
        case 'weekdays-10-6':
          return {
            ...item,
            enabled: !isWeekend,
            intervals: !isWeekend ? [{ id: `int-${item.short}-1`, start: '10:00 AM', end: '06:00 PM' }] : item.intervals
          };
        case 'weekdays-split':
          return {
            ...item,
            enabled: !isWeekend,
            intervals: !isWeekend ? [
              { id: `int-${item.short}-1`, start: '10:00 AM', end: '01:00 PM' },
              { id: `int-${item.short}-2`, start: '03:00 PM', end: '07:00 PM' }
            ] : item.intervals
          };
        case 'all-7-days':
          return {
            ...item,
            enabled: true,
            intervals: [{ id: `int-${item.short}-1`, start: '10:00 AM', end: '06:00 PM' }]
          };
        case 'clear-all':
          return {
            ...item,
            enabled: false
          };
        default:
          return item;
      }
    }));
    showToast('Applied schedule template.');
  };

  // Copy schedule modal
  const handleOpenCopyModal = (dayIdx: number) => {
    setCopyModalDayIndex(dayIdx);
    setCopyTargetDays(ALL_DAYS.map((_, i) => i).filter(i => i !== dayIdx && i < 5));
  };

  const handleApplyCopySchedule = () => {
    if (copyModalDayIndex === null) return;
    const source = weeklySchedule[copyModalDayIndex];
    if (!source) return;

    setWeeklySchedule(prev => prev.map((item, idx) => {
      if (!copyTargetDays.includes(idx)) return item;
      return {
        ...item,
        enabled: source.enabled,
        intervals: source.intervals.map((inv, i) => ({
          ...inv,
          id: `int-${item.short}-${Date.now()}-${i}`
        }))
      };
    }));

    showToast(`Copied ${source.day}'s schedule to ${copyTargetDays.length} selected days.`);
    setCopyModalDayIndex(null);
  };

  // --- HANDLERS: SPECIFIC DATE OVERRIDES ---
  const handleOpenAddOverride = () => {
    setOverrideDate(todayStr);
    setOverrideType('unavailable');
    setOverrideStartTime('10:00 AM');
    setOverrideEndTime('02:00 PM');
    setOverrideReasonPreset(OVERRIDE_REASON_PRESETS[0]);
    setOverrideCustomReason('');

    const clashes = getBookingsForDate(todayStr);
    setOverrideClashWarning(clashes.length > 0 ? `Warning: ${clashes.length} confirmed fan call(s) exist on this date.` : null);
    setShowAddOverrideModal(true);
  };

  const handleSaveDateOverride = () => {
    const isUnavailable = overrideType === 'unavailable';
    const noteText = overrideReasonPreset === 'Other / Custom Reason' && overrideCustomReason.trim()
      ? overrideCustomReason.trim()
      : isUnavailable ? overrideReasonPreset : (overrideCustomReason.trim() || 'Extra Available Hours');

    const clashes = isUnavailable ? getBookingsForDate(overrideDate) : [];

    const applyOverride = () => {
      if (isUnavailable) {
        setBlockedDates(prev => Array.from(new Set([...prev, overrideDate])));
        setCustomOverrides(prev => ({
          ...prev,
          [overrideDate]: {
            date: overrideDate,
            isUnavailable: true,
            note: noteText
          }
        }));
        showToast(`Marked ${overrideDate} as unavailable (${noteText}).`);
      } else {
        // Extra available date outside normal schedule
        setBlockedDates(prev => prev.filter(d => d !== overrideDate));
        setCustomOverrides(prev => ({
          ...prev,
          [overrideDate]: {
            date: overrideDate,
            isUnavailable: false,
            intervals: [{ id: `extra-${overrideDate}`, start: overrideStartTime, end: overrideEndTime }],
            note: noteText
          }
        }));
        showToast(`Added extra available hours for ${overrideDate}.`);
      }

      setShowAddOverrideModal(false);
      setShowClashConfirmModal(false);
    };

    if (clashes.length > 0) {
      setPendingClashBookings(clashes);
      setPendingClashAction(() => applyOverride);
      setShowClashConfirmModal(true);
    } else {
      applyOverride();
    }
  };

  const handleRemoveOverride = (dateStr: string) => {
    setBlockedDates(prev => prev.filter(d => d !== dateStr));
    setCustomOverrides(prev => {
      const copy = { ...prev };
      delete copy[dateStr];
      return copy;
    });
    showToast(`Removed override for ${dateStr}. Routine schedule restored.`);
  };

  // --- SAVE & RESET ACTIONS ---
  const handleReset = () => {
    setWeeklySchedule(initialWeeklySchedule);
    setBlockedDates(currentInfluencer.availability?.blockedDates || []);
    setIsTakingBookings(currentInfluencer.availability?.isTakingBookings !== false);
    setPreferences(currentInfluencer.availability?.preferences || {
      minNoticeHours: 2,
      maxAdvanceDays: 30,
      bufferMinutes: 10,
      maxBookingsPerDay: 8,
      allowedDurations: [15, 30, 45, 60]
    });
    setCustomOverrides(currentInfluencer.availability?.customDateOverrides || {});
    showToast('All unsaved changes discarded.');
  };

  const handleSave = async () => {
    // Validate enabled intervals
    for (let i = 0; i < weeklySchedule.length; i++) {
      const day = weeklySchedule[i];
      if (day.enabled) {
        const res = validateDayIntervals(day.intervals);
        if (!res.valid) {
          showToast(`Error on ${day.day}: ${res.error}`);
          return;
        }
      }
    }

    setIsSaving(true);
    const activeDaysShort = weeklySchedule.filter(d => d.enabled).map(d => d.short);

    const sampleSlots: string[] = [];
    weeklySchedule.forEach(d => {
      if (d.enabled) {
        d.intervals.forEach(inv => {
          if (!sampleSlots.includes(inv.start)) sampleSlots.push(inv.start);
        });
      }
    });

    const updatedAvailability = {
      days: activeDaysShort,
      timeSlots: sampleSlots.slice(0, 8),
      blockedDates,
      isTakingBookings,
      weeklySchedule,
      preferences,
      customDateOverrides: customOverrides
    };

    try {
      updateInfluencerAvailability(currentInfluencer.id, updatedAvailability);
      setIsSaving(false);
      setSaveSuccessBanner(true);
      showToast('Availability settings saved successfully!');
    } catch {
      setIsSaving(false);
      showToast('Error saving availability schedule.');
    }
  };

  return (
    <div className="space-y-6 pb-24 max-w-5xl mx-auto font-sans text-slate-800">

      {/* ================= 1. PAGE HEADER ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Availability
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage when fans can book calls with you.
          </p>
        </div>

        {/* Top Actions: Unsaved state, Discard, Fan Preview, Save Changes */}
        <div className="flex items-center gap-3 self-start sm:self-auto flex-wrap">
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 animate-fadeIn">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span>Unsaved changes</span>
            </span>
          )}

          {isDirty && (
            <button
              type="button"
              onClick={handleReset}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition-all cursor-pointer shadow-xs"
              title="Discard unsaved changes"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
              <span>Discard</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedInfluencerId(currentInfluencer.id);
              setActiveView('influencer-detail');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition-all cursor-pointer shadow-xs"
            title="Preview how fans discover your availability"
          >
            <Eye className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Fan Preview</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-orange-600 active:scale-[0.98] text-white font-semibold text-xs sm:text-sm shadow-sm shadow-orange-500/25 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Clock className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save changes</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Confirmation Feedback Banner */}
      {saveSuccessBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200/70 flex items-center justify-between text-xs sm:text-sm text-emerald-800 font-medium animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Your schedule and booking preferences have been saved and are live for fans.</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveSuccessBanner(false)}
            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================= 2. COMPACT TOP SUMMARY BAR ================= */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* Active status pill */}
          <button
            type="button"
            onClick={() => setIsTakingBookings(prev => !prev)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${isTakingBookings
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100'
              : 'bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100'
              }`}
            title="Click to pause or resume booking availability"
          >
            <span className={`w-2 h-2 rounded-full ${isTakingBookings ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{isTakingBookings ? 'Bookings active' : 'Bookings paused'}</span>
          </button>

          {/* Weekly summary stat */}
          <span className="text-xs sm:text-sm font-medium text-slate-600">
            {activeDaysCount} of 7 days available • {totalWeeklyHours} hrs / week
          </span>
        </div>

        {/* Timezone & Rules Pill */}
        <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200/80 font-medium text-slate-700">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <span>Asia/Kolkata (IST, UTC+5:30)</span>
          </div>
          <div className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200/80 font-medium text-slate-600">
            <Coffee className="w-3.5 h-3.5 text-slate-400" />
            <span>{preferences.bufferMinutes}m buffer</span>
          </div>
        </div>
      </div>

      {/* ================= 3. MAIN WEEKLY SCHEDULE SECTION ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">

        {/* Section Header */}
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Weekly hours
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Set regular hours when you are free to take video and audio calls each week.
            </p>
          </div>

          {/* Quick Schedule Templates Dropdown */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  handleApplyWeeklyTemplate(e.target.value);
                  e.target.value = '';
                }
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium bg-slate-50 hover:bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:border-[#F97316] cursor-pointer transition-colors"
              title="Apply quick schedule routine"
            >
              <option value="" disabled>Apply schedule preset...</option>
              <option value="weekdays-9-5">Weekdays (Mon–Fri, 9:00 AM – 5:00 PM)</option>
              <option value="weekdays-10-6">Weekdays (Mon–Fri, 10:00 AM – 6:00 PM)</option>
              <option value="weekdays-split">Weekdays Split (10–1 PM & 3–7 PM)</option>
              <option value="all-7-days">All 7 Days (Mon–Sun, 10:00 AM – 6:00 PM)</option>
              <option value="clear-all">Clear All (Mark All Days Off)</option>
            </select>
          </div>
        </div>

        {/* 7-Day Rows (Monday to Sunday) */}
        <div className="divide-y divide-slate-100">
          {weeklySchedule.map((dayItem, dayIdx) => {
            const validation = dayItem.enabled ? validateDayIntervals(dayItem.intervals) : { valid: true };

            return (
              <div
                key={dayItem.day}
                className={`p-4 sm:p-5 transition-colors ${dayItem.enabled ? 'bg-white' : 'bg-slate-50/40'
                  }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">

                  {/* Day Toggle & Label */}
                  <div className="flex items-center gap-3 w-40 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleDay(dayIdx)}
                      className={`w-10 h-6 flex items-center rounded-full p-0.5 cursor-pointer transition-colors duration-200 shrink-0 ${dayItem.enabled ? 'bg-[#F97316]' : 'bg-slate-200'
                        }`}
                      title={dayItem.enabled ? `Disable ${dayItem.day}` : `Enable ${dayItem.day}`}
                    >
                      <div className={`bg-white w-5 h-5 rounded-full shadow-xs transform transition-transform duration-200 ${dayItem.enabled ? 'translate-x-4' : 'translate-x-0'
                        }`} />
                    </button>

                    <div>
                      <span className={`text-sm font-bold block ${dayItem.enabled ? 'text-slate-900' : 'text-slate-400'}`}>
                        {dayItem.day}
                      </span>
                    </div>
                  </div>

                  {/* Configurable Time Ranges */}
                  <div className="flex-1 space-y-2">
                    {!dayItem.enabled ? (
                      <div className="flex items-center justify-between py-1 text-xs text-slate-400">
                        <span className="font-medium">Unavailable</span>
                        <button
                          type="button"
                          onClick={() => handleToggleDay(dayIdx)}
                          className="text-xs font-semibold text-[#F97316] hover:text-orange-600 cursor-pointer"
                        >
                          + Enable
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {dayItem.intervals.map((inv, invIdx) => {
                          const isInvalid = timeToMinutes(inv.start) >= timeToMinutes(inv.end);

                          // Break calculation if multiple intervals
                          let breakText = '';
                          if (invIdx > 0) {
                            const prevEnd = timeToMinutes(dayItem.intervals[invIdx - 1].end);
                            const thisStart = timeToMinutes(inv.start);
                            if (thisStart > prevEnd) {
                              const breakMin = thisStart - prevEnd;
                              const hrs = Math.floor(breakMin / 60);
                              const mins = breakMin % 60;
                              breakText = `${hrs > 0 ? `${hrs}h ` : ''}${mins > 0 ? `${mins}m` : ''} break`;
                            }
                          }

                          return (
                            <div key={inv.id} className="space-y-1">
                              {breakText && (
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/60 text-[10px] font-semibold">
                                  <Coffee className="w-3 h-3" />
                                  <span>{breakText}</span>
                                </div>
                              )}

                              <div className="flex items-center gap-2 flex-wrap">
                                {/* Start Time */}
                                <select
                                  value={inv.start}
                                  onChange={e => handleUpdateInterval(dayIdx, invIdx, 'start', e.target.value)}
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium bg-white text-slate-900 focus:outline-none cursor-pointer ${isInvalid ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 hover:border-slate-300 focus:border-[#F97316]'
                                    }`}
                                >
                                  {TIME_OPTIONS.map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                </select>

                                <span className="text-xs text-slate-400 font-medium">to</span>

                                {/* End Time */}
                                <select
                                  value={inv.end}
                                  onChange={e => handleUpdateInterval(dayIdx, invIdx, 'end', e.target.value)}
                                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium bg-white text-slate-900 focus:outline-none cursor-pointer ${isInvalid ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 hover:border-slate-300 focus:border-[#F97316]'
                                    }`}
                                >
                                  {TIME_OPTIONS.map(opt => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                </select>

                                {/* Delete Shift */}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveInterval(dayIdx, invIdx)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Remove this time range"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {!validation.valid && (
                          <p className="text-[11px] text-rose-600 font-medium pt-0.5">
                            {validation.error}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions: Add Time & Copy Schedule */}
                  {dayItem.enabled && (
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleAddInterval(dayIdx)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium transition-colors cursor-pointer"
                        title="Add an additional time range (e.g. evening shift)"
                      >
                        <Plus className="w-3.5 h-3.5 text-slate-500" />
                        <span>Add time</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenCopyModal(dayIdx)}
                        className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                        title={`Copy ${dayItem.day}'s schedule to other days`}
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                </div>
              </div>
            );
          })}
        </div>

      </div>

      {/* ================= 4. SPECIFIC DATES (COLLAPSIBLE) ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all">

        {/* Accordion Header */}
        <div
          onClick={() => setSpecificDatesOpen(prev => !prev)}
          className="p-5 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-slate-50/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
              <CalendarIcon className="w-4 h-4 text-slate-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Specific dates
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {allDateOverrides.length === 0 ? 'None' : `${allDateOverrides.length} override${allDateOverrides.length > 1 ? 's' : ''}`}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Block unavailable dates (holidays, personal breaks) or add extra available hours.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenAddOverride();
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add date</span>
            </button>

            <div className="p-1 rounded-lg text-slate-400">
              {specificDatesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </div>
        </div>

        {/* Collapsed/Expanded Content */}
        {specificDatesOpen && (
          <div className="p-5 border-t border-slate-100 space-y-3 bg-slate-50/30">
            {allDateOverrides.length === 0 ? (
              <div className="text-center py-6 bg-white rounded-xl border border-dashed border-slate-200 p-4 space-y-2">
                <p className="text-xs text-slate-500">
                  No date overrides added yet. Your regular weekly schedule applies every week.
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddOverride}
                  className="text-xs font-semibold text-[#F97316] hover:text-orange-600 cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add a date exception</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {allDateOverrides.map((override) => {
                  const formattedDate = new Date(override.date + 'T00:00:00').toLocaleDateString('default', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  });

                  return (
                    <div
                      key={override.date}
                      className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          {formattedDate}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          {override.isUnavailable ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/60">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              <span>Unavailable • {override.note}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <span>Extra Hours • {override.intervals?.[0] ? `${override.intervals[0].start} – ${override.intervals[0].end}` : override.note}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveOverride(override.date)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Remove override"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>

      {/* ================= 5. BOOKING PREFERENCES (COLLAPSIBLE) ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all">

        {/* Accordion Header */}
        <div
          onClick={() => setPreferencesOpen(prev => !prev)}
          className="p-5 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-slate-50/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4 text-slate-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 tracking-tight">
                  Booking preferences
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {preferences.bufferMinutes}m buffer • {preferences.minNoticeHours}h notice
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure advance notice, buffer time between calls, and timezone.
              </p>
            </div>
          </div>

          <div className="p-1 rounded-lg text-slate-400">
            {preferencesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>

        {/* Collapsed/Expanded Content */}
        {preferencesOpen && (
          <div className="p-5 border-t border-slate-100 bg-slate-50/30 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

              {/* Minimum Booking Notice */}
              <div className="space-y-1.5 bg-white p-4 rounded-xl border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-900 block">
                  Minimum booking notice
                </label>
                <select
                  value={preferences.minNoticeHours}
                  onChange={e => setPreferences(prev => ({ ...prev, minNoticeHours: parseInt(e.target.value, 10) }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316] cursor-pointer"
                >
                  <option value={1}>1 hour in advance</option>
                  <option value={2}>2 hours in advance (Recommended)</option>
                  <option value={4}>4 hours in advance</option>
                  <option value={12}>12 hours in advance</option>
                  <option value={24}>24 hours in advance (1 day)</option>
                  <option value={48}>48 hours in advance (2 days)</option>
                </select>
                <p className="text-[11px] text-slate-500">
                  Prevents unexpected last-minute bookings.
                </p>
              </div>

              {/* Buffer Time Between Calls */}
              <div className="space-y-1.5 bg-white p-4 rounded-xl border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-900 block">
                  Buffer time between calls
                </label>
                <select
                  value={preferences.bufferMinutes}
                  onChange={e => setPreferences(prev => ({ ...prev, bufferMinutes: parseInt(e.target.value, 10) }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316] cursor-pointer"
                >
                  <option value={0}>No buffer (Back-to-back)</option>
                  <option value={5}>5 minutes</option>
                  <option value={10}>10 minutes (Recommended)</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                </select>
                <p className="text-[11px] text-slate-500">
                  Adds cooldown time between sessions so you never run late.
                </p>
              </div>

              {/* Timezone */}
              <div className="space-y-1.5 bg-white p-4 rounded-xl border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-900 block">
                  Timezone
                </label>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800">
                  Asia/Kolkata (IST, UTC+05:30)
                </div>
                <p className="text-[11px] text-slate-500">
                  Fans automatically see your available slots in their local timezone.
                </p>
              </div>

              {/* Daily Booking Limit */}
              <div className="space-y-1.5 bg-white p-4 rounded-xl border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-900 block">
                  Daily booking limit
                </label>
                <select
                  value={preferences.maxBookingsPerDay}
                  onChange={e => setPreferences(prev => ({ ...prev, maxBookingsPerDay: parseInt(e.target.value, 10) }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316] cursor-pointer"
                >
                  <option value={4}>Maximum 4 calls per day</option>
                  <option value={6}>Maximum 6 calls per day</option>
                  <option value={8}>Maximum 8 calls per day (Default)</option>
                  <option value={12}>Maximum 12 calls per day</option>
                  <option value={20}>No practical limit (20 calls)</option>
                </select>
                <p className="text-[11px] text-slate-500">
                  Caps total calls scheduled on any single calendar day.
                </p>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* ================= MODAL 1: COPY SCHEDULE TO OTHER DAYS ================= */}
      {copyModalDayIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-2xs animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCopyModalDayIndex(null);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-6 space-y-4">

            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-[#F97316]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Copy {weeklySchedule[copyModalDayIndex]?.day}'s schedule
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCopyModalDayIndex(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500 font-medium">Schedule to copy:</span>
              <div className="font-bold text-slate-900 mt-0.5">
                {weeklySchedule[copyModalDayIndex]?.enabled
                  ? weeklySchedule[copyModalDayIndex].intervals.map(inv => `${inv.start} – ${inv.end}`).join(', ')
                  : 'Unavailable'}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Apply to days:</span>
                <button
                  type="button"
                  onClick={() => {
                    const allIndices = ALL_DAYS.map((_, i) => i).filter(i => i !== copyModalDayIndex);
                    setCopyTargetDays(prev => prev.length === allIndices.length ? [] : allIndices);
                  }}
                  className="text-[#F97316] hover:underline cursor-pointer"
                >
                  Toggle all
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {ALL_DAYS.map((d, idx) => {
                  if (idx === copyModalDayIndex) return null;
                  const isChecked = copyTargetDays.includes(idx);

                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => {
                        setCopyTargetDays(prev =>
                          prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]
                        );
                      }}
                      className={`p-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center justify-between ${isChecked
                        ? 'bg-orange-50 text-orange-800 border-orange-300'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                      <span>{d.day}</span>
                      <div className={`w-4 h-4 rounded flex items-center justify-center ${isChecked ? 'bg-[#F97316] text-white' : 'border border-slate-300'
                        }`}>
                        {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCopyModalDayIndex(null)}
                className="flex-1 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyCopySchedule}
                disabled={copyTargetDays.length === 0}
                className="flex-1 py-2 rounded-xl bg-[#F97316] hover:bg-orange-600 text-white font-semibold text-xs transition-colors cursor-pointer shadow-xs disabled:opacity-40"
              >
                Apply to {copyTargetDays.length} days
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL 2: ADD DATE OVERRIDE / EXCEPTION ================= */}
      {showAddOverrideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-2xs animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddOverrideModal(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-6 space-y-4">

            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Add specific date exception
              </h3>
              <button
                type="button"
                onClick={() => setShowAddOverrideModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Type selector: Unavailable vs Extra Hours */}
            <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setOverrideType('unavailable')}
                className={`flex-1 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${overrideType === 'unavailable' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
              >
                Mark unavailable
              </button>
              <button
                type="button"
                onClick={() => setOverrideType('extra_hours')}
                className={`flex-1 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${overrideType === 'extra_hours' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
              >
                Add extra available hours
              </button>
            </div>

            {/* Date Picker */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Select date
              </label>
              <input
                type="date"
                value={overrideDate}
                onChange={e => {
                  setOverrideDate(e.target.value);
                  const clashes = getBookingsForDate(e.target.value);
                  setOverrideClashWarning(clashes.length > 0 ? `Warning: ${clashes.length} confirmed fan call(s) exist on this date.` : null);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316]"
              />
            </div>

            {/* Clash Warning */}
            {overrideClashWarning && overrideType === 'unavailable' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{overrideClashWarning}</span>
              </div>
            )}

            {/* Details for Unavailable vs Extra Hours */}
            {overrideType === 'unavailable' ? (
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Reason for unavailability
                </label>
                <select
                  value={overrideReasonPreset}
                  onChange={e => setOverrideReasonPreset(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316] cursor-pointer"
                >
                  {OVERRIDE_REASON_PRESETS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>

                {overrideReasonPreset === 'Other / Custom Reason' && (
                  <input
                    type="text"
                    placeholder="e.g. Travel, Family Event"
                    value={overrideCustomReason}
                    onChange={e => setOverrideCustomReason(e.target.value)}
                    className="w-full mt-2 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white text-slate-900 focus:outline-none focus:border-[#F97316]"
                  />
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Start time
                    </label>
                    <select
                      value={overrideStartTime}
                      onChange={e => setOverrideStartTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316]"
                    >
                      {TIME_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      End time
                    </label>
                    <select
                      value={overrideEndTime}
                      onChange={e => setOverrideEndTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316]"
                    >
                      {TIME_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Special Weekend Session"
                    value={overrideCustomReason}
                    onChange={e => setOverrideCustomReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white text-slate-900 focus:outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddOverrideModal(false)}
                className="flex-1 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveDateOverride}
                className="flex-1 py-2 rounded-xl bg-[#F97316] hover:bg-orange-600 text-white font-semibold text-xs transition-colors cursor-pointer shadow-xs"
              >
                Save exception
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL 3: CLASH CONFIRMATION MODAL ================= */}
      {showClashConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-2xs animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowClashConfirmModal(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-amber-200 shadow-xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Confirmed bookings overlap
                </h3>
                <p className="text-xs text-slate-500">
                  {pendingClashBookings.length} confirmed call(s) exist on the dates you are blocking.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 max-h-40 overflow-y-auto">
              {pendingClashBookings.map(b => (
                <div key={b.id} className="text-xs text-slate-700 flex items-center justify-between">
                  <span>{b.userName} ({b.scheduledDate} {b.scheduledTime})</span>
                  <span className="font-bold text-[#F97316]">₹{b.amount}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowClashConfirmModal(false)}
                className="flex-1 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => pendingClashAction && pendingClashAction()}
                className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition-colors cursor-pointer shadow-xs"
              >
                Confirm override
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

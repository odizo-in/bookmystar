import React, { useState, useMemo, useEffect, useRef } from 'react';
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
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Video,
  PhoneCall,
  GripHorizontal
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

// Grid Configuration: 07:00 AM (420 mins) to 11:00 PM (1380 mins)
const GRID_START_HOUR = 7;
const GRID_END_HOUR = 23;
const GRID_START_MIN = GRID_START_HOUR * 60; // 420
const GRID_END_MIN = GRID_END_HOUR * 60;     // 1380
const HOUR_ROW_HEIGHT = 52; // pixels per hour
const TOTAL_GRID_HEIGHT = (GRID_END_HOUR - GRID_START_HOUR) * HOUR_ROW_HEIGHT; // 832px

// 16 Hourly Marks
const GRID_HOURS = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR + 1 }, (_, i) => {
  const h24 = GRID_START_HOUR + i;
  const isPm = h24 >= 12;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:00 ${isPm ? 'PM' : 'AM'}`;
});

// Time Options in 15-minute intervals
const TIME_OPTIONS: string[] = [];
for (let h = 6; h <= 23; h++) {
  const isPm = h >= 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const hPadded = String(h12).padStart(2, '0');
  ['00', '15', '30', '45'].forEach(m => {
    TIME_OPTIONS.push(`${hPadded}:${m} ${isPm ? 'PM' : 'AM'}`);
  });
}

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
  const hour24 = Math.floor(normalized / 60);
  const min = normalized % 60;
  const isPm = hour24 >= 12;
  let hour12 = hour24 % 12;
  if (hour12 === 0) hour12 = 12;
  const hPadded = String(hour12).padStart(2, '0');
  const mPadded = String(min).padStart(2, '0');
  return `${hPadded}:${mPadded} ${isPm ? 'PM' : 'AM'}`;
}

// Helper to get Monday of the given date's week
function getMondayOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

// Generate calendar cells for a month (Mon to Sun)
function generateMonthDays(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  let startDayOfWeek = firstDay.getDay() - 1;
  if (startDayOfWeek === -1) startDayOfWeek = 6;

  const daysInMonth = lastDay.getDate();
  const days: { dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

  const prevMonthLastDay = new Date(year, month, 0).getDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const d = prevMonthLastDay - i;
    const prevDate = new Date(year, month - 1, d);
    days.push({
      dateStr: prevDate.toISOString().split('T')[0],
      dayNum: d,
      isCurrentMonth: false
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const curr = new Date(year, month, d);
    days.push({
      dateStr: curr.toISOString().split('T')[0],
      dayNum: d,
      isCurrentMonth: true
    });
  }

  const remaining = (7 - (days.length % 7)) % 7;
  for (let d = 1; d <= remaining; d++) {
    const nextDate = new Date(year, month + 1, d);
    days.push({
      dateStr: nextDate.toISOString().split('T')[0],
      dayNum: d,
      isCurrentMonth: false
    });
  }

  return days;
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

interface DragState {
  type: 'move' | 'resize-bottom';
  sourceDayIdx: number;
  intervalId: string;
  initialStartMin: number;
  initialEndMin: number;
  initialPointerY: number;
  initialPointerX: number;
  currentDayIdx: number;
  currentStartMin: number;
  currentEndMin: number;
}

export const InfluencerPricingSchedule: React.FC = () => {
  const {
    currentInfluencer,
    updateInfluencerAvailability,
    bookings,
    showToast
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
          { id: `int-${d.short}-1`, start: '09:00 AM', end: '01:00 PM' },
          { id: `int-${d.short}-2`, start: '02:00 PM', end: '06:00 PM' }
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

  // View Switcher: 'week' | 'month'
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');

  // Week Navigation State: Monday date of the visible week
  const [currentWeekMonday, setCurrentWeekMonday] = useState<Date>(() => getMondayOfWeek(new Date()));

  // Month Navigation State
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => new Date());

  // Collapsible Sections
  const [specificDatesOpen, setSpecificDatesOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  // Modals
  const [copyModalDayIndex, setCopyModalDayIndex] = useState<number | null>(null);
  const [copyTargetDays, setCopyTargetDays] = useState<number[]>([]);
  const [showCopyOverwriteConfirm, setShowCopyOverwriteConfirm] = useState(false);

  // Block Edit Popover / Modal State
  const [editingBlock, setEditingBlock] = useState<{
    dayIdx: number;
    interval: TimeIntervalItem;
  } | null>(null);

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

  // Drag and Drop State
  const [dragState, setDragState] = useState<DragState | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);

  // 7 Days of Current Visible Week
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(currentWeekMonday);
      d.setDate(currentWeekMonday.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      return {
        dateObj: d,
        dateStr,
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString('default', { month: 'short' }),
        dayName: ALL_DAYS[i].day,
        short: ALL_DAYS[i].short,
        isToday: dateStr === todayStr
      };
    });
  }, [currentWeekMonday, todayStr]);

  // Current Week Range Label
  const weekRangeLabel = useMemo(() => {
    const start = weekDays[0];
    const end = weekDays[6];
    return `${start.monthShort} ${start.dayNum} – ${end.monthShort} ${end.dayNum}, ${end.dateObj.getFullYear()}`;
  }, [weekDays]);

  // Influencer confirmed bookings
  const creatorBookings = useMemo(() => {
    return bookings.filter(b => b.influencerId === currentInfluencer.id);
  }, [bookings, currentInfluencer.id]);

  const getBookingsForDate = (dateStr: string) => {
    return creatorBookings.filter(b => b.scheduledDate === dateStr && b.bookingStatus !== 'cancelled' && b.bookingStatus !== 'rejected');
  };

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

  // Month days for Month View
  const monthDays = useMemo(() => {
    return generateMonthDays(currentMonthDate.getFullYear(), currentMonthDate.getMonth());
  }, [currentMonthDate]);

  // Modal ESC Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (copyModalDayIndex !== null) setCopyModalDayIndex(null);
        if (showAddOverrideModal) setShowAddOverrideModal(false);
        if (showClashConfirmModal) setShowClashConfirmModal(false);
        if (editingBlock !== null) setEditingBlock(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [copyModalDayIndex, showAddOverrideModal, showClashConfirmModal, editingBlock]);

  // ================= DRAG AND DROP / RESIZE LISTENERS =================
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = gridContainerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const colWidth = rect.width / 7;
      const pixelsPerMin = HOUR_ROW_HEIGHT / 60;

      const deltaY = e.clientY - dragState.initialPointerY;
      const rawDeltaMin = deltaY / pixelsPerMin;
      const snappedDeltaMin = Math.round(rawDeltaMin / 15) * 15;

      if (dragState.type === 'move') {
        const duration = dragState.initialEndMin - dragState.initialStartMin;
        const newStart = Math.max(GRID_START_MIN, Math.min(GRID_END_MIN - duration, dragState.initialStartMin + snappedDeltaMin));
        const newEnd = newStart + duration;

        const relX = e.clientX - rect.left;
        const targetDayIdx = Math.max(0, Math.min(6, Math.floor(relX / colWidth)));

        setDragState(prev => prev ? ({
          ...prev,
          currentStartMin: newStart,
          currentEndMin: newEnd,
          currentDayIdx: targetDayIdx
        }) : null);
      } else if (dragState.type === 'resize-bottom') {
        const newEnd = Math.max(dragState.initialStartMin + 15, Math.min(GRID_END_MIN, dragState.initialEndMin + snappedDeltaMin));
        setDragState(prev => prev ? ({
          ...prev,
          currentEndMin: newEnd
        }) : null);
      }
    };

    const handlePointerUp = () => {
      if (!dragState) return;

      const targetDay = dragState.currentDayIdx;
      const newStart = minutesToTime(dragState.currentStartMin);
      const newEnd = minutesToTime(dragState.currentEndMin);

      setWeeklySchedule(prev => {
        const updated = prev.map((day, dIdx) => {
          if (dIdx === dragState.sourceDayIdx) {
            return {
              ...day,
              intervals: day.intervals.filter(inv => inv.id !== dragState.intervalId)
            };
          }
          return day;
        });

        return updated.map((day, dIdx) => {
          if (dIdx === targetDay) {
            const nextIntervals = [
              ...day.intervals,
              { id: dragState.intervalId, start: newStart, end: newEnd }
            ].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

            return {
              ...day,
              enabled: true,
              intervals: nextIntervals
            };
          }
          return day;
        });
      });

      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState]);

  // Pointer Down Handlers
  const handleStartMove = (e: React.PointerEvent, dayIdx: number, inv: TimeIntervalItem) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const startMin = timeToMinutes(inv.start);
    const endMin = timeToMinutes(inv.end);

    setDragState({
      type: 'move',
      sourceDayIdx: dayIdx,
      intervalId: inv.id,
      initialStartMin: startMin,
      initialEndMin: endMin,
      initialPointerY: e.clientY,
      initialPointerX: e.clientX,
      currentDayIdx: dayIdx,
      currentStartMin: startMin,
      currentEndMin: endMin
    });
  };

  const handleStartResize = (e: React.PointerEvent, dayIdx: number, inv: TimeIntervalItem) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const startMin = timeToMinutes(inv.start);
    const endMin = timeToMinutes(inv.end);

    setDragState({
      type: 'resize-bottom',
      sourceDayIdx: dayIdx,
      intervalId: inv.id,
      initialStartMin: startMin,
      initialEndMin: endMin,
      initialPointerY: e.clientY,
      initialPointerX: e.clientX,
      currentDayIdx: dayIdx,
      currentStartMin: startMin,
      currentEndMin: endMin
    });
  };

  // Click on empty grid area to add a new slot
  const handleGridSlotClick = (dayIdx: number, e: React.MouseEvent<HTMLDivElement>) => {
    if (dragState) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const pixelsPerMin = HOUR_ROW_HEIGHT / 60;
    const rawMin = (clickY / pixelsPerMin) + GRID_START_MIN;
    const snappedStartMin = Math.round(rawMin / 15) * 15;
    const snappedEndMin = Math.min(GRID_END_MIN, snappedStartMin + 60);

    const newStart = minutesToTime(snappedStartMin);
    const newEnd = minutesToTime(snappedEndMin);

    const newId = `int-${ALL_DAYS[dayIdx].short}-${Date.now()}`;
    const newInterval: TimeIntervalItem = { id: newId, start: newStart, end: newEnd };

    setWeeklySchedule(prev => prev.map((day, idx) => {
      if (idx !== dayIdx) return day;
      return {
        ...day,
        enabled: true,
        intervals: [...day.intervals, newInterval].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start))
      };
    }));

    showToast(`Added availability slot on ${ALL_DAYS[dayIdx].day} (${newStart} – ${newEnd}).`);
  };

  // Toggle Day Availability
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

  // Delete Interval
  const handleDeleteInterval = (dayIdx: number, intervalId: string) => {
    setWeeklySchedule(prev => prev.map((day, idx) => {
      if (idx !== dayIdx) return day;
      const remaining = day.intervals.filter(inv => inv.id !== intervalId);
      return {
        ...day,
        enabled: remaining.length > 0,
        intervals: remaining
      };
    }));
    if (editingBlock?.interval.id === intervalId) setEditingBlock(null);
    showToast('Removed availability block.');
  };

  // Copy Schedule Handlers
  const handleOpenCopyModal = (dayIdx: number) => {
    setCopyModalDayIndex(dayIdx);
    setCopyTargetDays(ALL_DAYS.map((_, i) => i).filter(i => i !== dayIdx && i < 5));
    setShowCopyOverwriteConfirm(false);
  };

  const handleApplyCopySchedule = () => {
    if (copyModalDayIndex === null) return;
    const source = weeklySchedule[copyModalDayIndex];
    if (!source) return;

    const targetsWithExisting = copyTargetDays.some(idx => weeklySchedule[idx]?.intervals.length > 0);
    if (targetsWithExisting && !showCopyOverwriteConfirm) {
      setShowCopyOverwriteConfirm(true);
      return;
    }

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
    setShowCopyOverwriteConfirm(false);
  };

  // Specific Date Exception Handlers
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
    showToast(`Removed exception for ${dateStr}. Routine schedule restored.`);
  };

  // Reset & Save Actions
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
    // Validate intervals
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
      showToast('Weekly availability calendar saved successfully!');
    } catch {
      setIsSaving(false);
      showToast('Error saving availability schedule.');
    }
  };

  return (
    <div className="space-y-6 pb-28 max-w-7xl mx-auto font-sans text-slate-800">

      {/* ================= 2. CLEAN HEADER ================= */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Availability
          </h1>

          {/* Availability status badge toggle */}
          <button
            type="button"
            onClick={() => setIsTakingBookings(prev => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold cursor-pointer border transition-colors ${isTakingBookings
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100'
              : 'bg-amber-50 text-amber-700 border-amber-200/80 hover:bg-amber-100'
              }`}
            title="Click to pause or resume accepting bookings"
          >
            <span className={`w-2 h-2 rounded-full ${isTakingBookings ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{isTakingBookings ? 'Bookings Active' : 'Bookings Paused'}</span>
          </button>
        </div>

        {/* Action Buttons: Reset & Save Changes */}
        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {isDirty && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 animate-fadeIn">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>Unsaved changes</span>
            </span>
          )}

          <button
            type="button"
            onClick={handleReset}
            disabled={!isDirty || isSaving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/90 text-xs sm:text-sm font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
            title="Reset changes"
          >
            <RotateCcw className="w-4 h-4 text-slate-500" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#F97316] hover:bg-orange-600 active:scale-[0.98] text-white font-semibold text-xs sm:text-sm shadow-sm shadow-orange-500/25 transition-all cursor-pointer disabled:opacity-50"
            title="Save changes"
          >
            {isSaving ? (
              <>
                <Clock className="w-4 h-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Changes</span>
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
            <span>Your weekly availability calendar and booking rules are live on your profile.</span>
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

      {/* ================= 3. CALENDAR TOOLBAR ================= */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Left: Navigation and Date Range */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-50 rounded-xl border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={() => {
                if (viewMode === 'week') {
                  setCurrentWeekMonday(prev => new Date(prev.getTime() - 7 * 86400000));
                } else {
                  setCurrentMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
                }
              }}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 transition-colors cursor-pointer"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setCurrentWeekMonday(getMondayOfWeek(new Date()));
                setCurrentMonthDate(new Date());
              }}
              className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-white rounded-lg transition-colors cursor-pointer"
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => {
                if (viewMode === 'week') {
                  setCurrentWeekMonday(prev => new Date(prev.getTime() + 7 * 86400000));
                } else {
                  setCurrentMonthDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
                }
              }}
              className="p-1.5 rounded-lg hover:bg-white text-slate-600 transition-colors cursor-pointer"
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <span className="text-sm font-bold text-slate-900 px-2 min-w-[170px]">
            {viewMode === 'week' ? weekRangeLabel : currentMonthDate.toLocaleDateString('default', { month: 'long', year: 'numeric' })}
          </span>
        </div>

        {/* Right: View Switcher & Copy Schedule Action */}
        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          {/* Copy Schedule Action Button */}
          <button
            type="button"
            onClick={() => handleOpenCopyModal(0)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            title="Copy one day's schedule to other days"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            <span>Copy Schedule</span>
          </button>

          {/* View Switcher: Week vs Month */}
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'week' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${viewMode === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                }`}
            >
              Month
            </button>
          </div>
        </div>
      </div>

      {/* ================= 4. WEEKLY CALENDAR TIME GRID / MONTH VIEW ================= */}
      {viewMode === 'week' ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">

          {/* 7-Column Header */}
          <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-slate-200/80 bg-slate-50/70 select-none">
            {/* Top-left Timezone Corner */}
            <div className="p-3 border-r border-slate-200/80 flex items-center justify-center text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              IST
            </div>

            {/* 7 Day Columns Headers */}
            {weekDays.map((col, dayIdx) => {
              const daySchedule = weeklySchedule[dayIdx];
              const isEnabled = daySchedule?.enabled;

              return (
                <div
                  key={col.dateStr}
                  className={`p-3 border-r border-slate-200/80 last:border-r-0 transition-colors ${isEnabled ? 'bg-white' : 'bg-slate-50/60'
                    }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-bold truncate ${col.isToday ? 'text-[#F97316]' : 'text-slate-900'
                          }`}>
                          {col.short}
                        </span>
                        <span className={`text-xs font-bold px-1.5 py-0.2 rounded-md ${col.isToday ? 'bg-orange-500 text-white' : 'text-slate-500'
                          }`}>
                          {col.dayNum}
                        </span>
                      </div>
                      <span className={`text-[10px] block font-medium truncate ${isEnabled ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {isEnabled ? `${daySchedule.intervals.length} shift(s)` : 'Off'}
                      </span>
                    </div>

                    {/* Day Enable/Disable Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleDay(dayIdx)}
                      className={`w-7 h-4 flex items-center rounded-full p-0.5 cursor-pointer transition-colors duration-200 shrink-0 ${isEnabled ? 'bg-[#F97316]' : 'bg-slate-200'
                        }`}
                      title={isEnabled ? `Disable ${col.dayName}` : `Enable ${col.dayName}`}
                    >
                      <div className={`bg-white w-3 h-3 rounded-full shadow-xs transform transition-transform duration-200 ${isEnabled ? 'translate-x-3' : 'translate-x-0'
                        }`} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Time Grid with Drag-and-Drop Slots */}
          <div className="relative overflow-x-auto">
            <div
              className="grid grid-cols-[64px_repeat(7,1fr)] relative select-none"
              style={{ height: `${TOTAL_GRID_HEIGHT}px` }}
              ref={gridContainerRef}
            >

              {/* Left Column: Hourly Labels */}
              <div className="border-r border-slate-200/80 bg-slate-50/40 relative">
                {GRID_HOURS.map((hr, idx) => (
                  <div
                    key={hr}
                    className="absolute right-2 text-[10px] font-semibold text-slate-400 -translate-y-2 pointer-events-none"
                    style={{ top: `${idx * HOUR_ROW_HEIGHT}px` }}
                  >
                    {hr.replace(':00', '')}
                  </div>
                ))}
              </div>

              {/* 7 Interactive Day Columns */}
              {weekDays.map((col, dayIdx) => {
                const daySchedule = weeklySchedule[dayIdx];
                const isEnabled = daySchedule?.enabled;
                const intervals = daySchedule?.intervals || [];
                const dayBookings = getBookingsForDate(col.dateStr);

                return (
                  <div
                    key={col.dateStr}
                    onClick={(e) => isEnabled && handleGridSlotClick(dayIdx, e)}
                    className={`relative border-r border-slate-200/80 last:border-r-0 transition-colors ${isEnabled ? 'cursor-cell hover:bg-slate-50/20' : 'bg-slate-100/50 cursor-not-allowed'
                      }`}
                  >
                    {/* Horizontal Hour Dividing Lines */}
                    {GRID_HOURS.map((_, hIdx) => (
                      <div
                        key={hIdx}
                        className="absolute inset-x-0 border-b border-slate-100 pointer-events-none"
                        style={{ top: `${hIdx * HOUR_ROW_HEIGHT}px` }}
                      />
                    ))}

                    {/* Disabled Day Watermark Overlay */}
                    {!isEnabled && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="text-xs font-semibold text-slate-400 tracking-wider uppercase rotate-[-45deg] select-none opacity-40">
                          Unavailable
                        </span>
                      </div>
                    )}

                    {/* Booked Fan Calls Blocks (Blue Accent) */}
                    {dayBookings.map(b => {
                      const bStart = timeToMinutes(b.scheduledTime);
                      const bEnd = bStart + (b.durationMinutes || 30);
                      if (bEnd <= GRID_START_MIN || bStart >= GRID_END_MIN) return null;

                      const topPx = (bStart - GRID_START_MIN) * (HOUR_ROW_HEIGHT / 60);
                      const heightPx = Math.max(26, (bEnd - bStart) * (HOUR_ROW_HEIGHT / 60));

                      return (
                        <div
                          key={b.id}
                          className="absolute inset-x-1.5 rounded-xl bg-blue-50/95 border border-blue-300 text-blue-900 shadow-xs z-10 p-2 overflow-hidden flex flex-col justify-between"
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          title={`Confirmed Call: ${b.userName} (${b.scheduledTime})`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold text-blue-950 truncate">
                              {b.userName}
                            </span>
                            {b.callType === 'video' ? (
                              <Video className="w-3 h-3 text-blue-600 shrink-0" />
                            ) : (
                              <PhoneCall className="w-3 h-3 text-blue-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] font-semibold text-blue-700">
                            {b.scheduledTime} ({b.durationMinutes || 30}m)
                          </div>
                        </div>
                      );
                    })}

                    {/* Available Schedule Time Blocks (Orange Accent with Real Drag & Drop + Resize) */}
                    {isEnabled && intervals.map(inv => {
                      const isBeingDragged = dragState?.intervalId === inv.id;
                      const startMin = isBeingDragged ? dragState.currentStartMin : timeToMinutes(inv.start);
                      const endMin = isBeingDragged ? dragState.currentEndMin : timeToMinutes(inv.end);

                      if (isBeingDragged && dragState.currentDayIdx !== dayIdx) return null;

                      const topPx = (startMin - GRID_START_MIN) * (HOUR_ROW_HEIGHT / 60);
                      const heightPx = Math.max(30, (endMin - startMin) * (HOUR_ROW_HEIGHT / 60));

                      return (
                        <div
                          key={inv.id}
                          onPointerDown={(e) => handleStartMove(e, dayIdx, inv)}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingBlock({ dayIdx, interval: inv });
                          }}
                          className={`absolute inset-x-1.5 rounded-xl border transition-shadow cursor-grab active:cursor-grabbing flex flex-col justify-between p-2 select-none z-20 ${isBeingDragged
                            ? 'bg-orange-100/95 border-[#F97316] shadow-lg ring-2 ring-orange-500/20 opacity-90'
                            : 'bg-orange-50/90 hover:bg-orange-100/90 border-orange-300 text-orange-950 shadow-xs hover:border-[#F97316]'
                            }`}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                        >
                          {/* Top: Move Handle & Time Display */}
                          <div className="flex items-center justify-between gap-1 pointer-events-none">
                            <div className="flex items-center gap-1 min-w-0">
                              <GripHorizontal className="w-3 h-3 text-orange-400 shrink-0" />
                              <span className="text-[10px] font-bold text-orange-950 truncate">
                                {minutesToTime(startMin)} – {minutesToTime(endMin)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteInterval(dayIdx, inv.id);
                              }}
                              className="p-1 rounded-md hover:bg-rose-100 text-orange-400 hover:text-rose-600 pointer-events-auto transition-colors cursor-pointer"
                              title="Delete block"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Middle: Duration */}
                          <div className="text-[10px] font-medium text-orange-700/80 pointer-events-none">
                            {endMin - startMin} mins
                          </div>

                          {/* Bottom Resize Handle */}
                          <div
                            onPointerDown={(e) => handleStartResize(e, dayIdx, inv)}
                            className="absolute bottom-0 inset-x-0 h-2.5 cursor-ns-resize hover:bg-orange-400/30 flex items-center justify-center rounded-b-xl"
                            title="Drag to resize duration"
                          >
                            <div className="w-5 h-1 rounded-full bg-orange-400/70" />
                          </div>
                        </div>
                      );
                    })}

                  </div>
                );
              })}

            </div>
          </div>

        </div>
      ) : (
        /* ================= MONTH VIEW ================= */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-400 mb-1">
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
            <span>Sun</span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthDays.map(cell => {
              const dateObj = new Date(cell.dateStr + 'T00:00:00');
              let dayIdx = dateObj.getDay() - 1;
              if (dayIdx === -1) dayIdx = 6;
              const daySchedule = weeklySchedule[dayIdx];
              const isBlocked = blockedDates.includes(cell.dateStr) || customOverrides[cell.dateStr]?.isUnavailable;
              const hasOverride = customOverrides[cell.dateStr];
              const cellBookings = getBookingsForDate(cell.dateStr);

              return (
                <div
                  key={cell.dateStr}
                  className={`min-h-[72px] p-2 rounded-xl border flex flex-col justify-between transition-colors ${cell.dateStr === todayStr
                    ? 'border-[#F97316] bg-orange-50/20 shadow-2xs'
                    : cell.isCurrentMonth
                      ? 'border-slate-200/80 bg-white'
                      : 'border-slate-100 bg-slate-50/40 text-slate-400'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold ${cell.dateStr === todayStr ? 'w-5 h-5 rounded-full bg-[#F97316] text-white flex items-center justify-center' : ''
                      }`}>
                      {cell.dayNum}
                    </span>

                    {isBlocked ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" title="Blocked Date" />
                    ) : daySchedule?.enabled ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Standard Hours" />
                    ) : null}
                  </div>

                  <div className="text-[10px]">
                    {isBlocked ? (
                      <span className="font-semibold text-rose-600 block truncate">Blocked</span>
                    ) : cellBookings.length > 0 ? (
                      <span className="font-bold text-blue-700 bg-blue-50 px-1 py-0.5 rounded block truncate">
                        {cellBookings.length} call{cellBookings.length > 1 ? 's' : ''}
                      </span>
                    ) : hasOverride && !hasOverride.isUnavailable ? (
                      <span className="font-semibold text-emerald-600 block truncate">Extra hrs</span>
                    ) : daySchedule?.enabled ? (
                      <span className="font-medium text-slate-500 block truncate">
                        {daySchedule.intervals.length} shift(s)
                      </span>
                    ) : (
                      <span className="text-slate-400 block">Off</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= 7. SPECIFIC DATES (COLLAPSIBLE) ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all">

        {/* Collapsible Header */}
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
                  Specific Dates
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {allDateOverrides.length === 0 ? 'None' : `${allDateOverrides.length} exception${allDateOverrides.length > 1 ? 's' : ''}`}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Block particular dates or add extra availability outside your weekly schedule.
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

        {/* Collapsed / Expanded Content */}
        {specificDatesOpen && (
          <div className="p-5 border-t border-slate-100 space-y-3 bg-slate-50/30">
            {allDateOverrides.length === 0 ? (
              <div className="text-center py-6 bg-white rounded-xl border border-dashed border-slate-200 p-4 space-y-2">
                <p className="text-xs text-slate-500">
                  No date exceptions configured yet. Your standard weekly hours apply every week.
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
                              <span>Extra availability • {override.intervals?.[0] ? `${override.intervals[0].start} – ${override.intervals[0].end}` : override.note}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveOverride(override.date)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Remove exception"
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

      {/* ================= 8. BOOKING PREFERENCES (COLLAPSIBLE) ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all">

        {/* Collapsible Header */}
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
                  Booking Preferences
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {preferences.bufferMinutes}m buffer • {preferences.minNoticeHours}h notice
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Set minimum advance booking notice, timezone, and buffer time between calls.
              </p>
            </div>
          </div>

          <div className="p-1 rounded-lg text-slate-400">
            {preferencesOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>

        {/* Collapsed / Expanded Content */}
        {preferencesOpen && (
          <div className="p-5 border-t border-slate-100 bg-slate-50/30 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

              {/* Minimum Advance Booking Notice */}
              <div className="space-y-1.5 bg-white p-4 rounded-xl border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-900 block">
                  Minimum advance booking notice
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
                  Prevents unexpected short-notice bookings.
                </p>
              </div>

              {/* Buffer Between Calls */}
              <div className="space-y-1.5 bg-white p-4 rounded-xl border border-slate-200/80">
                <label className="text-xs font-semibold text-slate-900 block">
                  Buffer between calls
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
                  Cooldown period between consecutive client calls.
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
                  Times automatically convert to fans' local timezones.
                </p>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* ================= 9. STICKY FOOTER ACTION BAR ================= */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 p-4 shadow-lg lg:pl-76">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs">
            {isDirty ? (
              <span className="text-amber-700 font-semibold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                Unsaved changes made to your availability calendar
              </span>
            ) : (
              <span className="text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                All schedule changes are saved and synchronized
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleReset}
              disabled={!isDirty || isSaving}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={!isDirty || isSaving}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-sm ${isDirty
                ? 'bg-[#F97316] hover:bg-orange-600 active:scale-[0.98] text-white shadow-orange-500/25 cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
            >
              {isSaving ? (
                <>
                  <Clock className="w-4 h-4 animate-spin" />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* ================= MODAL: EDIT TIME BLOCK POPOVER ================= */}
      {editingBlock && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingBlock(null);
          }}
        >
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200/90 shadow-2xl ring-1 ring-slate-900/10 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Edit {ALL_DAYS[editingBlock.dayIdx].day} Slot
              </h3>
              <button
                type="button"
                onClick={() => setEditingBlock(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Start time
                </label>
                <select
                  value={editingBlock.interval.start}
                  onChange={e => {
                    const val = e.target.value;
                    setEditingBlock(prev => prev ? ({ ...prev, interval: { ...prev.interval, start: val } }) : null);
                    setWeeklySchedule(prev => prev.map((day, dIdx) => {
                      if (dIdx !== editingBlock.dayIdx) return day;
                      return {
                        ...day,
                        intervals: day.intervals.map(inv => inv.id === editingBlock.interval.id ? { ...inv, start: val } : inv)
                      };
                    }));
                  }}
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
                  value={editingBlock.interval.end}
                  onChange={e => {
                    const val = e.target.value;
                    setEditingBlock(prev => prev ? ({ ...prev, interval: { ...prev.interval, end: val } }) : null);
                    setWeeklySchedule(prev => prev.map((day, dIdx) => {
                      if (dIdx !== editingBlock.dayIdx) return day;
                      return {
                        ...day,
                        intervals: day.intervals.map(inv => inv.id === editingBlock.interval.id ? { ...inv, end: val } : inv)
                      };
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900 focus:outline-none focus:border-[#F97316]"
                >
                  {TIME_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleDeleteInterval(editingBlock.dayIdx, editingBlock.interval.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Slot</span>
              </button>

              <button
                type="button"
                onClick={() => setEditingBlock(null)}
                className="px-4 py-2 rounded-xl bg-[#F97316] hover:bg-orange-600 text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: COPY SCHEDULE ================= */}
      {copyModalDayIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCopyModalDayIndex(null);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-2xl ring-1 ring-slate-900/10 p-6 space-y-4">

            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-[#F97316]" />
                <h3 className="text-sm font-bold text-slate-900">
                  Copy {weeklySchedule[copyModalDayIndex]?.day}'s Schedule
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

            {/* Quick preset copy targets */}
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCopyTargetDays([0, 1, 2, 3, 4].filter(i => i !== copyModalDayIndex));
                  setShowCopyOverwriteConfirm(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 font-semibold text-slate-700 transition-colors"
              >
                Weekdays (Mon–Fri)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCopyTargetDays(ALL_DAYS.map((_, i) => i).filter(i => i !== copyModalDayIndex));
                  setShowCopyOverwriteConfirm(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 font-semibold text-slate-700 transition-colors"
              >
                All 7 Days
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
              <div className="text-xs font-semibold text-slate-700">
                Select target days:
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
                        setShowCopyOverwriteConfirm(false);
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

            {/* Confirmation warning before overwriting */}
            {showCopyOverwriteConfirm && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Overwrite existing schedules?</span>
                </div>
                <p>One or more selected days already have hours. Proceeding will overwrite them.</p>
              </div>
            )}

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
                {showCopyOverwriteConfirm ? 'Confirm Overwrite' : `Apply to ${copyTargetDays.length} days`}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ================= MODAL: ADD SPECIFIC DATE EXCEPTION ================= */}
      {showAddOverrideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddOverrideModal(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/90 shadow-2xl ring-1 ring-slate-900/10 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Add Date Exception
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
                Block date (Unavailable)
              </button>
              <button
                type="button"
                onClick={() => setOverrideType('extra_hours')}
                className={`flex-1 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${overrideType === 'extra_hours' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                  }`}
              >
                Add extra availability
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

            {overrideType === 'unavailable' ? (
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Reason for blocking date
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
                    placeholder="e.g. Studio Renovation"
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
                Save Exception
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: CLASH CONFIRMATION ================= */}
      {showClashConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent animate-fadeIn"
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
                  Confirmed Bookings Overlap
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
                Confirm Overwrite
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

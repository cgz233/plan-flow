"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { format, parseISO, subMonths, addMonths, startOfMonth, endOfMonth, getDay, getDate } from "date-fns";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  CirclePlay,
  Clock3,
  Edit3,
  Flame,
  History,
  ListChecks,
  Loader2,
  Minus,
  Plus,
  Pause,
  Play,
  RotateCcw,
  Save,
  BarChart3,
  Square,
  TimerReset,
  Trash2,
  Calendar as CalendarIcon,
} from "lucide-react";
import { createFocusSession, deleteFocusSession, getFocusOverview, getFocusSessionsByDate, updateFocusSession, getFocusMonthStats } from "@/app/actions/focus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type FocusMode = "pomodoro" | "stopwatch";
type FocusStatus = "completed" | "interrupted";
type TimerState = "idle" | "running" | "paused" | "review";

interface FocusTask {
  id: string;
  title: string;
  planDate: string;
  taskType: string;
  isCompleted: boolean;
  focusMinutes: number;
}

interface FocusSessionRecord {
  id: string;
  focusDate: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  plannedMinutes: number;
  mode: string;
  status: string;
  note: string | null;
  tasks: Array<{ id: string; title: string }>;
}

interface FocusMonthStat {
  date: string;
  minutes: number;
  count: number;
}

interface FocusOverview {
  summary: {
    todayMinutes: number;
    weekMinutes: number;
    todayCount: number;
    weekCount: number;
  };
  selectableTasks: FocusTask[];
  recentSessions: FocusSessionRecord[];
  monthStats: FocusMonthStat[];
}

interface FocusPanelProps {
  planId: string;
  onRefresh?: () => Promise<void>;
}

const FOCUS_EVENT = "planflow:start-focus";
const PRESET_MINUTES = [15, 25, 45, 60];
const MAX_FOCUS_MINUTES = 120;

interface PersistedFocusTimer {
  timerState: Exclude<TimerState, "idle">;
  mode: FocusMode;
  plannedMinutes: number;
  selectedTaskIds: string[];
  startedAt: string;
  endedAt?: string;
  runningStartedAtMs: number | null;
  baseElapsedSeconds: number;
  elapsedSeconds: number;
  reviewNote: string;
  reviewStatus: FocusStatus;
}

function formatDuration(minutes: number, hourLabel: string, minuteLabel: string) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}${minuteLabel}`;
  if (mins === 0) return `${hours}${hourLabel}`;
  return `${hours}${hourLabel} ${mins}${minuteLabel}`;
}

function formatTimer(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromDateTimeLocal(value: string) {
  return new Date(value).toISOString();
}

function getHeatLevel(minutes: number) {
  if (minutes <= 0) return 0;
  if (minutes < 25) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}

function MonthlyFocusStatsDialog({
  planId,
  open,
  onOpenChange,
  hourLabel,
  minuteLabel,
}: {
  planId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hourLabel: string;
  minuteLabel: string;
}) {
  const t = useTranslations("focus");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [stats, setStats] = useState<FocusMonthStat[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchStats = async (month: Date) => {
    setIsLoading(true);
    try {
      const year = month.getFullYear();
      const m = month.getMonth() + 1;
      const data = await getFocusMonthStats(planId, year, m);
      setStats(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    fetchStats(currentMonth);
  }, [planId, currentMonth, open]);

  const handlePrevMonth = () => setCurrentMonth((prev) => subMonths(prev, 1));
  const handleNextMonth = () => setCurrentMonth((prev) => addMonths(prev, 1));

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = getDate(monthEnd);
  const firstDayOfWeek = getDay(monthStart);

  const statMap = new Map(stats.map((item) => [item.date, item]));
  const cells = [
    ...Array.from({ length: firstDayOfWeek }, (_, index) => ({ key: `blank-${index}`, date: "", day: null as number | null, minutes: 0, count: 0, blank: true })),
    ...Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const date = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return {
        key: date,
        date,
        day,
        minutes: statMap.get(date)?.minutes || 0,
        count: statMap.get(date)?.count || 0,
        blank: false,
      };
    }),
  ];
  
  const totalMinutes = stats.reduce((sum, item) => sum + item.minutes, 0);
  const activeDays = stats.filter((item) => item.minutes > 0).length;
  const totalCount = stats.reduce((sum, item) => sum + item.count, 0);

  const monthYearLabel = format(currentMonth, "yyyy年MM月");
  const weekdays = [t("sun"), t("mon"), t("tue"), t("wed"), t("thu"), t("fri"), t("sat")];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("monthHeatmap")}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center justify-between mt-2">
          <Button variant="outline" size="icon" onClick={handlePrevMonth} className="h-8 w-8">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="font-semibold text-sm flex items-center gap-2">
            {monthYearLabel}
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
          </div>
          <Button variant="outline" size="icon" onClick={handleNextMonth} className="h-8 w-8">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className={`space-y-6 mt-4 transition-opacity duration-300 ${isLoading ? "opacity-50 pointer-events-none" : "opacity-100"}`}>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-accent/50 rounded-lg p-2">
              <div className="text-xl font-bold">{formatDuration(totalMinutes, hourLabel, minuteLabel)}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">总时长</div>
            </div>
            <div className="bg-accent/50 rounded-lg p-2">
              <div className="text-xl font-bold text-primary">{activeDays}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">专注天数</div>
            </div>
            <div className="bg-accent/50 rounded-lg p-2">
              <div className="text-xl font-bold text-green-600 dark:text-green-500">{totalCount}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">记录次数</div>
            </div>
          </div>

          <div className="flex justify-center">
            <div>
              <div className="grid grid-cols-7 gap-2 text-center mb-2">
                {weekdays.map((day, i) => (
                  <div key={`weekday-${i}`} className="w-10 text-[10px] font-medium text-muted-foreground">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {cells.map((cell) => {
                  const level = getHeatLevel(cell.minutes);
                  const isCurrentDay = !cell.blank && cell.date === format(new Date(), "yyyy-MM-dd");
                  
                  return (
                    <div
                      key={cell.key}
                      title={cell.blank ? undefined : `${cell.date} · ${formatDuration(cell.minutes, hourLabel, minuteLabel)}`}
                      className={cn(
                        "relative flex h-10 w-10 items-center justify-center rounded-md text-xs font-medium transition-colors cursor-default",
                        cell.blank && "bg-transparent",
                        !cell.blank && level === 0 && "bg-muted text-muted-foreground",
                        level === 1 && "bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300",
                        level === 2 && "bg-green-300 text-green-900 dark:bg-green-800/60 dark:text-green-100",
                        level === 3 && "bg-green-400 text-green-900 dark:bg-green-700/60 dark:text-green-100",
                        level === 4 && "bg-green-500 text-white dark:bg-green-600",
                        isCurrentDay && "ring-2 ring-primary ring-offset-1 ring-offset-background font-bold"
                      )}
                    >
                      {!cell.blank && cell.day}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 text-[10px] text-muted-foreground">
            <div className="flex items-center gap-1 mr-2">
              <div className="h-3 w-3 rounded-sm bg-muted" />
              <span>0m</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded-sm bg-green-100 dark:bg-green-950/40" />
              <span>&lt;30m</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded-sm bg-green-300 dark:bg-green-800/60" />
              <span>&lt;1h</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded-sm bg-green-400 dark:bg-green-700/60" />
              <span>&lt;2h</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded-sm bg-green-500 dark:bg-green-600" />
              <span>&gt;2h</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function FocusPanel({ planId, onRefresh }: FocusPanelProps) {
  const t = useTranslations("focus");
  const hourLabel = t("hoursShort");
  const minuteLabel = t("minutesShort");
  const panelRef = useRef<HTMLButtonElement>(null);
  const storageKey = `planflow:focus-timer:v1:${planId}`;
  const hasRestoredTimerRef = useRef(false);
  const autoSavingRef = useRef(false);
  const [overview, setOverview] = useState<FocusOverview | null>(null);
  const [isPending, startTransition] = useTransition();
  const [timerState, setTimerState] = useState<TimerState>("idle");
  const [mode, setMode] = useState<FocusMode>("pomodoro");
  const [plannedMinutes, setPlannedMinutes] = useState(25);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [baseElapsedSeconds, setBaseElapsedSeconds] = useState(0);
  const [runningStartedAtMs, setRunningStartedAtMs] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [endedAt, setEndedAt] = useState<Date | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewStatus, setReviewStatus] = useState<FocusStatus>("completed");
  const [editingRecord, setEditingRecord] = useState<FocusSessionRecord | null>(null);
  const [focusOpen, setFocusOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [promptTaskOpen, setPromptTaskOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDate, setHistoryDate] = useState<Date | undefined>(new Date());
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [dateSessions, setDateSessions] = useState<FocusSessionRecord[] | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<string | null>(null);
  const [editTaskIds, setEditTaskIds] = useState<string[]>([]);
  const [editStartedAt, setEditStartedAt] = useState("");
  const [editEndedAt, setEditEndedAt] = useState("");
  const [editDuration, setEditDuration] = useState(25);
  const [editPlanned, setEditPlanned] = useState(25);
  const [editStatus, setEditStatus] = useState<FocusStatus>("completed");
  const [editNote, setEditNote] = useState("");

  const refreshOverview = useCallback(() => {
    startTransition(async () => {
      try {
        const data = await getFocusOverview(planId);
        setOverview(data);
      } catch {
        toast.error(t("loadFailed"));
      }
    });
  }, [planId, t]);

  useEffect(() => {
    refreshOverview();
  }, [refreshOverview]);

  const clearPersistedTimer = useCallback(() => {
    window.localStorage.removeItem(storageKey);
  }, [storageKey]);

  const autoSaveCompletedSession = useCallback(async (
    sessionStartedAt: Date,
    elapsedForSave: number,
    taskIdsForSave = selectedTaskIds,
    plannedMinutesForSave = plannedMinutes,
    modeForSave = mode
  ) => {
    if (autoSavingRef.current) return;
    autoSavingRef.current = true;
    clearPersistedTimer();

    try {
      await createFocusSession({
        planId,
        taskIds: taskIdsForSave,
        startedAt: sessionStartedAt.toISOString(),
        endedAt: new Date().toISOString(),
        durationMinutes: Math.max(1, Math.ceil(elapsedForSave / 60)),
        plannedMinutes: plannedMinutesForSave,
        mode: modeForSave,
        status: "completed",
      });
      toast.success(t("autoSaved"));
      setTimerState("idle");
      setStartedAt(null);
      setEndedAt(null);
      setElapsedSeconds(0);
      setBaseElapsedSeconds(0);
      setRunningStartedAtMs(null);
      setReviewNote("");
      setReviewStatus("completed");
      autoSavingRef.current = false;
      refreshOverview();
      await onRefresh?.();
    } catch {
      autoSavingRef.current = false;
      toast.error(t("saveFailed"));
    }
  }, [clearPersistedTimer, mode, onRefresh, planId, plannedMinutes, refreshOverview, selectedTaskIds, t]);

  useEffect(() => {
    const handleStartFocus = (event: Event) => {
      const taskId = (event as CustomEvent<{ taskId?: string }>).detail?.taskId;
      if (!taskId) return;
      setSelectedTaskIds((current) => Array.from(new Set([taskId, ...current])));
      setFocusOpen(true);
    };

    window.addEventListener(FOCUS_EVENT, handleStartFocus);
    return () => window.removeEventListener(FOCUS_EVENT, handleStartFocus);
  }, []);

  useEffect(() => {
    if (timerState !== "running" || runningStartedAtMs === null) return;

    const interval = window.setInterval(() => {
      setElapsedSeconds(baseElapsedSeconds + Math.floor((Date.now() - runningStartedAtMs) / 1000));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [baseElapsedSeconds, runningStartedAtMs, timerState]);

  useEffect(() => {
    if (timerState !== "running" || mode !== "pomodoro") return;
    if (elapsedSeconds < plannedMinutes * 60) return;
    if (!startedAt) return;

    autoSaveCompletedSession(startedAt, plannedMinutes * 60);
  }, [autoSaveCompletedSession, elapsedSeconds, mode, plannedMinutes, startedAt, timerState]);

  useEffect(() => {
    if (hasRestoredTimerRef.current) return;
    hasRestoredTimerRef.current = true;

    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return;

    try {
      const persisted = JSON.parse(raw) as PersistedFocusTimer;
      const persistedStartedAt = new Date(persisted.startedAt);
      const isRunning = persisted.timerState === "running";
      const restoredElapsed = isRunning && persisted.runningStartedAtMs
        ? persisted.baseElapsedSeconds + Math.floor((Date.now() - persisted.runningStartedAtMs) / 1000)
        : persisted.elapsedSeconds;

      setMode(persisted.mode);
      setPlannedMinutes(Math.min(MAX_FOCUS_MINUTES, Math.max(1, persisted.plannedMinutes)));
      setSelectedTaskIds(persisted.selectedTaskIds || []);
      setStartedAt(persistedStartedAt);
      if (persisted.endedAt) setEndedAt(new Date(persisted.endedAt));
      setElapsedSeconds(restoredElapsed);
      setBaseElapsedSeconds(isRunning ? persisted.baseElapsedSeconds : restoredElapsed);
      setRunningStartedAtMs(isRunning ? persisted.runningStartedAtMs : null);
      setReviewNote(persisted.reviewNote || "");
      setReviewStatus(persisted.reviewStatus || "completed");

      if (persisted.mode === "pomodoro" && restoredElapsed >= persisted.plannedMinutes * 60) {
        setTimerState("running");
        autoSaveCompletedSession(
          persistedStartedAt,
          persisted.plannedMinutes * 60,
          persisted.selectedTaskIds || [],
          persisted.plannedMinutes,
          persisted.mode
        );
      } else {
        setTimerState(persisted.timerState);
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }, [autoSaveCompletedSession, storageKey]);

  useEffect(() => {
    if (!hasRestoredTimerRef.current) return;

    if (timerState === "idle" || !startedAt) {
      window.localStorage.removeItem(storageKey);
      return;
    }

    const persisted: PersistedFocusTimer = {
      timerState,
      mode,
      plannedMinutes,
      selectedTaskIds,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt ? endedAt.toISOString() : undefined,
      runningStartedAtMs,
      baseElapsedSeconds,
      elapsedSeconds,
      reviewNote,
      reviewStatus,
    };

    window.localStorage.setItem(storageKey, JSON.stringify(persisted));
  }, [
    baseElapsedSeconds,
    elapsedSeconds,
    mode,
    plannedMinutes,
    reviewNote,
    reviewStatus,
    runningStartedAtMs,
    selectedTaskIds,
    startedAt,
    storageKey,
    timerState,
  ]);

  useEffect(() => {
    if (!historyDate || !historyOpen) {
      setDateSessions(null);
      return;
    }

    let isCancelled = false;
    startTransition(async () => {
      try {
        const dateStr = format(historyDate, "yyyy-MM-dd");
        const result = await getFocusSessionsByDate(planId, dateStr, { limit: 50 });
        if (!isCancelled) {
          setDateSessions(result.sessions);
        }
      } catch {
        if (!isCancelled) toast.error(t("loadFailed"));
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [historyDate, historyOpen, planId, t]);

  const selectedTasks = useMemo(() => {
    const tasks = overview?.selectableTasks || [];
    const taskMap = new Map(tasks.map((task) => [task.id, task]));
    return selectedTaskIds.map((id) => taskMap.get(id)).filter(Boolean) as FocusTask[];
  }, [overview?.selectableTasks, selectedTaskIds]);

  const remainingSeconds = Math.max(0, plannedMinutes * 60 - elapsedSeconds);
  const displaySeconds = mode === "pomodoro" ? remainingSeconds : elapsedSeconds;
  const progressPercent = mode === "pomodoro"
    ? Math.min(100, (elapsedSeconds / (plannedMinutes * 60)) * 100)
    : Math.min(100, (elapsedSeconds / (60 * 60)) * 100);
  const reviewMinutes = Math.max(1, Math.ceil(elapsedSeconds / 60));

  const toggleTask = (taskId: string) => {
    setSelectedTaskIds((current) =>
      current.includes(taskId)
        ? current.filter((id) => id !== taskId)
        : [...current, taskId]
    );
  };

  const getCurrentElapsedSeconds = useCallback(() => {
    if (timerState === "running" && runningStartedAtMs !== null) {
      return baseElapsedSeconds + Math.floor((Date.now() - runningStartedAtMs) / 1000);
    }

    return elapsedSeconds;
  }, [baseElapsedSeconds, elapsedSeconds, runningStartedAtMs, timerState]);

  const handleStartRequest = () => {
    const tasks = overview?.selectableTasks || [];
    if (selectedTaskIds.length === 0 && tasks.length > 0) {
      setPromptTaskOpen(true);
    } else {
      startTimer();
    }
  };

  const startTimer = () => {
    const now = Date.now();
    setStartedAt(new Date(now));
    setEndedAt(null);
    setElapsedSeconds(0);
    setBaseElapsedSeconds(0);
    setRunningStartedAtMs(now);
    setReviewNote("");
    setReviewStatus("completed");
    setTimerState("running");
  };

  const pauseTimer = () => {
    const currentElapsed = getCurrentElapsedSeconds();
    setElapsedSeconds(currentElapsed);
    setBaseElapsedSeconds(currentElapsed);
    setRunningStartedAtMs(null);
    setTimerState("paused");
  };

  const resumeTimer = () => {
    setBaseElapsedSeconds(elapsedSeconds);
    setRunningStartedAtMs(Date.now());
    setTimerState("running");
  };

  const finishTimer = (status: FocusStatus) => {
    const currentElapsed = getCurrentElapsedSeconds();
    if (currentElapsed <= 0) return;

    if (currentElapsed < 60) {
      toast.info(t("timeTooShort", { defaultValue: "专注时间短于1分钟，不予记录" }));
      resetTimer();
      return;
    }

    setElapsedSeconds(currentElapsed);
    setBaseElapsedSeconds(currentElapsed);
    setRunningStartedAtMs(null);
    setEndedAt(new Date());
    setReviewStatus(status);
    setTimerState("review");
  };

  const resetTimer = () => {
    setTimerState("idle");
    setStartedAt(null);
    setEndedAt(null);
    setElapsedSeconds(0);
    setBaseElapsedSeconds(0);
    setRunningStartedAtMs(null);
    setReviewNote("");
    setReviewStatus("completed");
    clearPersistedTimer();
  };

  const saveSession = async () => {
    if (!startedAt) return;
    const end = endedAt || new Date();
    const minutesToSave = Math.max(1, Math.ceil(elapsedSeconds / 60));
    clearPersistedTimer();

    startTransition(async () => {
      try {
        await createFocusSession({
          planId,
          taskIds: selectedTaskIds,
          startedAt: startedAt.toISOString(),
          endedAt: end.toISOString(),
          durationMinutes: minutesToSave,
          plannedMinutes,
          mode,
          status: reviewStatus,
          note: reviewNote || undefined,
        });
        toast.success(t("saved"));
        resetTimer();
        refreshOverview();
        await onRefresh?.();
      } catch {
        toast.error(t("saveFailed"));
      }
    });
  };

  const openEditRecord = (record: FocusSessionRecord) => {
    setEditingRecord(record);
    setEditTaskIds(record.tasks.map((task) => task.id));
    setEditStartedAt(toDateTimeLocal(record.startedAt));
    setEditEndedAt(toDateTimeLocal(record.endedAt));
    setEditDuration(record.durationMinutes);
    setEditPlanned(record.plannedMinutes);
    setEditStatus(record.status === "interrupted" ? "interrupted" : "completed");
    setEditNote(record.note || "");
  };

  const saveEditedRecord = async () => {
    if (!editingRecord) return;

    startTransition(async () => {
      try {
        await updateFocusSession(editingRecord.id, {
          taskIds: editTaskIds,
          startedAt: fromDateTimeLocal(editStartedAt),
          endedAt: fromDateTimeLocal(editEndedAt),
          durationMinutes: editDuration,
          plannedMinutes: editPlanned,
          mode: editingRecord.mode === "stopwatch" ? "stopwatch" : "pomodoro",
          status: editStatus,
          note: editNote || undefined,
        });
        toast.success(t("updated"));
        setEditingRecord(null);
        refreshOverview();
        await onRefresh?.();
      } catch {
        toast.error(t("saveFailed"));
      }
    });
  };

  const handleDeleteRecord = async (sessionId: string) => {
    try {
      await deleteFocusSession(sessionId);
      toast.success(t("recordDeleted"));
      
      if (historyDate && dateSessions) {
        setDateSessions(dateSessions.filter((s) => s.id !== sessionId));
      }
      refreshOverview();
      await onRefresh?.();
      
      if (editingRecord?.id === sessionId) {
        setEditingRecord(null);
      }
    } catch {
      toast.error(t("deleteFailed"));
    } finally {
      setRecordToDelete(null);
    }
  };

  const displaySessions = dateSessions || [];
  const totalHistoryPages = Math.max(1, Math.ceil(displaySessions.length / 5));
  const paginatedSessions = displaySessions.slice((historyPage - 1) * 5, historyPage * 5);
  const hasHistory = paginatedSessions.length > 0;

  const taskList = overview?.selectableTasks || [];
  const activeTaskLabel = selectedTasks.length > 0
    ? selectedTasks.map((task) => task.title).join(" / ")
    : t("noRelatedTask");
  const timerLabel = formatTimer(displaySeconds);
  const timerSizeClass = timerLabel.length > 7
    ? "text-4xl sm:text-5xl"
    : timerLabel.length > 5
      ? "text-5xl sm:text-6xl"
      : "text-6xl sm:text-7xl";

  return (
    <>
      <Button
        ref={panelRef}
        type="button"
        data-day-header-action="true"
        variant="outline"
        size="sm"
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          setFocusOpen(true);
        }}
        className={cn(
          "h-7 gap-1 rounded-full px-2.5 text-xs font-semibold shadow-none transition-all",
          timerState === "idle"
            ? "border-border/70 bg-background/70 text-muted-foreground hover:bg-muted hover:text-foreground"
            : "border-border/70 bg-background text-foreground hover:bg-muted shadow-[0_1px_3px_rgba(0,0,0,0.02)]"
        )}
      >
        {timerState === "idle" ? (
          <TimerReset className="h-3.5 w-3.5" />
        ) : (
          <span className="flex h-2.5 w-2.5 items-center justify-center">
            {timerState === "running" ? (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            ) : (
              <span className="h-2 w-2 rounded-full bg-amber-500" />
            )}
          </span>
        )}
        <span className="hidden sm:inline tabular-nums tracking-tight">
          {timerState === "idle" ? t("pomodoro") : timerLabel}
        </span>
        <span className="sm:hidden tabular-nums tracking-tight">
          {timerState === "idle" ? t("pomodoro") : timerLabel}
        </span>
      </Button>

      <Dialog open={focusOpen} onOpenChange={setFocusOpen}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-2rem)] overflow-y-auto border-0 p-0 sm:max-w-[44rem]">
          <DialogHeader className="sr-only">
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("relatedTasksDesc")}</DialogDescription>
          </DialogHeader>
          <div className="bg-background p-6 sm:p-8">
            <div className="mb-8 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(14.5rem,auto)] md:items-end">
              <div className="min-w-0">
                <div className="mb-8 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <TimerReset className="h-4 w-4 text-primary" />
                  {t("title")}
                </div>
                <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
                  <p className={cn("font-mono font-semibold leading-none tracking-normal", timerSizeClass)}>
                    {timerLabel}
                  </p>
                  <Badge
                    variant={timerState === "running" ? "default" : "secondary"}
                    className="mb-1 h-6 shrink-0 px-2 text-xs sm:mb-2"
                  >
                    {t(timerState)}
                  </Badge>
                </div>
              </div>
              <div className="hidden grid-cols-2 gap-2 sm:grid md:self-end md:justify-self-end">
                <div className="min-w-[7rem] rounded-lg border bg-muted/35 px-3 py-2">
                  <p className="text-xs text-muted-foreground">{t("today")}</p>
                  <p className="mt-1 whitespace-nowrap text-lg font-semibold">{formatDuration(overview?.summary.todayMinutes || 0, hourLabel, minuteLabel)}</p>
                </div>
                <div className="min-w-[7rem] rounded-lg border bg-muted/35 px-3 py-2">
                  <p className="text-xs text-muted-foreground">{t("week")}</p>
                  <p className="mt-1 whitespace-nowrap text-lg font-semibold">{formatDuration(overview?.summary.weekMinutes || 0, hourLabel, minuteLabel)}</p>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border bg-muted/40 p-1">
                  <button
                    type="button"
                    onClick={() => setMode("pomodoro")}
                    disabled={timerState !== "idle"}
                    className={cn(
                      "inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors disabled:opacity-60",
                      mode === "pomodoro" && "bg-background text-foreground shadow-sm"
                    )}
                  >
                    <Clock3 className="mr-1.5 h-4 w-4" />
                    {t("pomodoro")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("stopwatch")}
                    disabled={timerState !== "idle"}
                    className={cn(
                      "inline-flex h-9 items-center rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors disabled:opacity-60",
                      mode === "stopwatch" && "bg-background text-foreground shadow-sm"
                    )}
                  >
                    <Flame className="mr-1.5 h-4 w-4" />
                    {t("stopwatch")}
                  </button>
                </div>

                <Button variant="outline" className="h-11 rounded-lg" onClick={() => setTasksOpen(true)}>
                  <ListChecks className="mr-1.5 h-4 w-4" />
                  {t("relatedTasks")}
                  {selectedTasks.length > 0 && (
                    <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-[10px]">{selectedTasks.length}</Badge>
                  )}
                </Button>
                <Button variant="outline" size="icon" className="h-11 w-11 rounded-lg" onClick={() => setStatsOpen(true)} aria-label={t("monthHeatmap")}>
                  <BarChart3 className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" className="h-11 w-11 rounded-lg" onClick={() => setHistoryOpen(true)} aria-label={t("recent")}>
                  <History className="h-4 w-4" />
                </Button>
              </div>

              {mode === "pomodoro" && (
                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <span className="text-sm font-medium text-foreground">
                    {t("focusLength")}
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex rounded-md border bg-muted/30 p-1">
                      {PRESET_MINUTES.map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          disabled={timerState !== "idle"}
                          onClick={() => setPlannedMinutes(minutes)}
                          className={cn(
                            "h-8 rounded px-3 text-sm font-medium transition-colors disabled:opacity-60",
                            plannedMinutes === minutes
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground"
                          )}
                        >
                          {minutes}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center ml-1 rounded-md border bg-muted/30 p-1">
                      <button
                        type="button"
                        disabled={timerState !== "idle" || plannedMinutes <= 1}
                        onClick={() => setPlannedMinutes(Math.max(1, plannedMinutes - 1))}
                        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground hover:shadow-sm disabled:opacity-50"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <Input
                        id="focus-custom-minutes"
                        type="number"
                        min={1}
                        max={MAX_FOCUS_MINUTES}
                        value={plannedMinutes}
                        disabled={timerState !== "idle"}
                        onChange={(event) => {
                          const nextValue = Math.min(MAX_FOCUS_MINUTES, Math.max(1, Number(event.target.value) || 1));
                          setPlannedMinutes(nextValue);
                        }}
                        className="h-8 w-12 border-0 bg-transparent px-0 text-center font-mono text-sm focus-visible:ring-0 focus-visible:ring-offset-0 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        disabled={timerState !== "idle" || plannedMinutes >= MAX_FOCUS_MINUTES}
                        onClick={() => setPlannedMinutes(Math.min(MAX_FOCUS_MINUTES, plannedMinutes + 1))}
                        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground hover:shadow-sm disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-medium text-muted-foreground ml-1.5">{t("minutesUnit")}</span>
                  </div>
                </div>
              )}

              {selectedTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTasksOpen(true)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border bg-muted/20 px-4 py-3 text-left transition-colors hover:bg-muted/35"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{t("selectedTasks")}</span>
                    <span className="block truncate text-sm text-muted-foreground">{activeTaskLabel}</span>
                  </span>
                  <Edit3 className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              )}

              {timerState === "review" && (
                <div className="rounded-lg border bg-background/80 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{t("reviewTitle", { minutes: reviewMinutes })}</p>
                      <p className="text-sm text-muted-foreground">{t("reviewDesc")}</p>
                    </div>
                    <div className="flex rounded-md border bg-muted p-1">
                      {(["completed", "interrupted"] as FocusStatus[]).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setReviewStatus(status)}
                          className={cn(
                            "h-7 rounded px-2 text-xs font-medium text-muted-foreground transition-colors",
                            reviewStatus === status && "bg-background text-foreground shadow-sm"
                          )}
                        >
                          {t(status)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    value={reviewNote}
                    onChange={(event) => setReviewNote(event.target.value)}
                    placeholder={t("notePlaceholder")}
                    className="min-h-[72px] resize-none bg-background"
                  />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {timerState === "idle" && (
                  <Button onClick={handleStartRequest} className="h-11 rounded-lg px-5">
                    <Play className="mr-1.5 h-4 w-4" />
                    {t("start")}
                  </Button>
                )}
                {timerState === "running" && (
                  <>
                    <Button variant="outline" onClick={pauseTimer} className="h-11 rounded-lg">
                      <Pause className="mr-1.5 h-4 w-4" />
                      {t("pause")}
                    </Button>
                    <Button variant="secondary" onClick={() => finishTimer("interrupted")} className="h-11 rounded-lg">
                      <Square className="mr-1.5 h-4 w-4" />
                      {t("finish")}
                    </Button>
                  </>
                )}
                {timerState === "paused" && (
                  <>
                    <Button onClick={resumeTimer} className="h-11 rounded-lg">
                      <CirclePlay className="mr-1.5 h-4 w-4" />
                      {t("resume")}
                    </Button>
                    <Button variant="secondary" onClick={() => finishTimer("interrupted")} className="h-11 rounded-lg">
                      <Square className="mr-1.5 h-4 w-4" />
                      {t("finish")}
                    </Button>
                  </>
                )}
                {timerState === "review" && (
                  <>
                    <Button variant="outline" onClick={resetTimer} className="h-11 rounded-lg">
                      <RotateCcw className="mr-1.5 h-4 w-4" />
                      {t("discard")}
                    </Button>
                    <Button onClick={saveSession} disabled={isPending} className="h-11 rounded-lg">
                      {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
                      {t("save")}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={promptTaskOpen} onOpenChange={setPromptTaskOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("noTasksSelected")}</AlertDialogTitle>
            <AlertDialogDescription>{t("noTasksSelectedDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => startTimer()}>
              {t("startDirectly")}
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setPromptTaskOpen(false);
              setTasksOpen(true);
            }}>
              {t("selectTasks")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={tasksOpen} onOpenChange={setTasksOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("relatedTasks")}</DialogTitle>
            <DialogDescription>{t("relatedTasksDesc")}</DialogDescription>
          </DialogHeader>
          <div>
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{t("selectedTasks")}</p>
                <p className="text-sm text-muted-foreground">
                  {selectedTasks.length > 0 ? activeTaskLabel : t("noRelatedTask")}
                </p>
              </div>
              {isPending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </div>

            <div className="space-y-2">
              {taskList.map((task) => {
                const selected = selectedTaskIds.includes(task.id);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:bg-accent",
                      selected && "border-primary bg-primary/5"
                    )}
                  >
                    <span className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30"
                    )}>
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{task.title}</span>
                      <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{task.taskType === "longterm" ? t("longterm") : task.planDate}</span>
                        {task.focusMinutes > 0 && <span>{formatDuration(task.focusMinutes, hourLabel, minuteLabel)}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <MonthlyFocusStatsDialog
        planId={planId}
        open={statsOpen}
        onOpenChange={setStatsOpen}
        hourLabel={hourLabel}
        minuteLabel={minuteLabel}
      />

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <div className="flex items-start justify-between pr-6">
              <div>
                <DialogTitle>{t("recent")}</DialogTitle>
                <DialogDescription>{t("recentDesc")}</DialogDescription>
              </div>
              <div className="flex items-center gap-2">
                <Popover open={datePopoverOpen} onOpenChange={setDatePopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 justify-start text-left font-normal text-xs px-2"
                    >
                      <CalendarIcon className="mr-2 h-3 w-3" />
                      {historyDate ? format(historyDate, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd")}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="single"
                      selected={historyDate}
                      onSelect={(date) => {
                        if (date) {
                          setHistoryDate(date);
                          setHistoryPage(1);
                          setDatePopoverOpen(false);
                        }
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </DialogHeader>
          {hasHistory ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {paginatedSessions.map((record) => (
                  <div key={record.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                      {record.status === "completed" ? (
                        <CirclePlay className="h-4 w-4 text-primary" />
                      ) : (
                        <CirclePause className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                        {formatDuration(record.durationMinutes, hourLabel, minuteLabel)} · {format(parseISO(record.startedAt), "MM-dd HH:mm")}
                        {record.mode && (
                          <span className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-normal leading-none text-muted-foreground bg-muted/30">
                            {record.mode === "pomodoro" ? t("pomodoro") : t("stopwatch")}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground mt-0.5">
                        {record.tasks.length > 0 ? record.tasks.map((task) => task.title).join(" / ") : t("noRelatedTask")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditRecord(record)}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setRecordToDelete(record.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {totalHistoryPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => p - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs text-muted-foreground font-medium w-12 text-center">
                    {historyPage} / {totalHistoryPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={historyPage >= totalHistoryPages}
                    onClick={() => setHistoryPage((p) => p + 1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {t("noRecords")}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!recordToDelete} onOpenChange={(open) => !open && setRecordToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteRecordConfirm")}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel", { defaultValue: "Cancel" })}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => recordToDelete && handleDeleteRecord(recordToDelete)}>
              {t("delete", { defaultValue: "Delete" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!editingRecord} onOpenChange={(open) => !open && setEditingRecord(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("editRecord")}</DialogTitle>
            <DialogDescription>{t("editRecordDesc")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="focus-start">{t("startTime")}</Label>
              <Input id="focus-start" type="datetime-local" value={editStartedAt} onChange={(event) => setEditStartedAt(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="focus-end">{t("endTime")}</Label>
              <Input id="focus-end" type="datetime-local" value={editEndedAt} onChange={(event) => setEditEndedAt(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="focus-duration">{t("durationMinutes")}</Label>
              <Input id="focus-duration" type="number" min={1} max={1440} value={editDuration} onChange={(event) => setEditDuration(Number(event.target.value) || 1)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="focus-planned">{t("plannedMinutes")}</Label>
              <Input id="focus-planned" type="number" min={1} max={240} value={editPlanned} onChange={(event) => setEditPlanned(Number(event.target.value) || 1)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("status")}</Label>
            <div className="flex rounded-md border bg-muted p-1">
              {(["completed", "interrupted"] as FocusStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setEditStatus(status)}
                  className={cn(
                    "h-8 flex-1 rounded text-sm font-medium text-muted-foreground transition-colors",
                    editStatus === status && "bg-background text-foreground shadow-sm"
                  )}
                >
                  {t(status)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("relatedTasks")}</Label>
            <div className="grid max-h-48 gap-2 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
              {taskList.map((task) => {
                const selected = editTaskIds.includes(task.id);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setEditTaskIds((current) =>
                        current.includes(task.id)
                          ? current.filter((id) => id !== task.id)
                          : [...current, task.id]
                      );
                    }}
                    className={cn(
                      "flex min-w-0 items-center gap-2 rounded-md border px-2 py-2 text-left text-sm transition-colors hover:bg-accent",
                      selected && "border-primary bg-primary/5"
                    )}
                  >
                    <span className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30"
                    )}>
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <span className="truncate">{task.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="focus-note">{t("note")}</Label>
            <Textarea id="focus-note" value={editNote} onChange={(event) => setEditNote(event.target.value)} className="resize-none" />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingRecord(null)}>{t("cancel")}</Button>
            <Button onClick={saveEditedRecord} disabled={isPending}>
              {isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function startFocusForTask(taskId: string) {
  window.dispatchEvent(new CustomEvent(FOCUS_EVENT, { detail: { taskId } }));
}

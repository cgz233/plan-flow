"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { getMonthlyStats, getTasksByDateRange } from "@/app/actions/plans";
import {
  format,
  subMonths,
  addMonths,
  startOfMonth,
  endOfMonth,
  getDay,
  getDate,
  isToday,
} from "date-fns";

interface MonthlyStatsDialogProps {
  planId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface DayStat {
  date: string;
  totalTasks: number;
  completedTasks: number;
  totalProgress: number;
}

export function MonthlyStatsDialog({ planId, open, onOpenChange }: MonthlyStatsDialogProps) {
  const tPlan = useTranslations("plan");
  
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [stats, setStats] = useState<DayStat[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedDayTasks, setSelectedDayTasks] = useState<any[]>([]);
  const [selectedDayCompletions, setSelectedDayCompletions] = useState<any>({});
  const [isLoadingDay, setIsLoadingDay] = useState(false);

  const fetchStats = async (month: Date) => {
    setIsLoading(true);
    try {
      const year = month.getFullYear();
      const m = month.getMonth() + 1;
      const data = await getMonthlyStats(planId, year, m);
      if (data) {
        setStats(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    fetchStats(currentMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, currentMonth, open]);

  const handlePrevMonth = () => {
    setSelectedDate(null);
    setCurrentMonth((prev) => subMonths(prev, 1));
  };
  const handleNextMonth = () => {
    setSelectedDate(null);
    setCurrentMonth((prev) => addMonths(prev, 1));
  };

  const loadDayTasks = async (dateStr: string) => {
    setSelectedDate(dateStr);
    setIsLoadingDay(true);
    try {
      const data = await getTasksByDateRange(planId, dateStr, dateStr);
      if (data && data.groups.length > 0) {
        setSelectedDayTasks(data.groups[0].tasks);
        setSelectedDayCompletions(data.longtermCompletionsMap);
      } else {
        setSelectedDayTasks([]);
        setSelectedDayCompletions({});
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingDay(false);
    }
  };

  // Calendar logic
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = getDate(monthEnd);
  const firstDayOfWeek = getDay(monthStart);

  const blanks = Array.from({ length: firstDayOfWeek }).map((_, i) => i);
  const days = Array.from({ length: daysInMonth }).map((_, i) => i + 1);

  const statsMap = new Map<number, DayStat>();
  stats.forEach((s) => {
    if (!s.date) return;
    const day = parseInt(s.date.split("-")[2], 10);
    statsMap.set(day, s);
  });

  const getHeatmapColor = (stat?: DayStat) => {
    if (!stat || stat.totalTasks === 0) return "bg-muted/30 border-transparent text-foreground/70 hover:bg-muted/50";
    const rate = stat.totalProgress / (stat.totalTasks * 100);
    if (rate === 0) return "bg-muted border-border/50 text-foreground/80 hover:bg-muted/80";
    if (rate < 0.5) return "bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-900";
    if (rate < 1) return "bg-green-300 text-green-900 border-green-400 dark:bg-green-800/60 dark:text-green-100 dark:border-green-700";
    return "bg-green-500 text-white border-green-600 dark:bg-green-600 dark:border-green-500";
  };

  const totalTasksThisMonth = stats.reduce((sum, s) => sum + s.totalTasks, 0);
  const completedTasksThisMonth = stats.reduce((sum, s) => sum + s.completedTasks, 0);
  const totalProgressThisMonth = stats.reduce((sum, s) => sum + s.totalProgress, 0);
  const monthlyCompletionRate = totalTasksThisMonth > 0
    ? Math.round(totalProgressThisMonth / totalTasksThisMonth)
    : 0;

  const monthYearLabel = format(currentMonth, "yyyy年MM月");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tPlan("monthlyStats", { defaultValue: "月度统计" })}</DialogTitle>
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
              <div className="text-xl font-bold">{totalTasksThisMonth}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">总任务</div>
            </div>
            <div className="bg-accent/50 rounded-lg p-2">
              <div className="text-xl font-bold text-primary">{completedTasksThisMonth}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">已完成</div>
            </div>
            <div className="bg-accent/50 rounded-lg p-2">
              <div className="text-xl font-bold text-green-600 dark:text-green-500">{monthlyCompletionRate}%</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">完成率</div>
            </div>
          </div>

          <div className="flex justify-center">
            <div>
              <div className="grid grid-cols-7 gap-2 text-center mb-2">
                {["日", "一", "二", "三", "四", "五", "六"].map((day) => (
                  <div key={day} className="w-10 text-[10px] font-medium text-muted-foreground">
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {blanks.map((i) => (
                  <div key={`blank-${i}`} className="h-10 w-10 rounded-md" />
                ))}
                {days.map((day) => {
                  const stat = statsMap.get(day);
                  const dateStr = format(new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day), "yyyy-MM-dd");
                  const isCurrentDay = isToday(new Date(dateStr));
                  const isSelected = selectedDate === dateStr;
                  
                  return (
                    <button
                      key={day}
                      onClick={() => loadDayTasks(dateStr)}
                      className={`relative flex h-10 w-10 items-center justify-center rounded-md border text-xs font-medium transition-all hover:scale-110 cursor-pointer ${getHeatmapColor(stat)} ${isCurrentDay ? "ring-2 ring-primary ring-offset-1 ring-offset-background font-bold" : ""} ${isSelected && !isCurrentDay ? "ring-2 ring-foreground/50 ring-offset-1 ring-offset-background" : ""}`}
                      title={stat ? `${day}日: 进度 ${Math.round(stat.totalProgress / stat.totalTasks)}%` : `${day}日: 无任务`}
                    >
                      <span>
                        {day}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          
          <div className="flex items-center justify-end gap-2 text-[10px] text-muted-foreground">
            <div className="flex items-center gap-1 mr-2">
              <div className="h-3 w-3 rounded-sm bg-muted border border-border/50" />
              <span>0%</span>
            </div>
            <div className="flex items-center gap-1 mr-2">
              <div className="h-3 w-3 rounded-sm bg-green-100 border border-green-200 dark:bg-green-950/40 dark:border-green-900" />
              <span>&lt;50%</span>
            </div>
            <div className="flex items-center gap-1 mr-2">
              <div className="h-3 w-3 rounded-sm bg-green-300 border border-green-400 dark:bg-green-800/60 dark:border-green-700" />
              <span>&lt;100%</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="h-3 w-3 rounded-sm bg-green-500 border border-green-600 dark:bg-green-600 dark:border-green-500" />
              <span>100%</span>
            </div>
          </div>

          <Dialog open={!!selectedDate} onOpenChange={(open) => !open && setSelectedDate(null)}>
            <DialogContent className="sm:max-w-[425px] max-h-[85vh] overflow-y-auto" overlayClassName="bg-black/20">
              <DialogHeader>
                <DialogTitle>
                  {selectedDate ? format(new Date(selectedDate), "yyyy年MM月dd日") + " 任务详情" : "任务详情"}
                </DialogTitle>
              </DialogHeader>
              <div className="mt-4">
                {isLoadingDay ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : selectedDayTasks.length > 0 ? (
                  <div className="space-y-2">
                    {selectedDayTasks.map((task) => {
                      const isLongterm = task.taskType === "longterm";
                      const isCompleted = isLongterm
                        ? !!selectedDayCompletions[task.id]?.[selectedDate!]
                        : task.isCompleted;
                      const progress = isLongterm
                        ? isCompleted
                          ? 100
                          : 0
                        : task.progress || (task.isCompleted ? 100 : 0);

                      return (
                        <div key={task.id} className="flex flex-col gap-1.5 p-3 rounded-md border bg-card">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-sm font-medium leading-none line-clamp-1 flex-1 ${isCompleted ? "text-muted-foreground line-through" : "text-foreground"}`}>
                              {task.title}
                            </span>
                            {isLongterm && (
                              <span className="text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 px-1.5 py-0.5 rounded shrink-0">
                                长期
                              </span>
                            )}
                          </div>
                          {task.note && (
                            <div className="text-xs text-foreground/70 line-clamp-2">
                              {task.note}
                            </div>
                          )}
                          <div className="flex items-center gap-2 mt-0.5">
                            <div className="h-1.5 flex-1 bg-muted rounded-full overflow-hidden">
                              <div 
                                className={`h-full ${isCompleted ? "bg-green-500" : "bg-primary"}`} 
                                style={{ width: `${progress}%` }} 
                              />
                            </div>
                            <span className="text-[10px] text-muted-foreground w-8 text-right shrink-0">
                              {progress}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-10 text-sm text-muted-foreground bg-accent/30 rounded-lg">
                    当天没有任务记录
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </DialogContent>
    </Dialog>
  );
}

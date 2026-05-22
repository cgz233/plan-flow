"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { format, parseISO } from "date-fns";
import { CirclePause, CirclePlay, Loader2, TimerReset } from "lucide-react";
import { getFocusSessionsForTaskDate } from "@/app/actions/focus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface FocusRecord {
  id: string;
  startedAt: string;
  durationMinutes: number;
  status: string;
  note: string | null;
  mode?: string;
  tasks: Array<{ id: string; title: string }>;
}

interface TaskFocusSummaryProps {
  taskId: string;
  date?: string;
  minutes?: number;
}

export function TaskFocusSummary({ taskId, date, minutes = 0 }: TaskFocusSummaryProps) {
  const t = useTranslations("focus");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [summary, setSummary] = useState<{
    totalMinutes: number;
    count: number;
    sessions: FocusRecord[];
  } | null>(null);

  const openDetails = () => {
    if (!date || minutes <= 0) return;
    setOpen(true);
    if (summary) return;

    startTransition(async () => {
      try {
        const result = await getFocusSessionsForTaskDate(taskId, date, { limit: 8 });
        setSummary(result);
      } catch {
        setSummary({ totalMinutes: minutes, count: 0, sessions: [] });
      }
    });
  };

  if (!date || minutes <= 0) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        data-task-inline-action="true"
        onClick={openDetails}
        className="inline-flex items-center gap-1 rounded px-1.5 align-middle text-[11px] font-medium text-muted-foreground/80 transition-colors hover:bg-muted hover:text-foreground cursor-pointer [&_svg]:pointer-events-none"
      >
        <TimerReset className="h-3 w-3 shrink-0" />
        <span className="truncate">{minutes}m</span>
        {isPending && <Loader2 className="h-3 w-3 animate-spin" />}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("taskFocusDetails")}</DialogTitle>
            <DialogDescription>
              {t("taskFocusDetailsDesc", {
                minutes: summary?.totalMinutes || minutes,
                count: summary?.count || 0,
              })}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {isPending && !summary && (
              <div className="flex items-center justify-center rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("loadingRecords")}
              </div>
            )}

            {summary?.sessions.map((record) => (
              <div key={record.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
                <div className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                  record.status === "completed" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                )}>
                  {record.status === "completed" ? (
                    <CirclePlay className="h-4 w-4" />
                  ) : (
                    <CirclePause className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                    {t("minutesCount", { count: record.durationMinutes })} · {format(parseISO(record.startedAt), "HH:mm")}
                    {record.mode && (
                      <span className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-normal leading-none text-muted-foreground bg-muted/30">
                        {record.mode === "pomodoro" ? t("pomodoro") : t("stopwatch")}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground mt-0.5">
                    {record.note || t("noNote")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

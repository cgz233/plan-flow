"use client";

import { useTranslations } from "next-intl";
import { format, parseISO } from "date-fns";
import { zhCN, enUS } from "date-fns/locale";
import { useLocale } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CalendarClock, CheckCircle2, Circle, AlignLeft, Calendar } from "lucide-react";
import type { PlanTask } from "@/db/schema";

interface TaskViewDialogProps {
  task: PlanTask;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TaskViewDialog({ task, open, onOpenChange }: TaskViewDialogProps) {
  const t = useTranslations("task");
  const locale = useLocale();
  const dateFnsLocale = locale === "zh" ? zhCN : enUS;

  const isLongterm = task.taskType === "longterm";
  
  const longtermBadgeText = (() => {
    if (!isLongterm) return "";
    if (task.endDate) {
      const start = format(parseISO(task.startDate || task.planDate), "M月d日", { locale: dateFnsLocale });
      const end = format(parseISO(task.endDate), "M月d日", { locale: dateFnsLocale });
      return `${start} - ${end}`;
    }
    return t("longtermBadge");
  })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden border-border/50 shadow-lg">
        <DialogHeader className="p-6 pb-5 bg-gradient-to-b from-muted/50 to-transparent border-b border-border/50">
          <div className="space-y-3 text-left">
            <DialogTitle className="text-xl leading-tight font-semibold text-foreground/90">
              {task.title}
            </DialogTitle>
            <div className="flex items-center gap-2 flex-wrap">
              {isLongterm ? (
                <Badge variant="secondary" className="text-[11px] gap-1 px-2 py-0.5 font-medium bg-secondary/60 hover:bg-secondary/60">
                  <CalendarClock className="h-3 w-3" />
                  {longtermBadgeText}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[11px] font-medium border-border/60">
                  {t("dailyTask")}
                </Badge>
              )}
              {task.isCompleted && (
                <Badge variant="success" className="text-[11px] gap-1 px-2 py-0.5">
                  <CheckCircle2 className="w-3 h-3" />
                  {t("taskCompleted")}
                </Badge>
              )}
            </div>
          </div>
        </DialogHeader>
        
        <div className="p-6 pt-5 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted/50">
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">{t("date")}</p>
                <p className="text-sm font-medium text-foreground/90">{format(parseISO(task.planDate), "yyyy-MM-dd")}</p>
              </div>
            </div>

            {!isLongterm && (
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted/50 shrink-0">
                  {task.isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 space-y-2 mt-0.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground">{t("progress")}</p>
                    <span className="text-xs font-bold text-primary">{task.progress}%</span>
                  </div>
                  <Progress value={task.progress} className="h-2" />
                </div>
              </div>
            )}
          </div>

          {task.note && (
            <div className="space-y-3 pt-4 border-t border-border/50">
              <div className="flex items-center gap-2 text-muted-foreground">
                <AlignLeft className="h-4 w-4" />
                <h4 className="text-xs font-medium uppercase tracking-wider">{t("note")}</h4>
              </div>
              <div className="bg-muted/30 p-4 rounded-xl text-sm whitespace-pre-wrap leading-relaxed max-h-[40vh] overflow-y-auto text-foreground/80 border border-border/50">
                {task.note}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

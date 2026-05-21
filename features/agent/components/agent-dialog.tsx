"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { applyAgentActions, getPlanTaskMap, getAgentConversations, getAgentMessages, deleteAgentConversation } from "@/app/actions/agent";
import { type AgentAction, type AgentAdvice } from "@/features/agent/schemas";
import { generateId } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { BrainCircuit, CalendarDays, CheckCircle2, Loader2, Pencil, Plus, Sparkles, Trash2, Send, MessageSquare, Menu } from "lucide-react";
import { toast } from "sonner";

type AgentMode = "plan" | "breakdown" | "procrastination" | "review";

interface AgentDialogProps {
  planId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh: () => Promise<void>;
}

export function AgentDialog({ planId, open, onOpenChange, onRefresh }: AgentDialogProps) {
  const t = useTranslations("agent");
  const locale = useLocale();
  const [mode, setMode] = useState<AgentMode>("plan");
  const [preference, setPreference] = useState("");
  const [selectedActionIndexes, setSelectedActionIndexes] = useState<number[]>([]);
  const [applying, setApplying] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  
  const [taskMap, setTaskMap] = useState<Record<string, { title: string; planDate: string }>>({});
  const [chatMessages, setChatMessages] = useState<{ role: string; content: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const pollingRef = useRef(false);

  // History State
  const [conversations, setConversations] = useState<any[]>([]);
  const [conversationId, setConversationId] = useState<string>("");
  const [historicalAdvice, setHistoricalAdvice] = useState<any | null>(null);
  const [adviceFromStream, setAdviceFromStream] = useState<AgentAdvice | null>(null);
  const [generating, setGenerating] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeSource, setActiveSource] = useState<"stream" | "history">("history");

  const loadConversations = async () => {
    const convs = await getAgentConversations(planId);
    setConversations(convs);
    return convs;
  };

  const loadConversationMessages = async (id: string, closeSidebarOnMobile = true) => {
    setActiveSource("history");
    setConversationId(id);
    setAdviceFromStream(null);
    setSelectedActionIndexes([]);
    if (
      closeSidebarOnMobile &&
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      setIsSidebarOpen(false);
    }

    const msgs = await getAgentMessages(id);

    let lastAssistantIndex = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "assistant") {
        lastAssistantIndex = i;
        break;
      }
    }

    if (lastAssistantIndex !== -1) {
      try {
        setHistoricalAdvice(JSON.parse(msgs[lastAssistantIndex].content));
        // Remove the last assistant message so it is not rendered twice
        setChatMessages(msgs.filter((_: any, i: number) => i !== lastAssistantIndex));
      } catch {
        setHistoricalAdvice(null);
        setChatMessages(msgs);
      }
    } else {
      setHistoricalAdvice(null);
      setChatMessages(msgs);
    }

    return { hasAssistant: lastAssistantIndex !== -1 };
  };

  const stop = () => {
    pollingRef.current = false;
    setGenerating(false);
  };

  const pollForAssistantMessage = async (id: string) => {
    pollingRef.current = true;

    for (let attempt = 0; attempt < 90 && pollingRef.current; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 1200 : 2000));
      if (!pollingRef.current) return;

      const result = await loadConversationMessages(id, false);
      if (result.hasAssistant) {
        pollingRef.current = false;
        setGenerating(false);
        await loadConversations();
        endRef.current?.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }

    if (pollingRef.current) {
      pollingRef.current = false;
      setGenerating(false);
    }
  };

  const submitAgent = async (payload: {
    planId: string;
    conversationId: string;
    locale: "zh" | "en";
    mode: AgentMode;
    preference?: string;
    messages: { role: string; content: string }[];
  }) => {
    setGenerating(true);
    setAdviceFromStream(null);

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      await response.json();
      await loadConversations();
      pollForAssistantMessage(payload.conversationId);
    } catch (error) {
      console.error("Failed to generate agent advice", error);
      toast.error(t("generateFailed"));
      setGenerating(false);
    }
  };

  const handleNewChat = () => {
    if (generating) stop();
    setConversationId(generateId());
    setChatMessages([]);
    setHistoricalAdvice(null);
    setAdviceFromStream(null);
    setPreference("");
    setSelectedActionIndexes([]);
    setActiveSource("history");
  };

  const handleSelectConversation = async (id: string) => {
    if (generating) stop();
    await loadConversationMessages(id);
  };

  const handleDeleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const res = await deleteAgentConversation(id);
    if (res.success) {
      const convs = await loadConversations();
      if (conversationId === id) {
        const nextConversation = convs.find((item: any) => item.id !== id);
        if (nextConversation) {
          await loadConversationMessages(nextConversation.id, false);
        } else {
          handleNewChat();
        }
      }
    }
  };

  useEffect(() => {
    let cancelled = false;

    if (open) {
      getPlanTaskMap(planId).then(setTaskMap);
      setAdviceFromStream(null);
      setIsSidebarOpen(
        typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches
      );
      setChatMessages([]);
      setPreference("");
      setHistoricalAdvice(null);
      setSelectedActionIndexes([]);

      const initializeConversation = async () => {
        const convs = await getAgentConversations(planId);
        if (cancelled) return;

        setConversations(convs);
        const selectedConversation = conversationId && convs.some((item: any) => item.id === conversationId)
          ? conversationId
          : convs[0]?.id;

        if (selectedConversation) {
          await loadConversationMessages(selectedConversation, false);
          return;
        }

        setConversationId(generateId());
        setActiveSource("history");
      };

      initializeConversation();
    }

    return () => {
      cancelled = true;
    };
  }, [open, planId]);

  const advice = activeSource === "history" ? historicalAdvice : (adviceFromStream || historicalAdvice);

  const suggestedActions = advice?.suggestedActions ?? [];
  const selectedActions = useMemo(
    () => suggestedActions.filter((_: any, index: number) => selectedActionIndexes.includes(index)),
    [suggestedActions, selectedActionIndexes]
  );

  const handleGenerate = (selectedMode?: AgentMode) => {
    const activeMode = selectedMode || mode;
    if (selectedMode) setMode(activeMode);
    
    setConversations(prev => {
      if (!prev.find(c => c.id === conversationId)) {
        return [{
          id: conversationId,
          title: activeMode === "plan" ? "今日规划" : activeMode === "breakdown" ? "任务拆解" : activeMode === "procrastination" ? "克服拖延" : "复盘调整",
        }, ...prev];
      }
      return prev;
    });

    setChatMessages([]);
    setSelectedActionIndexes([]);
    setHistoricalAdvice(null);
    setAdviceFromStream(null);
    setActiveSource("stream");
    submitAgent({
      planId,
      conversationId,
      locale: locale === "en" ? "en" : "zh",
      mode: activeMode,
      preference: preference.trim() || undefined,
      messages: []
    });
  };

  const handleChatSubmit = () => {
    if (!chatInput.trim() || generating) return;
    
    setConversations(prev => {
      if (!prev.find(c => c.id === conversationId)) {
        return [{
          id: conversationId,
          title: "对话",
        }, ...prev];
      }
      return prev;
    });

    const newMessages = [...chatMessages];
    if (advice) {
      newMessages.push({ role: "assistant", content: JSON.stringify(advice) });
    }
    const userMessage = chatInput.trim();
    newMessages.push({ role: "user", content: userMessage });
    
    setChatMessages(newMessages);
    setChatInput("");
    setSelectedActionIndexes([]);
    setHistoricalAdvice(null);
    setAdviceFromStream(null);
    setActiveSource("stream");
    
    submitAgent({
      planId,
      conversationId,
      locale: locale === "en" ? "en" : "zh",
      mode,
      preference: preference.trim() || undefined,
      messages: newMessages
    });
  };

  const toggleAction = (index: number) => {
    setSelectedActionIndexes((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : [...current, index]
    );
  };

  const toggleAllActions = () => {
    if (selectedActionIndexes.length === suggestedActions.length && suggestedActions.length > 0) {
      setSelectedActionIndexes([]);
    } else {
      setSelectedActionIndexes(suggestedActions.map((_: any, i: number) => i));
    }
  };

  const handleApplyActions = async () => {
    if (selectedActions.length === 0) return;

    setApplying(true);
    try {
      const result = await applyAgentActions({
        planId,
        actions: selectedActions as AgentAction[],
      });

      if (!result.success) {
        toast.error(t("applyFailed"));
        return;
      }

      toast.success(t("applySuccess", { count: result.count ?? selectedActions.length }));
      setSelectedActionIndexes([]);
      setConfirmOpen(false);
      await onRefresh();
    } catch {
      toast.error(t("applyFailed"));
    } finally {
      setApplying(false);
    }
  };

  const getActionMeta = (action: any) => {
    const taskInfo = action.type !== "createTask" && action.taskId ? taskMap[action.taskId] : undefined;
    const actionTaskTitle = taskInfo ? taskInfo.title : action.type !== "createTask" && action.taskId ? t("taskReference", { id: action.taskId }) : "";
    const actionTaskDate = taskInfo ? taskInfo.planDate : "";
    
    if (action.type === "createTask") {
      return {
        icon: Plus,
        label: t("actionCreate"),
        color: "text-emerald-600 bg-emerald-50 border-emerald-200",
        badge: "text-emerald-700 bg-emerald-100/50 border-emerald-200",
        title: action.title || "",
        detail: `${action.planDate || ""} · ${action.taskType === "longterm" ? t("longterm") : t("daily")}`,
      };
    }

    if (action.type === "updateTask") {
      return {
        icon: Pencil,
        label: t("actionUpdate"),
        color: "text-amber-600 bg-amber-50 border-amber-200",
        badge: "text-amber-700 bg-amber-100/50 border-amber-200",
        title: action.title || action.note || actionTaskTitle,
        detail: `${actionTaskDate ? actionTaskDate + " · " : ""}${actionTaskTitle}`,
      };
    }

    if (action.type === "moveTaskDate") {
      return {
        icon: CalendarDays,
        label: t("actionMove"),
        color: "text-blue-600 bg-blue-50 border-blue-200",
        badge: "text-blue-700 bg-blue-100/50 border-blue-200",
        title: t("moveToDate", { date: action.targetDate || "" }),
        detail: `${actionTaskDate ? actionTaskDate + " -> " : ""}${action.targetDate} · ${actionTaskTitle}`,
      };
    }

    return {
      icon: Trash2,
      label: t("actionDelete"),
      color: "text-rose-600 bg-rose-50 border-rose-200",
      badge: "text-rose-700 bg-rose-100/50 border-rose-200",
      title: actionTaskTitle,
      detail: `${actionTaskDate ? actionTaskDate + " · " : ""}${t("deleteWarning")}`,
    };
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-4xl flex-col overflow-hidden rounded-xl p-0 sm:h-[85vh] sm:max-h-[85vh] sm:w-[95vw] md:flex-row">
          {isSidebarOpen && (
            <button
              type="button"
              aria-label="Close history"
              className="absolute inset-0 z-10 bg-background/70 backdrop-blur-sm md:hidden"
              onClick={() => setIsSidebarOpen(false)}
            />
          )}
          {/* Sidebar */}
          {isSidebarOpen && (
            <div className="absolute inset-y-0 left-0 z-20 flex h-full w-[82vw] max-w-xs shrink-0 flex-col border-r border-border bg-background shadow-xl md:relative md:z-auto md:w-64 md:max-w-none md:bg-muted/10 md:shadow-none">
              <div className="flex items-center justify-between border-b border-border/60 p-4">
                <span className="font-medium text-sm text-foreground/80">历史对话</span>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleNewChat}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => handleSelectConversation(c.id)}
                    className={cn(
                      "group flex items-center justify-between p-2 rounded-md cursor-pointer text-sm transition-colors",
                      conversationId === c.id ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-foreground/70"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{c.title || "对话"}</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={(e) => handleDeleteConversation(e, c.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
                {conversations.length === 0 && (
                  <div className="p-4 text-center text-xs text-muted-foreground">暂无历史对话</div>
                )}
              </div>
            </div>
          )}

          {/* Main Area */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <DialogHeader className="shrink-0 border-b border-border/60 px-4 pb-3 pt-3 sm:px-5 sm:pb-4 sm:pt-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-8 w-8 -ml-2 shrink-0 text-muted-foreground"
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                >
                  <Menu className="h-4 w-4" />
                </Button>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50">
                  <BrainCircuit className="h-4 w-4 text-foreground/75" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-base">{t("title")}</DialogTitle>
                </div>
                <div className="ml-auto pr-8" />
              </div>
            </DialogHeader>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              {!advice && !generating && chatMessages.length === 0 && (
                <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center space-y-6 pb-6 text-center sm:space-y-8 sm:pb-10">
                  <div className="space-y-2">
                    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 sm:mb-4 sm:h-12 sm:w-12">
                      <Sparkles className="h-5 w-5 text-primary sm:h-6 sm:w-6" />
                    </div>
                    <h2 className="text-base font-medium text-foreground sm:text-lg">今天想怎么安排？</h2>
                    <p className="text-sm text-muted-foreground">选择一个场景，或者直接输入你的想法</p>
                  </div>
                  
                  <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                    {[
                      { m: "plan", i: CalendarDays, t: "今日规划", d: "规划今日任务，防过载" },
                      { m: "breakdown", i: Sparkles, t: "任务拆解", d: "拆解复杂任务，轻松起步" },
                      { m: "procrastination", i: BrainCircuit, t: "克服拖延", d: "诊断拖延，提供微小行动" },
                      { m: "review", i: CheckCircle2, t: "复盘调整", d: "复盘近期数据，优化节奏" }
                    ].map((item) => (
                      <button
                        key={item.m}
                        onClick={() => {
                          handleGenerate(item.m as AgentMode);
                        }}
                        className="flex flex-col rounded-xl border border-border/50 bg-card p-3.5 text-left shadow-sm transition-colors hover:bg-accent/50 sm:p-4"
                      >
                        <div className="flex items-center gap-2 font-medium mb-1.5 text-foreground/90 text-sm">
                          <item.i className="h-4 w-4 text-primary" />
                          {item.t}
                        </div>
                        <span className="text-xs text-muted-foreground">{item.d}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat History & Stream Output */}
              {(advice || generating || chatMessages.length > 0) && (
                <div className="space-y-5 pb-4">
                  {chatMessages.map((msg, idx) => (
                    <div key={idx} className={cn("flex flex-col gap-1 max-w-[90%] sm:max-w-[85%]", msg.role === "user" ? "ml-auto items-end" : "mr-auto")}>
                      <div className="text-[11px] font-medium text-muted-foreground uppercase px-1">
                        {msg.role === "user" ? "You" : "Agent"}
                      </div>
                      <div className={cn(
                        "rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow-sm",
                        msg.role === "user" ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-muted text-foreground border border-border/50 rounded-tl-sm"
                      )}>
                        {msg.role === "assistant" ? (
                          <div className="space-y-3">
                            {(() => {
                              try {
                                const parsed = JSON.parse(msg.content);
                                return (
                                  <>
                                    <div className="leading-6 prose prose-sm dark:prose-invert max-w-none break-words">
                                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{parsed.message || parsed.summary}</ReactMarkdown>
                                    </div>
                                    {parsed.focusItems?.length > 0 && (
                                      <div className="mt-2">
                                        <div className="text-xs font-semibold uppercase opacity-70 mb-1.5">重点</div>
                                        <ul className="list-disc pl-4 space-y-1 text-sm opacity-90">
                                          {parsed.focusItems.map((f: any, i: number) => (
                                            <li key={i}>{f.title}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </>
                                );
                              } catch {
                                return <div className="leading-6 prose prose-sm dark:prose-invert max-w-none break-words">
                                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                                </div>;
                              }
                            })()}
                          </div>
                        ) : (
                          msg.content.includes("请基于以下 PlanFlow") || msg.content.includes("【重要提示】")
                            ? "开启了计划助理"
                            : msg.content
                        )}
                      </div>
                    </div>
                  ))}

                  {(advice || generating) && (
                    <div className="flex w-full max-w-full flex-col gap-1 sm:mr-auto sm:max-w-[95%]">
                      <div className="text-[11px] font-medium text-muted-foreground uppercase px-1">
                        Agent
                      </div>
                      <div className="rounded-2xl rounded-tl-sm px-4 py-3 text-sm bg-muted text-foreground border border-border/50 shadow-sm space-y-4">
                        {!advice && generating && (
                          <div className="flex items-center gap-3 py-1 text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-sm">思考中...</span>
                          </div>
                        )}
                        {advice?.message && (
                          <div className="leading-6 text-foreground/90 prose prose-sm dark:prose-invert max-w-none break-words">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {advice.message}
                            </ReactMarkdown>
                          </div>
                        )}
                        {advice?.summary && !advice?.message && <p className="leading-6 text-foreground/90">{advice.summary}</p>}

                        {advice?.focusItems && advice.focusItems.length > 0 && (
                          <div className="space-y-2">
                            <h3 className="text-xs font-semibold uppercase text-muted-foreground">{t("focus")}</h3>
                            <div className="grid gap-2 md:grid-cols-3">
                              {advice.focusItems.map((item: any, index: number) => (
                                <div key={`${item?.title}-${index}`} className="rounded-lg border border-border/60 bg-muted/25 p-3">
                                  <div className="text-sm font-medium text-foreground">{item?.title}</div>
                                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{item?.reason}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {advice?.insights && advice.insights.length > 0 && (
                          <div className="space-y-2">
                            <h3 className="text-xs font-semibold uppercase text-muted-foreground">{t("insights")}</h3>
                            <div className="grid gap-1.5 text-sm text-foreground/80">
                              {advice.insights.map((insight: any, index: number) => (
                                <div key={`${insight}-${index}`} className="flex gap-2">
                                  <CheckCircle2 className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", insight?.includes("过载") ? "text-amber-500" : "text-emerald-600")} />
                                  <span className={cn("leading-5", insight?.includes("过载") && "text-amber-700 font-medium")}>{insight}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {advice?.rescheduleNote && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                            {advice.rescheduleNote}
                          </div>
                        )}

                        {suggestedActions.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <h3 className="text-xs font-semibold uppercase text-muted-foreground">{t("suggestedActions")}</h3>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={toggleAllActions}
                                  className="h-6 px-2 text-xs"
                                >
                                  {selectedActionIndexes.length === suggestedActions.length ? "取消全选" : "全选"}
                                </Button>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setConfirmOpen(true)}
                                disabled={selectedActions.length === 0}
                                className="h-8"
                              >
                                <Plus className="mr-1.5 h-3.5 w-3.5" />
                                {t("previewSelected", { count: selectedActions.length })}
                              </Button>
                            </div>
                            <div className="grid gap-2">
                              {suggestedActions.map((action: any, index: number) => {
                                if (!action) return null;
                                const selected = selectedActionIndexes.includes(index);
                                const meta = getActionMeta(action);
                                const Icon = meta.icon;
                                return (
                                  <label
                                    key={`${action.type}-${index}`}
                                    className={cn(
                                      "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors",
                                      selected ? meta.color : "border-border/60 bg-transparent hover:bg-muted/20",
                                      action.type === "deleteTask" && "opacity-80"
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={() => toggleAction(index)}
                                      className="mt-1 h-4 w-4 rounded border-border"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex flex-wrap items-center gap-2">
                                        <Icon className={cn("h-3.5 w-3.5", selected ? "text-current" : "text-muted-foreground")} />
                                        <span className={cn("text-sm font-medium text-foreground", action.type === "deleteTask" && "line-through")}>
                                          {meta.title}
                                        </span>
                                        <Badge variant="outline" className={cn("h-5 px-1.5 text-[10px] font-normal shrink-0", selected && meta.badge)}>
                                          {meta.label}
                                        </Badge>
                                      </span>
                                      <span className={cn("mt-1 block text-xs leading-5", selected ? "text-current opacity-80" : "text-muted-foreground")}>{meta.detail}</span>
                                      <span className={cn("mt-1 block text-xs leading-5", selected ? "text-current opacity-90" : "text-muted-foreground")}>{action.reason}</span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Multi-turn Chat Input */}
            <div className="shrink-0 border-t border-border/60 bg-muted/20 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
              <div className="flex gap-2">
                <Textarea 
                  placeholder={generating ? "AI 思考中..." : "输入你的想法（按回车发送）"}
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  disabled={generating}
                  className="min-h-10 h-10 py-2 resize-none text-sm"
                  onKeyDown={e => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleChatSubmit();
                    }
                  }}
                />
                <Button 
                  size="icon" 
                  disabled={!chatInput.trim() || generating} 
                  onClick={handleChatSubmit}
                  className="shrink-0 h-10 w-10"
                >
                  {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
            </div>

          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmApplyTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("confirmApplyDesc", { count: selectedActions.length })}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-56 space-y-2 overflow-y-auto text-sm">
            {selectedActions.map((action: any, index: number) => {
              const meta = getActionMeta(action!);
              return (
              <div key={`${action!.type}-${index}`} className={cn("rounded-lg border px-3 py-2", meta.color)}>
                <div className="flex items-center gap-2 font-medium">
                  <Badge variant="outline" className={cn("h-5 px-1.5 text-[10px] font-normal border-transparent shrink-0", meta.badge)}>
                    {meta.label}
                  </Badge>
                  <span className={cn(action!.type === "deleteTask" && "line-through")}>{meta.title}</span>
                </div>
                <div className="mt-1 text-xs opacity-80">
                  {meta.detail}
                </div>
              </div>
              );
            })}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancelApply")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleApplyActions} disabled={applying || generating}>
              {(applying || generating) && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {generating ? "等待生成完成..." : t("confirmApply")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

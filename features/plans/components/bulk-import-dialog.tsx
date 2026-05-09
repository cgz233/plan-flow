"use client";

import { useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { bulkImportTasks } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Loader2, Upload, Download, FileSpreadsheet, X } from "lucide-react";
import * as XLSX from "xlsx";

interface ParsedTask {
  title: string;
  note: string;
  planDate: string;
  sortOrder: number;
}

interface BulkImportDialogProps {
  planId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh?: () => Promise<void>;
}

function parseExcelFile(file: File): Promise<ParsedTask[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet);

        const tasks: ParsedTask[] = [];
        for (const row of rows) {
          const title = (row["任务标题"] || row["title"] || "").toString().trim();
          const planDate = (row["日期"] || row["date"] || "").toString().trim();
          if (!title || !planDate) continue;

          // Try to parse date formats like "5月1日" or "2025-05-01"
          let normalizedDate = planDate;
          const cnMatch = planDate.match(/(\d{1,2})月(\d{1,2})日/);
          if (cnMatch) {
            const month = cnMatch[1].padStart(2, "0");
            const day = cnMatch[2].padStart(2, "0");
            const year = new Date().getFullYear();
            normalizedDate = `${year}-${month}-${day}`;
          }

          tasks.push({
            title,
            note: (row["备注"] || row["note"] || "").toString().trim(),
            planDate: normalizedDate,
            sortOrder: tasks.filter((t) => t.planDate === normalizedDate).length,
          });
        }
        resolve(tasks);
      } catch {
        reject(new Error("解析 Excel 文件失败"));
      }
    };
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsArrayBuffer(file);
  });
}

export function BulkImportDialog({ planId, open, onOpenChange, onRefresh }: BulkImportDialogProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [parsedTasks, setParsedTasks] = useState<ParsedTask[] | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setParsedTasks(null);
    setFileName("");
    setIsParsing(false);
    setIsSubmitting(false);
  }, []);

  const handleFile = useCallback(async (file: File) => {
    if (!file.name.match(/\.(xlsx|xls|csv)$/i)) {
      toast.error("请上传 Excel 或 CSV 文件");
      return;
    }
    setIsParsing(true);
    setFileName(file.name);
    try {
      const tasks = await parseExcelFile(file);
      if (tasks.length === 0) {
        toast.error("未找到有效任务，请检查文件格式");
        setIsParsing(false);
        return;
      }
      setParsedTasks(tasks);
      toast.success(`解析到 ${tasks.length} 个任务`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "解析失败");
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
      e.target.value = "";
    },
    [handleFile]
  );

  const handleSubmit = async () => {
    if (!parsedTasks || parsedTasks.length === 0) return;
    setIsSubmitting(true);
    try {
      const result = await bulkImportTasks(planId, parsedTasks);
      if (result.success) {
        toast.success(`成功导入 ${result.count} 个任务`);
        reset();
        onOpenChange(false);
        await onRefresh?.();
      } else {
        toast.error(result.error || "导入失败");
      }
    } catch {
      toast.error("导入失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadSample = () => {
    const wb = XLSX.utils.book_new();
    const data = [
      ["日期", "任务标题", "备注"],
      ["5月1日", "机器学习基础", "吴恩达课程第1-2章"],
      ["5月1日", "特征工程", "数据预处理笔记"],
      ["5月2日", "KNN算法", "实现手写数字识别"],
      ["5月2日", "线性回归", "梯度下降推导"],
      ["5月3日", "梯度下降", "学习率调参实验"],
      ["5月3日", "逻辑回归", "二分类实战"],
    ];
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws["!cols"] = [{ wch: 12 }, { wch: 20 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, ws, "任务模板");
    XLSX.writeFile(wb, "PlanFlow导入模板.xlsx");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>批量导入任务</DialogTitle>
          <DialogDescription>
            上传 Excel 或 CSV 文件，自动解析并导入任务
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Download sample */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border bg-muted/30 p-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span>不确定格式？下载示例文件参考</span>
            </div>
            <Button variant="outline" size="sm" onClick={handleDownloadSample} className="shrink-0">
              <Download className="h-4 w-4 mr-1" />
              下载模板
            </Button>
          </div>

          {/* Drop zone */}
          {!parsedTasks ? (
            <div
              className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors cursor-pointer ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/25 hover:border-muted-foreground/50"
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileInput}
              />
              {isParsing ? (
                <>
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">正在解析文件...</p>
                </>
              ) : (
                <>
                  <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm font-medium mb-1">
                    拖拽 Excel 文件到此处，或点击选择
                  </p>
                  <p className="text-xs text-muted-foreground">
                    支持 .xlsx、.xls、.csv 格式
                  </p>
                </>
              )}
            </div>
          ) : (
            /* Preview */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm">
                  <FileSpreadsheet className="h-4 w-4 text-green-600" />
                  <span className="font-medium">{fileName}</span>
                  <span className="text-muted-foreground">
                    · {parsedTasks.length} 个任务
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={reset}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="max-h-60 overflow-y-auto rounded-lg border divide-y">
                {parsedTasks.map((task, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="text-muted-foreground shrink-0 w-20">
                      {task.planDate}
                    </span>
                    <span className="font-medium truncate flex-1">{task.title}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!parsedTasks || parsedTasks.length === 0 || isSubmitting}
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            导入 {parsedTasks ? `${parsedTasks.length} 个任务` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

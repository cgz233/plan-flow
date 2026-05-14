import * as XLSX from "xlsx";

export interface ParsedTask {
  title: string;
  note: string;
  planDate: string;
  sortOrder: number;
}

export function normalizeDate(value: unknown): string | null {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (typeof value === "number") {
    const d = new Date((value - 25569) * 86400 * 1000);
    if (isNaN(d.getTime())) return null;
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  if (typeof value === "string") {
    const str = value.trim();
    if (!str) return null;

    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(str)) {
      const parts = str.split("-");
      return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
    }

    const cnMatch = str.match(/(\d{1,2})月(\d{1,2})日/);
    if (cnMatch) {
      const month = cnMatch[1].padStart(2, "0");
      const day = cnMatch[2].padStart(2, "0");
      const year = new Date().getFullYear();
      return `${year}-${month}-${day}`;
    }
  }

  return null;
}

export function parseExcelFile(file: File): Promise<{ tasks: ParsedTask[]; errors: string[] }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

        const tasks: ParsedTask[] = [];
        const errors: string[] = [];
        const sortOrderByDate = new Map<string, number>();

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const title = (row["任务标题"] || row["title"] || "").toString().trim();
          const rawDate = row["日期"] || row["date"];
          if (!title) continue;

          const normalizedDate = normalizeDate(rawDate);
          if (!normalizedDate) {
            const rawStr = rawDate !== undefined && rawDate !== null ? String(rawDate) : "(空)";
            errors.push(`第 ${i + 2} 行：无法识别日期 "${rawStr}"`);
            continue;
          }

          const dateObj = new Date(normalizedDate);
          if (isNaN(dateObj.getTime())) {
            errors.push(`第 ${i + 2} 行：无效日期 "${normalizedDate}"`);
            continue;
          }

          const sortOrder = sortOrderByDate.get(normalizedDate) ?? 0;
          sortOrderByDate.set(normalizedDate, sortOrder + 1);

          tasks.push({
            title,
            note: (row["备注"] || row["note"] || "").toString().trim(),
            planDate: normalizedDate,
            sortOrder,
          });
        }
        resolve({ tasks, errors });
      } catch {
        reject(new Error("解析 Excel 文件失败"));
      }
    };
    reader.onerror = () => reject(new Error("读取文件失败"));
    reader.readAsArrayBuffer(file);
  });
}

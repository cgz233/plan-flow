import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PlanFlow - 学习计划管理",
  description: "按日期制定学习计划、标记完成状态、调整进度、自动顺延未完成任务",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

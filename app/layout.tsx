import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import { getCurrentUser } from "@/lib/auth";
import { UserNav } from "@/components/layout/user-nav";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "PlanFlow - 学习计划管理",
  description: "按日期制定学习计划、标记完成状态、调整进度、自动顺延未完成任务",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="zh-CN">
      <body className={inter.className}>
        <div className="min-h-screen bg-background">
          <header className="border-b">
            <div className="container mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
              <a href="/" className="text-lg font-semibold tracking-tight">
                PlanFlow
              </a>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                {user && (
                  <a
                    href="/plans/new"
                    className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-3 sm:px-4 py-2"
                  >
                    新建计划
                  </a>
                )}
                <UserNav user={user} />
              </div>
            </div>
          </header>
          <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>
        </div>
        <footer className="border-t py-6">
          <div className="container mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>© {new Date().getFullYear()} GeekZero. All rights reserved.</span>
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              鲁ICP备2023002307号-2
            </a>
          </div>
        </footer>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}

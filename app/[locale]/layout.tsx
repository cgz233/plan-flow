import { Inter } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { notFound } from "next/navigation";
import { Toaster } from "sonner";
import { getCurrentUser } from "@/lib/auth";
import { UserNav } from "@/components/layout/user-nav";
import { LocaleSwitch } from "@/components/layout/locale-switch";
import { ThemeSwitch } from "@/components/layout/theme-switch";
import { WorkspaceLayoutSwitch } from "@/components/layout/workspace-layout-switch";
import { HomeLink } from "@/components/layout/home-link";
import { MobileHeaderActions } from "@/components/layout/mobile-header-actions";
import { CreatePlanDialog } from "@/features/plans/components/create-plan-dialog";

const inter = Inter({ subsets: ["latin"] });

export default async function LocaleLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;

  // Validate locale
  if (!routing.locales.includes(locale as "zh" | "en")) {
    notFound();
  }

  const messages = await getMessages();
  const user = await getCurrentUser();
  const t = await getTranslations("nav");
  const tFooter = await getTranslations("footer");

  return (
    <div className={inter.className}>
      <NextIntlClientProvider messages={messages} locale={locale}>
        <div className="min-h-screen bg-background">
          <header className="border-b">
            <div className="container mx-auto flex flex-wrap items-center justify-between px-4 py-4 sm:px-6">
              <HomeLink locale={locale} />
              <div className="hidden shrink-0 items-center gap-2 sm:flex sm:gap-3">
                {user && (
                  <CreatePlanDialog>
                    <button
                      className="hidden sm:inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 bg-primary text-primary-foreground hover:bg-primary/90 h-9 px-3 sm:px-4 py-2"
                    >
                      {t("newPlan")}
                    </button>
                  </CreatePlanDialog>
                )}
                {user && (
                  <div className="hidden md:block">
                    <WorkspaceLayoutSwitch />
                  </div>
                )}
                <ThemeSwitch />
                <LocaleSwitch />
                <UserNav user={user} />
              </div>
              <MobileHeaderActions user={user} />
            </div>
          </header>
          <main className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>
        </div>
        <footer className="border-t py-6">
          <div className="container mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{tFooter("copyright", { year: new Date().getFullYear() })}</span>
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              {tFooter("icp")}
            </a>
          </div>
        </footer>
        <Toaster position="top-center" />
      </NextIntlClientProvider>
    </div>
  );
}

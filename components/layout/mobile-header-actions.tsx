"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, ChevronDown, Globe, LogIn, LogOut, Palette, Plus, PlusCircle, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CreatePlanDialog } from "@/features/plans/components/create-plan-dialog";
import { THEME_STORAGE_KEY, applyTheme, themes } from "@/components/layout/theme-switch";
import { ProfileDialog } from "@/components/layout/profile-dialog";
import { logout } from "@/app/actions/auth";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { toast } from "sonner";

interface MobileHeaderActionsProps {
  user: {
    id: string;
    email: string;
    name: string | null;
  } | null;
}

const localeNames: Record<string, string> = {
  zh: "中文",
  en: "English",
};

export function MobileHeaderActions({ user }: MobileHeaderActionsProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<"theme" | "language" | null>(null);
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [currentTheme, setCurrentTheme] = useState("default");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tTheme = useTranslations("theme");

  const triggerClassName =
    "h-11 w-full justify-start gap-3 rounded-none px-3.5 text-left text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent";
  const triggerIconClassName = "h-4 w-4 shrink-0 text-muted-foreground";

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && themes.find((theme) => theme.id === saved)) {
      setCurrentTheme(saved);
    }
  }, []);

  const handleThemeSwitch = (themeId: string) => {
    setCurrentTheme(themeId);
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
    applyTheme(themeId);
    setExpanded(null);
    setOpen(false);
  };

  const handleLocaleSwitch = (newLocale: string) => {
    router.replace(pathname, { locale: newLocale });
    setExpanded(null);
    setOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    toast.success(t("logout"));
    setOpen(false);
    router.push("/login");
    router.refresh();
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-md sm:hidden"
            aria-label={t("menu")}
          >
            <Plus className="h-5 w-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="relative w-[208px] overflow-visible rounded-md border bg-popover p-0 text-popover-foreground shadow-lg sm:hidden"
        >
          <div className="overflow-hidden rounded-md">
            {user ? (
              <Button
                variant="ghost"
                className={triggerClassName}
                onClick={() => {
                  setOpen(false);
                  window.setTimeout(() => setCreatePlanOpen(true), 0);
                }}
              >
                <PlusCircle className={triggerIconClassName} />
                <span>{t("newPlan")}</span>
              </Button>
            ) : (
              <Button variant="ghost" className={triggerClassName} asChild>
                <Link href="/login" onClick={() => setOpen(false)}>
                  <LogIn className={triggerIconClassName} />
                  <span>{t("login")}</span>
                </Link>
              </Button>
            )}

            <div className="border-t">
              <button
                type="button"
                onClick={() => setExpanded((value) => (value === "theme" ? null : "theme"))}
                className="flex h-11 w-full items-center gap-3 px-3.5 text-left text-sm font-medium transition-colors hover:bg-accent"
              >
                <Palette className={triggerIconClassName} />
                <span className="flex-1">{tTheme("switchTheme")}</span>
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform ${
                    expanded === "theme" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {expanded === "theme" && (
                <div className="border-t bg-muted/30 py-1">
                  {themes.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => handleThemeSwitch(theme.id)}
                      className="flex h-9 w-full items-center gap-2.5 px-4 text-left text-sm transition-colors hover:bg-accent"
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border"
                        style={{ backgroundColor: theme.preview }}
                      />
                      <span className="flex-1">{tTheme(theme.id)}</span>
                      {currentTheme === theme.id && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t">
              <button
                type="button"
                onClick={() => setExpanded((value) => (value === "language" ? null : "language"))}
                className="flex h-11 w-full items-center gap-3 px-3.5 text-left text-sm font-medium transition-colors hover:bg-accent"
              >
                <Globe className={triggerIconClassName} />
                <span className="flex-1">{t("language")}</span>
                <ChevronDown
                  className={`h-4 w-4 text-muted-foreground transition-transform ${
                    expanded === "language" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {expanded === "language" && (
                <div className="border-t bg-muted/30 py-1">
                  {Object.entries(localeNames).map(([code, name]) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleLocaleSwitch(code)}
                      className="flex h-9 w-full items-center gap-2.5 px-4 text-left text-sm transition-colors hover:bg-accent"
                    >
                      <span className="flex-1">{name}</span>
                      {locale === code && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(true);
                    setOpen(false);
                  }}
                  className="flex h-11 w-full items-center gap-3 border-t px-3.5 text-left text-sm font-medium transition-colors hover:bg-accent"
                >
                  <User className={triggerIconClassName} />
                  <span className="min-w-0 flex-1 truncate">{user.name || user.email}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-11 w-full items-center gap-3 border-t px-3.5 text-left text-sm font-medium transition-colors hover:bg-accent"
                >
                  <LogOut className={triggerIconClassName} />
                  <span>{t("logout")}</span>
                </button>
              </>
            ) : (
              <Button variant="ghost" className={`${triggerClassName} border-t`} asChild>
                <Link href="/register" onClick={() => setOpen(false)}>
                  <User className={triggerIconClassName} />
                  <span>{t("register")}</span>
                </Link>
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {user && <CreatePlanDialog open={createPlanOpen} onOpenChange={setCreatePlanOpen} />}
      {user && <ProfileDialog user={user} open={profileOpen} onOpenChange={setProfileOpen} />}
    </>
  );
}

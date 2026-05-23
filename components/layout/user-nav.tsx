"use client";

import { useState } from "react";
import { useRouter, Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { logout } from "@/app/actions/auth";
import { toast } from "sonner";
import { LogOut, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProfileDialog } from "./profile-dialog";

interface UserNavProps {
  user: {
    id: string;
    email: string;
    name: string | null;
  } | null;
}

export function UserNav({ user }: UserNavProps) {
  const router = useRouter();
  const t = useTranslations("nav");
  const [profileOpen, setProfileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    toast.success(t("logout"));
    router.push("/login");
    router.refresh();
  };

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/login">{t("login")}</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/register">{t("register")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <button
          onClick={() => setProfileOpen(true)}
          className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <User className="h-4 w-4 shrink-0" />
          <span className="max-w-36 truncate sm:max-w-48">{user.name || user.email}</span>
        </button>
        <Button variant="ghost" size="sm" onClick={handleLogout}>
          <LogOut className="h-4 w-4 mr-1" />
          {t("logout")}
        </Button>
      </div>
      <ProfileDialog user={user} open={profileOpen} onOpenChange={setProfileOpen} />
    </>
  );
}

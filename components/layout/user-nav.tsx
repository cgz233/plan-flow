"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { logout } from "@/app/actions/auth";
import { toast } from "sonner";
import { LogOut, User } from "lucide-react";

interface UserNavProps {
  user: {
    id: string;
    email: string;
    name: string | null;
  } | null;
}

export function UserNav({ user }: UserNavProps) {
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    toast.success("已退出登录");
    router.push("/login");
    router.refresh();
  };

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <a href="/login">登录</a>
        </Button>
        <Button size="sm" asChild>
          <a href="/register">注册</a>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <User className="h-4 w-4" />
        <span>{user.name || user.email}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={handleLogout}>
        <LogOut className="h-4 w-4 mr-1" />
        退出
      </Button>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DEFAULT_WORKSPACE_LAYOUT,
  WORKSPACE_LAYOUT_CHANGE_EVENT,
  WORKSPACE_LAYOUT_STORAGE_KEY,
  isWorkspaceLayout,
  type WorkspaceLayout,
} from "@/lib/workspace-layout";

interface WorkspaceLayoutSwitchProps {
  className?: string;
  iconClassName?: string;
  label?: string;
}

export function WorkspaceLayoutSwitch({ className, iconClassName, label }: WorkspaceLayoutSwitchProps) {
  const t = useTranslations("plan");
  const [value, setValue] = useState<WorkspaceLayout>(DEFAULT_WORKSPACE_LAYOUT);

  useEffect(() => {
    const savedLayout = localStorage.getItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    if (isWorkspaceLayout(savedLayout)) {
      setValue(savedLayout);
    }
  }, []);

  const handleChange = (layout: WorkspaceLayout) => {
    if (layout === value) return;
    setValue(layout);
    localStorage.setItem(WORKSPACE_LAYOUT_STORAGE_KEY, layout);
    document.cookie = `${WORKSPACE_LAYOUT_STORAGE_KEY}=${layout}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new CustomEvent(WORKSPACE_LAYOUT_CHANGE_EVENT, { detail: layout }));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={cn("h-9 w-9", className)}>
          <LayoutGrid className={cn("h-4 w-4", iconClassName)} />
          {label ? <span>{label}</span> : <span className="sr-only">{t("layout")}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => handleChange("top")} className="flex items-center gap-2">
          <span className="flex-1">{t("layoutTop")}</span>
          {value === "top" && <Check className="h-4 w-4" />}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => handleChange("sidebar")}
          className="flex items-center gap-2"
        >
          <span className="flex-1">{t("layoutSidebar")}</span>
          {value === "sidebar" && <Check className="h-4 w-4" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

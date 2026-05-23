"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Palette, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

export interface ThemeDefinition {
  id: string;
  preview: string;
  colors: Record<string, string>;
}

export const themes: ThemeDefinition[] = [
  {
    id: "default",
    preview: "hsl(240, 5.9%, 10%)",
    colors: {
      "--background": "0 0% 100%",
      "--foreground": "240 10% 3.9%",
      "--card": "0 0% 100%",
      "--card-foreground": "240 10% 3.9%",
      "--popover": "0 0% 100%",
      "--popover-foreground": "240 10% 3.9%",
      "--primary": "240 5.9% 10%",
      "--primary-foreground": "0 0% 98%",
      "--secondary": "240 4.8% 95.9%",
      "--secondary-foreground": "240 5.9% 10%",
      "--muted": "240 4.8% 95.9%",
      "--muted-foreground": "240 3.8% 46.1%",
      "--accent": "240 4.8% 95.9%",
      "--accent-foreground": "240 5.9% 10%",
      "--destructive": "0 84.2% 60.2%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "240 5.9% 90%",
      "--input": "240 5.9% 90%",
      "--ring": "240 5.9% 10%",
    },
  },
  {
    id: "ocean",
    preview: "hsl(210, 70%, 45%)",
    colors: {
      "--background": "210 20% 99%",
      "--foreground": "210 70% 10%",
      "--card": "210 20% 99%",
      "--card-foreground": "210 70% 10%",
      "--popover": "210 20% 99%",
      "--popover-foreground": "210 70% 10%",
      "--primary": "210 70% 45%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "210 20% 92%",
      "--secondary-foreground": "210 30% 30%",
      "--muted": "210 20% 92%",
      "--muted-foreground": "210 30% 45%",
      "--accent": "210 20% 92%",
      "--accent-foreground": "210 30% 30%",
      "--destructive": "0 84.2% 60.2%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "210 20% 85%",
      "--input": "210 20% 85%",
      "--ring": "210 70% 45%",
    },
  },
  {
    id: "lavender",
    preview: "hsl(260, 60%, 55%)",
    colors: {
      "--background": "260 20% 99%",
      "--foreground": "260 60% 10%",
      "--card": "260 20% 99%",
      "--card-foreground": "260 60% 10%",
      "--popover": "260 20% 99%",
      "--popover-foreground": "260 60% 10%",
      "--primary": "260 60% 55%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "260 20% 92%",
      "--secondary-foreground": "260 30% 30%",
      "--muted": "260 20% 92%",
      "--muted-foreground": "260 30% 45%",
      "--accent": "260 20% 92%",
      "--accent-foreground": "260 30% 30%",
      "--destructive": "0 84.2% 60.2%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "260 20% 85%",
      "--input": "260 20% 85%",
      "--ring": "260 60% 55%",
    },
  },
  {
    id: "pine",
    preview: "hsl(160, 60%, 40%)",
    colors: {
      "--background": "160 20% 99%",
      "--foreground": "160 60% 10%",
      "--card": "160 20% 99%",
      "--card-foreground": "160 60% 10%",
      "--popover": "160 20% 99%",
      "--popover-foreground": "160 60% 10%",
      "--primary": "160 60% 40%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "160 20% 92%",
      "--secondary-foreground": "160 30% 30%",
      "--muted": "160 20% 92%",
      "--muted-foreground": "160 30% 40%",
      "--accent": "160 20% 92%",
      "--accent-foreground": "160 30% 30%",
      "--destructive": "0 84.2% 60.2%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "160 20% 85%",
      "--input": "160 20% 85%",
      "--ring": "160 60% 40%",
    },
  },
  {
    id: "cherry",
    preview: "hsl(340, 65%, 55%)",
    colors: {
      "--background": "340 20% 99%",
      "--foreground": "340 65% 10%",
      "--card": "340 20% 99%",
      "--card-foreground": "340 65% 10%",
      "--popover": "340 20% 99%",
      "--popover-foreground": "340 65% 10%",
      "--primary": "340 65% 55%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "340 20% 92%",
      "--secondary-foreground": "340 30% 30%",
      "--muted": "340 20% 92%",
      "--muted-foreground": "340 30% 45%",
      "--accent": "340 20% 92%",
      "--accent-foreground": "340 30% 30%",
      "--destructive": "0 84.2% 60.2%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "340 20% 85%",
      "--input": "340 20% 85%",
      "--ring": "340 65% 55%",
    },
  },
  {
    id: "amber",
    preview: "hsl(25, 75%, 50%)",
    colors: {
      "--background": "25 20% 99%",
      "--foreground": "25 75% 10%",
      "--card": "25 20% 99%",
      "--card-foreground": "25 75% 10%",
      "--popover": "25 20% 99%",
      "--popover-foreground": "25 75% 10%",
      "--primary": "25 75% 50%",
      "--primary-foreground": "0 0% 100%",
      "--secondary": "25 20% 92%",
      "--secondary-foreground": "25 30% 30%",
      "--muted": "25 20% 92%",
      "--muted-foreground": "25 30% 45%",
      "--accent": "25 20% 92%",
      "--accent-foreground": "25 30% 30%",
      "--destructive": "0 84.2% 60.2%",
      "--destructive-foreground": "0 0% 98%",
      "--border": "25 20% 85%",
      "--input": "25 20% 85%",
      "--ring": "25 75% 50%",
    },
  },
];

export const THEME_STORAGE_KEY = "planflow-theme";

export function applyTheme(themeId: string) {
  const theme = themes.find((t) => t.id === themeId);
  if (!theme) return;
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.colors)) {
    root.style.setProperty(key, value);
  }
}

interface ThemeSwitchProps {
  triggerClassName?: string;
  triggerIconClassName?: string;
  triggerLabel?: string;
}

export function ThemeSwitch({
  triggerClassName,
  triggerIconClassName,
  triggerLabel,
}: ThemeSwitchProps) {
  const t = useTranslations("theme");
  const [currentTheme, setCurrentTheme] = useState("default");

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && themes.find((t) => t.id === saved)) {
      setCurrentTheme(saved);
      applyTheme(saved);
    }
  }, []);

  const handleSwitch = (themeId: string) => {
    setCurrentTheme(themeId);
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
    applyTheme(themeId);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("h-9 w-9", triggerClassName)}
        >
          <Palette className={cn("h-4 w-4", triggerIconClassName)} />
          {triggerLabel ? <span>{triggerLabel}</span> : <span className="sr-only">{t("switchTheme")}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          {t("switchTheme")}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {themes.map((theme) => (
          <DropdownMenuItem
            key={theme.id}
            onClick={() => handleSwitch(theme.id)}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span
              className="h-4 w-4 rounded-full border shrink-0"
              style={{ backgroundColor: theme.preview }}
            />
            <span className="flex-1">{t(theme.id)}</span>
            {currentTheme === theme.id && (
              <Check className="h-3.5 w-3.5 text-primary shrink-0" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

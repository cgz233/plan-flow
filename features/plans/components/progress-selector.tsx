"use client";

import { cn } from "@/lib/utils";

const PROGRESS_OPTIONS = [0, 25, 50, 75, 100] as const;

interface ProgressSelectorProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function ProgressSelector({ value, onChange, disabled }: ProgressSelectorProps) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-1.5">
      {PROGRESS_OPTIONS.map((progress) => (
        <button
          key={progress}
          type="button"
          disabled={disabled}
          onClick={() => onChange(progress)}
          className={cn(
            "inline-flex items-center justify-center rounded-md font-medium transition-colors",
            "px-2.5 py-1.5 text-xs sm:px-2.5 sm:py-1.5 sm:text-sm",
            value === progress
              ? "bg-primary text-primary-foreground shadow-sm"
              : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
            disabled && "opacity-50 cursor-not-allowed"
          )}
        >
          {progress}%
        </button>
      ))}
    </div>
  );
}

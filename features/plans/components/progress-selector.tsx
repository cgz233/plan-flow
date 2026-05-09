"use client";

import { Slider } from "@/components/ui/slider";

const PROGRESS_STEPS = [0, 25, 50, 75, 100] as const;

interface ProgressSelectorProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export function ProgressSelector({ value, onChange, disabled }: ProgressSelectorProps) {
  return (
    <div className="flex items-center gap-3 min-w-[180px]">
      <Slider
        min={0}
        max={100}
        step={25}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        disabled={disabled}
        className="flex-1"
      />
      <span className="text-sm font-medium text-muted-foreground w-10 text-right tabular-nums">
        {value}%
      </span>
    </div>
  );
}

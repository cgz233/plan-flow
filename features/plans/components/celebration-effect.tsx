"use client";

import { useEffect, useState, useMemo } from "react";
import { useTranslations } from "next-intl";

const CONFETTI_COLORS = [
  "#22c55e", "#3b82f6", "#f59e0b", "#ef4444", "#a855f7",
  "#06b6d4", "#ec4899", "#84cc16",
];

interface ConfettiPiece {
  id: number;
  color: string;
  left: number;
  delay: number;
  duration: number;
  size: number;
  rotation: number;
}

export function CelebrationEffect() {
  const t = useTranslations("task");
  const [visible, setVisible] = useState(true);

  const confetti = useMemo<ConfettiPiece[]>(() =>
    Array.from({ length: 20 }, (_, i) => ({
      id: i,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      left: Math.random() * 100,
      delay: Math.random() * 0.4,
      duration: 1.2 + Math.random() * 0.8,
      size: 4 + Math.random() * 4,
      rotation: Math.random() * 360,
    })),
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10 rounded-xl">
      {/* Confetti particles */}
      {confetti.map((p) => (
        <div
          key={p.id}
          className="absolute top-0 confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.6,
            backgroundColor: p.color,
            borderRadius: 1,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotation}deg)`,
          }}
        />
      ))}

      {/* Subtle green glow */}
      <div className="absolute inset-0 bg-green-400/5 animate-pulse" />

      {/* Toast notification - slides in from top */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 animate-slide-down w-max max-w-[calc(100vw-2rem)]">
        <div className="flex items-center gap-2 bg-white shadow-lg shadow-black/10 border border-green-200 rounded-full px-4 py-2.5 whitespace-nowrap">
          <span className="text-base">✨</span>
          <span className="text-sm font-semibold text-green-700">{t("allCompleted")}</span>
          <span className="text-base">✨</span>
        </div>
      </div>
    </div>
  );
}

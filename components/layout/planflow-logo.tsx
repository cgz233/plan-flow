interface PlanFlowLogoProps {
  className?: string;
  showWordmark?: boolean;
}

export function PlanFlowLogo({ className, showWordmark = true }: PlanFlowLogoProps) {
  return (
    <span className={className}>
      <svg
        aria-hidden="true"
        className="h-9 w-9 shrink-0"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="40" height="40" rx="10" fill="hsl(var(--primary))" />
        <path
          d="M12 12.5C12 11.1193 13.1193 10 14.5 10H25.5C26.8807 10 28 11.1193 28 12.5V27.5C28 28.8807 26.8807 30 25.5 30H14.5C13.1193 30 12 28.8807 12 27.5V12.5Z"
          fill="hsl(var(--primary-foreground))"
          fillOpacity="0.95"
        />
        <path
          d="M15.5 16H24.5"
          stroke="hsl(var(--primary))"
          strokeOpacity="0.5"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M15.5 20H21"
          stroke="hsl(var(--primary))"
          strokeOpacity="0.5"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M15.75 24.15L18.15 26.55L24.75 19.95"
          stroke="hsl(var(--primary))"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10 19.25C7.8 20.45 6.75 22.05 7.1 23.55C7.7 26.25 12.6 27.7 19.2 27.1C27.55 26.35 33.85 22.8 33.15 19.8C32.9 18.7 31.75 17.85 29.9 17.35"
          stroke="hsl(var(--primary-foreground))"
          strokeOpacity="0.7"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && (
        <span className="text-lg font-semibold tracking-tight text-foreground">
          PlanFlow
        </span>
      )}
    </span>
  );
}

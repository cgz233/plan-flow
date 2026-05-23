"use client";

import { PlanFlowLogo } from "@/components/layout/planflow-logo";

interface HomeLinkProps {
  locale: string;
}

export function HomeLink({ locale }: HomeLinkProps) {
  return (
    <a
      href={`/${locale}`}
      onClick={(e) => {
        e.preventDefault();
        window.location.href = `/${locale}`;
      }}
      className="inline-flex cursor-pointer items-center gap-2.5"
      aria-label="PlanFlow home"
    >
      <PlanFlowLogo className="inline-flex items-center gap-2.5" />
    </a>
  );
}

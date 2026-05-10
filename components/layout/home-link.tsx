"use client";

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
      className="text-lg font-semibold tracking-tight cursor-pointer"
    >
      PlanFlow
    </a>
  );
}

'use client';
// (app) 탭 화면 공통 헤더 — IBM Carbon 간격 토큰($spacing-01~$spacing-13) & 반경 토큰(--radius-panel).
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function PageHero({
  eyebrow,
  title,
  description,
  actions,
  leading,
  actionsInlineMobile = false,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  leading?: ReactNode;
  actionsInlineMobile?: boolean;
}) {
  return (
    <div className="px-[var(--spacing-05)] pt-[var(--spacing-04)]">
      <div className="relative rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)] text-ink">
        <div
          aria-hidden="true"
          className="diner-glow pointer-events-none absolute inset-0 overflow-hidden rounded-[var(--radius-panel)] opacity-70"
        />
        <div className="relative min-w-0">
          <div className="flex items-center justify-between gap-[var(--spacing-03)]">
            <div className="flex min-w-0 items-center gap-[var(--spacing-03)]">
              {leading ? <div className="shrink-0">{leading}</div> : null}
              <p className="flex min-w-0 items-center gap-[var(--spacing-03)] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
                {!leading ? (
                  <span aria-hidden="true" className="amber-dot inline-block h-[var(--spacing-03)] w-[var(--spacing-03)] shrink-0 rounded-full bg-brand" />
                ) : null}
                <span className="truncate">{eyebrow}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-[var(--spacing-03)]">
              {actions && actionsInlineMobile ? actions : null}
              <ThemeToggle compact />
            </div>
          </div>
          <h1 className="mt-[var(--spacing-03)] text-xl font-bold leading-[1.25] tracking-[-0.02em] text-ink">
            {title}
          </h1>
          {description ? (
            <p className="mt-[var(--spacing-02)] text-[12px] font-medium leading-[1.4] text-ink-muted">
              {description}
            </p>
          ) : null}
          {actions && !actionsInlineMobile ? (
            <div className="mt-[var(--spacing-05)]">{actions}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

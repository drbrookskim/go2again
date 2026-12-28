'use client';
// WF 0-1 하단 탭: 홈 · 기록 · 친구 · MY. 탐색·저장 탭은 없다. 숫자 배지를 두지 않는다.
import Link from 'next/link';
import { SketchFriends, SketchHome, SketchLog, SketchUser } from '@/components/ui/SketchIcons';
import { TABS, type TabKey } from '@/lib/app-chrome';

const TAB_ICONS: Record<TabKey, React.ComponentType<{ size?: number; className?: string }>> = {
  home: SketchHome,
  records: SketchLog,
  friends: SketchFriends,
  me: SketchUser,
};

export function BottomTabs({ active }: { active: TabKey | null }) {
  return (
    <nav
      aria-label="하단 탭"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-line bg-surface/95 ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="grid h-[var(--spacing-10)] grid-cols-5">
        <li className="flex">
          <Link
            href="/"
            title="첫 페이지"
            aria-label="첫 페이지로 이동"
            className="relative flex min-h-[var(--spacing-09)] flex-1 cursor-pointer flex-col items-center justify-center gap-[var(--spacing-02)] whitespace-nowrap font-semibold text-ink-muted transition hover:bg-surface-2/60 hover:text-ink active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle cx="12" cy="12" r="8.5" />
              <path d="M9.5 14.5 11 11l3.5-1.5L13 13l-3.5 1.5Z" />
            </svg>
            <span className="text-[11px] leading-[1.2] tracking-[-0.01em]">처음</span>
          </Link>
        </li>
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          const Icon = TAB_ICONS[tab.key];
          return (
            <li key={tab.key} className="flex">
              <Link
                href={tab.href}
                title={tab.label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[var(--spacing-09)] flex-1 cursor-pointer flex-col items-center justify-center gap-[var(--spacing-02)] whitespace-nowrap transition hover:bg-surface-2/60 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${
                  isActive ? 'font-bold text-brand' : 'font-semibold text-ink-muted hover:text-ink'
                }`}
              >
                {isActive ? (
                  <span aria-hidden="true" className="absolute inset-x-[var(--spacing-06)] top-0 h-[var(--spacing-01)] rounded-b-full bg-brand" />
                ) : null}
                <Icon size={20} />
                <span className="text-[11px] leading-[1.2] tracking-[-0.01em]">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

'use client';
// WF 0-1 하단 탭: 홈 · MY · 기록 · 친구 · 설정. 탐색·저장 탭은 없다. 숫자 배지를 두지 않는다.
import Link from 'next/link';
import {
  SketchNavBookmark,
  SketchNavHeart,
  SketchNavHome,
  SketchNavSettings,
  SketchNavShare,
} from '@/components/ui/SketchIcons';
import { TABS, type TabKey } from '@/lib/app-chrome';

const TAB_ICONS: Record<TabKey, React.ComponentType<{ size?: number; className?: string }>> = {
  home: SketchNavHeart,
  records: SketchNavBookmark,
  friends: SketchNavShare,
  me: SketchNavSettings,
};

export function BottomTabs({ active }: { active: TabKey | 'welcome' | null }) {
  const isWelcomeActive = active === 'welcome';
  return (
    <nav
      aria-label="하단 탭"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] [transform:translateZ(0)] border-t border-line bg-surface ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] pb-[var(--bottom-safe)] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[var(--spacing-07)] after:bg-surface"
    >
      <ul className="grid h-[var(--spacing-10)] grid-cols-5">
        <li className="flex">
          <Link
            href="/"
            title="홈"
            aria-label="홈으로 이동"
            aria-current={isWelcomeActive ? 'page' : undefined}
            className={`relative flex min-h-[var(--spacing-09)] flex-1 cursor-pointer flex-col items-center justify-center gap-[var(--spacing-02)] whitespace-nowrap transition hover:bg-surface-2/60 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ${
              isWelcomeActive ? 'font-bold text-brand' : 'font-semibold text-ink-muted hover:text-ink'
            }`}
          >
            {isWelcomeActive ? (
              <span aria-hidden="true" className="absolute inset-x-[var(--spacing-06)] top-0 h-[var(--spacing-01)] rounded-b-full bg-brand" />
            ) : null}
            <SketchNavHome size={20} />
            <span className="text-[11px] leading-[1.2] tracking-[-0.01em]">홈</span>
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

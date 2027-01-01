'use client';
// 홈 화면 하단 인터랙티브 데모 지연 로드 + 접기/펼치기 래퍼.
// 구현된 실제 기능(북마크 기록 · MY 공유 범위/3D 플립 · 친구 한줄 메모/지도 앱 이동)을 미리 체험한다.
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Skeleton } from '@/components/states/Skeleton';

const AppWalkthroughDemo = dynamic(
  () => import('./AppWalkthroughDemo').then((m) => m.AppWalkthroughDemo),
  {
    ssr: false,
    loading: () => (
      <div className="py-[var(--spacing-04)]">
        <Skeleton />
      </div>
    ),
  },
);

export function HomeDemoDisclosure({
  ctaHref,
  defaultOpen = false,
}: {
  ctaHref: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div id="how" className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="home-demo-panel"
        onClick={() => setOpen((v) => !v)}
        className="group flex min-h-[var(--spacing-10)] w-full cursor-pointer items-center justify-between gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)] text-start text-ink transition hover:bg-surface-2/70 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
      >
        <span className="min-w-0">
          <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brand">
            INTERACTIVE DEMO
          </span>
          <span className="mt-[var(--spacing-01)] block text-sm font-bold leading-[1.3] text-ink">
            고고맛집 미리 체험하기
          </span>
          <span className="mt-[var(--spacing-01)] block text-[12px] font-medium leading-[1.35] text-ink-muted">
            {open ? '탭해서 접기' : '북마크 기록 · MY 공유 범위 · 친구 한줄 메모를 직접 눌러 볼 수 있어요'}
          </span>
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 text-ink-muted transition-transform duration-200 group-hover:text-brand ${
            open ? 'rotate-180 text-brand' : ''
          }`}
        >
          <path
            d="M6.5 9.5L12 15L17.5 9.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open ? (
        <div
          id="home-demo-panel"
          className="border-t border-line/70 p-[var(--spacing-04)]"
        >
          <AppWalkthroughDemo ctaHref={ctaHref} />
        </div>
      ) : null}
    </div>
  );
}

'use client';
// REQ-01 공통 체크인 FAB `[ + 다녀왔어요 ]` — 우측 하단 플로팅 액션 버튼.
// 스크롤 시에도 코너에 고정되며, 마지막 행과 겹치지 않도록 AppShell 하단 여백과 연동한다.
// 호버·키보드 포커스 시 툴팁으로 액션 이름을 안내한다.
import { useCheckin } from '@/components/checkin/CheckinProvider';
import type { EntryPoint } from '@/types/api';

export const CHECKIN_CTA_LABEL = '다녀왔어요';

export function CheckinCta({ entryPoint }: { entryPoint: EntryPoint }) {
  const { openCheckin } = useCheckin();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--spacing-10)+var(--spacing-04)+var(--bottom-safe))] z-30 mx-auto flex w-full max-w-[480px] justify-end px-[var(--spacing-05)] pe-[max(var(--spacing-05),env(safe-area-inset-right))]">
      <button
        type="button"
        onClick={() => openCheckin(entryPoint)}
        aria-label={CHECKIN_CTA_LABEL}
        aria-describedby="checkin-fab-tooltip"
        title={`${CHECKIN_CTA_LABEL} · 방문 기록 남기기`}
        className="pointer-events-auto group relative inline-flex h-[52px] min-w-[52px] cursor-pointer items-center justify-center gap-[var(--spacing-02)] rounded-full bg-accent px-[var(--spacing-05)] text-sm font-bold leading-none text-accent-ink shadow-[0_12px_28px_-6px_rgba(235,88,55,0.55),0_4px_12px_-2px_rgba(0,0,0,0.35)] transition-all duration-150 hover:-translate-y-0.5 hover:bg-accent-strong hover:shadow-[0_16px_32px_-6px_rgba(235,88,55,0.65),0_6px_16px_-2px_rgba(0,0,0,0.4)] active:translate-y-0 active:scale-[0.97] active:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-brand"
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 transition-transform duration-150 group-hover:rotate-90"
        >
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
        <span className="hidden whitespace-nowrap min-[340px]:inline">
          {CHECKIN_CTA_LABEL}
        </span>

        {/* 호버 · 키보드 포커스 시 액션 이름 툴팁 */}
        <span
          id="checkin-fab-tooltip"
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-lg border border-line bg-canvas/95 px-2.5 py-1 text-[11px] font-bold leading-tight text-ink opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          {CHECKIN_CTA_LABEL} · 방문 기록 남기기
        </span>
      </button>
    </div>
  );
}

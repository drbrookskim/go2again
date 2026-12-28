'use client';

export function GraphViewportBar({
  zoom,
  onZoomOut,
  onZoomIn,
  onFitAll,
  settingsOpen,
  onToggleSettings,
  scopeLabel,
  className = '',
}: {
  zoom: number;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFitAll?: () => void;
  settingsOpen?: boolean;
  onToggleSettings?: () => void;
  scopeLabel: string;
  className?: string;
}) {
  return (
    <div
      role="toolbar"
      aria-label={`${scopeLabel} 뷰포트 컨트롤`}
      className={`inline-flex items-center gap-1 rounded-full bg-surface/92 px-2 py-1 shadow-float ring-1 ring-line/60 backdrop-blur ${className}`}
    >
      <div className="inline-flex items-center gap-0.5">
        <button
          type="button"
          aria-label={`${scopeLabel} 축소`}
          title="축소"
          onClick={onZoomOut}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-base font-bold text-ink transition hover:bg-surface-2 lg:h-8 lg:w-8 lg:text-sm"
        >
          −
        </button>
        <span
          aria-label="현재 배율"
          className="min-w-10 select-none text-center font-mono text-[11px] font-semibold tabular-nums text-ink-muted"
        >
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label={`${scopeLabel} 확대`}
          title="확대"
          onClick={onZoomIn}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-base font-bold text-ink transition hover:bg-surface-2 lg:h-8 lg:w-8 lg:text-sm"
        >
          +
        </button>
      </div>

      <span aria-hidden="true" className="h-4 w-px bg-line/70" />

      {/* 전체 보기 (제공 시 단일 아이콘 버튼) */}
      {onFitAll ? (
        <button
          type="button"
          aria-label={`${scopeLabel} 전체 보기`}
          title="전체 보기"
          onClick={onFitAll}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink transition hover:bg-brand-soft hover:text-brand lg:h-8 lg:w-8"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          </svg>
        </button>
      ) : null}

      {/* 설정 (아이콘 버튼) */}
      {onToggleSettings ? (
        <button
          type="button"
          aria-label={`${scopeLabel} 설정`}
          title="그래프 설정"
          aria-expanded={settingsOpen}
          onClick={onToggleSettings}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition lg:h-8 lg:w-8 ${
            settingsOpen ? 'bg-brand text-brand-ink' : 'text-ink hover:bg-surface-2'
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

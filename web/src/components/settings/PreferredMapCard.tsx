'use client';
// Settings(/me) — 자주 사용하는 지도 앱 설정(접기/펼치기 트리 구조).
// 선택 값은 브라우저 localStorage에 저장되며 장소 상세(S-04)에서 선택 외 지도 앱은 disabled 처리된다.
import { useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver, SketchPin } from '@/components/ui/SketchIcons';
import { EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';
import { usePreferredMap } from '@/lib/preferred-map';
import type { ExternalMapTarget } from '@/types/api';

const MAP_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;

const OPTIONS: ReadonlyArray<{ value: ExternalMapTarget | null; label: string; desc: string }> = [
  ...EXTERNAL_MAP_TARGETS.map((t) => ({
    value: t,
    label: EXTERNAL_MAP_LABELS[t],
    desc: `길찾기를 ${EXTERNAL_MAP_LABELS[t]}로 열고, 상세에서는 이 앱만 활성화돼요`,
  })),
  {
    value: null,
    label: '설정 안 함 (모두 사용)',
    desc: '장소 상세에서 3개 지도 앱을 모두 눌러 볼 수 있어요 (길찾기는 네이버 지도)',
  },
];

export function PreferredMapCard() {
  const [preferred, setPreferred] = usePreferredMap();
  const [open, setOpen] = useState(false);
  const { showToast } = useToast();

  function select(next: ExternalMapTarget | null) {
    setPreferred(next);
    showToast(
      next
        ? `자주 사용하는 지도 앱을 ${EXTERNAL_MAP_LABELS[next]}로 설정했어요`
        : '지도 앱 설정을 해제했어요',
    );
  }

  const currentLabel = preferred ? EXTERNAL_MAP_LABELS[preferred] : '모두 사용';

  return (
    <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="preferred-map-tree"
        onClick={() => setOpen((v) => !v)}
        className="group flex min-h-[var(--spacing-10)] w-full cursor-pointer items-center justify-between gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)] text-start text-ink transition hover:bg-surface-2/70 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
      >
        <span className="flex min-w-0 items-center gap-[var(--spacing-04)]">
          <span className="flex h-[var(--spacing-08)] w-[var(--spacing-08)] shrink-0 items-center justify-center rounded-[var(--radius-nested)] bg-brand-soft text-brand">
            <SketchPin size={20} />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold leading-[1.3] text-ink">자주 사용하는 지도 앱</span>
            <span className="mt-[var(--spacing-01)] block text-[12px] font-medium leading-[1.35] text-ink-muted">
              현재 선택: <strong className="font-semibold text-brand">{currentLabel}</strong>
            </span>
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

      <div
        id="preferred-map-tree"
        aria-hidden={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <fieldset
            disabled={!open}
            className={`border-t border-line/70 px-[var(--spacing-05)] pb-[var(--spacing-05)] pt-[var(--spacing-03)] transition-transform duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              open ? 'translate-y-0' : '-translate-y-2'
            }`}
          >
            <legend className="sr-only">자주 사용하는 지도 앱</legend>
            <ul role="tree" aria-label="지도 앱 목록" className="flex flex-col">
              {OPTIONS.map((o, idx) => {
                const selected = preferred === o.value;
                const isLast = idx === OPTIONS.length - 1;
                const id = o.value ?? 'none';
                const Icon = o.value ? MAP_ICONS[o.value] : SketchPin;
                return (
                  <li
                    key={id}
                    role="treeitem"
                    aria-selected={selected}
                    className="relative pl-[var(--spacing-06)] pt-[var(--spacing-02)]"
                  >
                    {/* 트리 세로선(마지막 항목은 분기점까지만 표시) */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-[var(--spacing-04)] top-0 w-px bg-line ${
                        isLast ? 'h-[28px]' : 'bottom-0'
                      }`}
                    />
                    {/* 트리 가로 분기선 */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-[var(--spacing-04)] top-[28px] h-px w-[var(--spacing-04)] bg-line"
                    />
                    <label
                      className={`flex min-h-[var(--spacing-09)] cursor-pointer items-start gap-[var(--spacing-03)] rounded-[var(--radius-control)] border px-[var(--spacing-04)] py-[var(--spacing-03)] transition focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-brand ${
                        selected
                          ? 'border-brand/60 bg-brand-soft text-ink'
                          : 'border-line bg-surface-2/50 hover:border-brand/40 hover:bg-surface-2'
                      }`}
                    >
                      <input
                        type="radio"
                        name="preferred-map-app"
                        value={id}
                        checked={selected}
                        onChange={() => select(o.value)}
                        className="mt-[var(--spacing-01)] h-[var(--spacing-04)] w-[var(--spacing-04)] shrink-0 accent-[var(--brand)]"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="flex items-center gap-[var(--spacing-02)] text-[13px] font-bold leading-[1.3] text-ink">
                          <Icon size={14} className={selected ? 'text-brand' : 'text-ink-muted'} />
                          <span>{o.label}</span>
                        </span>
                        <span className="mt-[var(--spacing-01)] text-[11px] font-medium leading-[1.35] text-ink-muted">
                          {o.desc}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        </div>
      </div>
    </div>
  );
}

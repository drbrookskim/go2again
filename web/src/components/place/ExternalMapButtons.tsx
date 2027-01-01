'use client';
// WF 0-3 외부 지도 연결(S-04) — 메뉴명 '지도연결'.
// - 설정에서 특정 지도 앱 지정 시: 해당 지도만 Connected 상태 표시(나머지 비활성)
// - 설정에서 모두 사용(null) 시: 선택한 지도에 연결 중 → Connected 모션 후 외부 지도 앱 열기
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS, type DeeplinkPlace } from '@/lib/deeplink';
import { usePreferredMap } from '@/lib/preferred-map';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver, SketchPin } from '@/components/ui/SketchIcons';
import { activeSessionId, trackClient } from '@/lib/track-client';
import type { ExternalMapTarget } from '@/types/api';

const MAP_SKETCH_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;

const MAP_BUTTON_BASE =
  'relative inline-flex min-h-[54px] w-full min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-[var(--radius-control)] border px-[var(--spacing-02)] py-[var(--spacing-02)] text-xs font-semibold leading-none tracking-[-0.01em] transition-all duration-200 active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export function ExternalMapButtons({ placeId, place }: { placeId: string; place: DeeplinkPlace }) {
  const [preferred] = usePreferredMap();
  const [connecting, setConnecting] = useState<ExternalMapTarget | null>(null);
  const [connectedNow, setConnectedNow] = useState<ExternalMapTarget | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  function trackOpen(target: ExternalMapTarget) {
    trackClient(
      'external_map_opened',
      { place_id: placeId, target_app: target, source: 'place_detail', session_id: activeSessionId() },
      { beacon: true },
    );
  }

  function handleAllModeClick(e: React.MouseEvent<HTMLAnchorElement>, target: ExternalMapTarget, url: string) {
    trackOpen(target);
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return; // 기본 <a> 이동 즉시 실행

    e.preventDefault();
    if (connecting) return;

    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];

    setConnecting(target);
    setConnectedNow(null);

    const t1 = window.setTimeout(() => {
      setConnecting(null);
      setConnectedNow(target);
      const win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) {
        window.location.assign(url);
      }
    }, 360);

    const t2 = window.setTimeout(() => {
      setConnectedNow(null);
    }, 1600);

    timersRef.current.push(t1, t2);
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-03)]">
      {/* 메뉴명: 지도연결 */}
      <div className="flex items-center justify-between gap-[var(--spacing-02)]">
        <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
          <SketchPin size={15} className="text-brand" />
          지도연결
        </span>
        <Link
          href="/me"
          className="text-[11px] font-semibold text-ink-muted underline-offset-2 transition hover:text-brand hover:underline"
        >
          {preferred ? `${EXTERNAL_MAP_LABELS[preferred]} 고정 · 변경` : '모두 사용 · 설정'}
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-[var(--spacing-02)]">
        {EXTERNAL_MAP_TARGETS.map((target) => {
          const url = buildExternalMapUrl(target, place);
          const disabled = preferred !== null && preferred !== target;
          const isFixedConnected = preferred === target;
          const isConnecting = connecting === target;
          const isTempConnected = connectedNow === target;
          const showConnected = isFixedConnected || isTempConnected;
          const MapIcon = MAP_SKETCH_ICONS[target];

          if (disabled) {
            return (
              <button
                key={target}
                type="button"
                disabled
                aria-disabled="true"
                className={`${MAP_BUTTON_BASE} cursor-not-allowed border-line/60 bg-surface-2/35 text-ink-muted opacity-40 active:scale-100`}
              >
                <span className="inline-flex items-center gap-1">
                  <MapIcon size={13} className="shrink-0" />
                  <span className="truncate">{EXTERNAL_MAP_LABELS[target]}</span>
                </span>
                <span className="text-[9px] font-medium text-ink-muted/70">미연결</span>
              </button>
            );
          }

          return (
            <a
              key={target}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-busy={isConnecting || undefined}
              onClick={(e) => {
                if (preferred === null) {
                  handleAllModeClick(e, target, url);
                } else {
                  trackOpen(target);
                }
              }}
              className={`${MAP_BUTTON_BASE} cursor-pointer ${
                isConnecting
                  ? 'border-[#34d17a]/70 bg-[#34d17a]/12 text-ink shadow-[0_0_0_2px_rgba(52,209,122,0.18)]'
                  : showConnected
                    ? 'border-[#34d17a]/65 bg-[#34d17a]/10 text-ink hover:border-[#34d17a] hover:bg-[#34d17a]/16'
                    : 'border-line bg-surface-2/75 text-ink hover:border-brand/55 hover:bg-brand-soft/50 hover:text-brand'
              }`}
            >
              {/* 연결 중 파동 모션 */}
              {isConnecting ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-[#34d17a]/20 to-transparent"
                />
              ) : null}

              <span className="relative inline-flex items-center gap-1">
                <MapIcon size={13} className="shrink-0" />
                <span className="truncate">{EXTERNAL_MAP_LABELS[target]}</span>
              </span>

              {isConnecting ? (
                <span className="relative inline-flex items-center gap-1 text-[10px] font-bold text-[#34d17a]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 animate-spin rounded-full border-[1.5px] border-[#34d17a] border-t-transparent"
                  />
                  <span>연결 중…</span>
                </span>
              ) : showConnected ? (
                <span className="relative inline-flex items-center gap-1 text-[10px] font-bold text-[#34d17a]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 rounded-full bg-[#34d17a] shadow-[0_0_6px_rgba(52,209,122,0.85)]"
                  />
                  <span>Connected</span>
                </span>
              ) : (
                <span className="relative text-[10px] font-medium text-ink-muted">연결하기</span>
              )}
            </a>
          );
        })}
      </div>

      {preferred ? (
        <p className="sr-only">
          자주 사용하는 지도 앱({EXTERNAL_MAP_LABELS[preferred]})만 활성화돼 있어요
        </p>
      ) : null}
    </div>
  );
}

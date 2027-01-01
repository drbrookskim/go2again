'use client';
// WF 0-3 외부 지도 바로가기(S-04) — REQ-07 AC-3·AC-4, D-08.
// - 연결된 지도(preferred === target): 플러그가 결합된 '연결됨'(초록 LED) 상태 표시.
// - 미연결된 지도: 플러그가 분리된 '연결하기' 상태 표시.
// - 전체 사용 기준(preferred === null)에서 사용자가 지도를 선택하면 분리 → 결합 모션(420ms)을 보여 준 뒤 지도 페이지로 연결한다.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS, type DeeplinkPlace } from '@/lib/deeplink';
import { usePreferredMap } from '@/lib/preferred-map';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver } from '@/components/ui/SketchIcons';
import { activeSessionId, trackClient } from '@/lib/track-client';
import type { ExternalMapTarget } from '@/types/api';

const MAP_SKETCH_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;

/** 플러그 분리(미연결) ↔ 결합(연결됨) 스프링 모션 아이콘 */
function PlugConnectGraphic({ connected }: { connected: boolean }) {
  return (
    <svg
      width="56"
      height="22"
      viewBox="0 0 64 26"
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      {/* 좌측 플러그(케이블 + 본체 + 2핀) */}
      <g
        style={{
          transformOrigin: '26px 13px',
          transform: connected
            ? 'translate(0px, 0px) rotate(0deg)'
            : 'translate(-5.5px, 1px) rotate(-13deg)',
        }}
        className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none"
      >
        {/* 좌측 케이블 */}
        <path
          d={connected ? 'M2 13H15' : 'M2 15C6 15 9 13 15 13'}
          stroke="#8e9199"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* 케이블 넥 */}
        <rect x="13" y="9.5" width="4" height="7" rx="1.5" fill="#8e9199" />
        {/* 플러그 핀 (결합 시 소켓 안으로 쏙 들어감) */}
        <g
          style={{ opacity: connected ? 0 : 1 }}
          className="transition-opacity duration-200"
        >
          <rect x="29" y="9.5" width="5.5" height="7" rx="1" fill="#a2a5ad" />
          <rect x="31" y="11" width="2" height="1.4" rx="0.5" fill="#2c2e33" />
          <rect x="31" y="13.6" width="2" height="1.4" rx="0.5" fill="#2c2e33" />
        </g>
        {/* 플러그 화이트 바디 */}
        <path
          d="M17 7.5C17 6.4 17.9 5.5 19 5.5H30V20.5H19C17.9 20.5 17 19.6 17 18.5V7.5Z"
          fill="#f5f5f7"
        />
        {/* 바디 링 라인 */}
        <rect x="26.5" y="5.5" width="1.6" height="15" fill="#d4d6dc" />
      </g>

      {/* 우측 소켓(화이트 바디 + 상태 LED + 우측 케이블) */}
      <g
        style={{
          transformOrigin: '38px 13px',
          transform: connected
            ? 'translate(0px, 0px) rotate(0deg)'
            : 'translate(5.5px, 1px) rotate(13deg)',
        }}
        className="transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none"
      >
        {/* 우측 케이블 */}
        <path
          d={connected ? 'M47 13H62' : 'M47 13C52 13 56 15 62 15'}
          stroke="#8e9199"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* 케이블 넥 */}
        <rect x="45" y="9.5" width="4" height="7" rx="1.5" fill="#8e9199" />
        {/* 소켓 화이트 바디 */}
        <path
          d="M32 5.5H43C44.1 5.5 45 6.4 45 7.5V18.5C45 19.6 44.1 20.5 43 20.5H32V5.5Z"
          fill="#f5f5f7"
        />
        {/* 소켓 링 라인 */}
        <rect x="33.9" y="5.5" width="1.6" height="15" fill="#d4d6dc" />
        {/* 상태 LED (미연결: 회색 / 연결됨: 에메랄드 초록) */}
        <circle
          cx="40.2"
          cy="13"
          r="2.1"
          fill={connected ? '#34d17a' : '#8a8d94'}
          className="transition-colors duration-200"
        />
      </g>
    </svg>
  );
}

const CARD_BASE =
  'group relative flex min-h-[78px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] border px-2 py-2.5 text-center transition-all duration-200 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export function ExternalMapButtons({ placeId, place }: { placeId: string; place: DeeplinkPlace }) {
  const [preferred] = usePreferredMap();
  const [connectingTarget, setConnectingTarget] = useState<ExternalMapTarget | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function trackOpen(target: ExternalMapTarget) {
    trackClient(
      'external_map_opened',
      { place_id: placeId, target_app: target, source: 'place_detail', session_id: activeSessionId() },
      { beacon: true },
    );
  }

  function handleLinkClick(e: React.MouseEvent<HTMLAnchorElement>, target: ExternalMapTarget, href: string) {
    // 이미 연결된 기본 지도 앱이면 바로 이동
    if (preferred === target) {
      trackOpen(target);
      return;
    }
    // 전체 사용 기준(preferred === null)에서는 미연결 → 연결 모션을 보여 준 뒤 지도 페이지로 이동
    e.preventDefault();
    if (connectingTarget) return;
    setConnectingTarget(target);
    trackOpen(target);

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const opened = window.open(href, '_blank', 'noopener,noreferrer');
      if (!opened) window.location.assign(href);
      setConnectingTarget(null);
      timerRef.current = null;
    }, 420);
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-03)]">
      <div className="grid grid-cols-3 gap-[var(--spacing-02)]">
        {EXTERNAL_MAP_TARGETS.map((target) => {
          const disabled = preferred !== null && preferred !== target;
          const isConnected = preferred === target || connectingTarget === target;
          const MapIcon = MAP_SKETCH_ICONS[target];
          const href = buildExternalMapUrl(target, place);

          if (disabled) {
            return (
              <button
                key={target}
                type="button"
                disabled
                aria-disabled="true"
                className={`${CARD_BASE} cursor-not-allowed border-line/60 bg-surface-2/35 text-ink-muted opacity-50 active:scale-100`}
              >
                <PlugConnectGraphic connected={false} />
                <span className="flex items-center gap-1 text-[11px] font-bold leading-tight text-ink-muted">
                  <MapIcon size={12} className="shrink-0" />
                  <span className="truncate">{EXTERNAL_MAP_LABELS[target]}</span>
                </span>
                <span className="text-[10px] font-medium leading-none text-ink-muted/80">
                  연결하기
                </span>
              </button>
            );
          }

          return (
            <a
              key={target}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleLinkClick(e, target, href)}
              className={`${CARD_BASE} cursor-pointer ${
                isConnected
                  ? 'border-[#34d17a]/45 bg-[#34d17a]/10 text-ink hover:border-[#34d17a]/70 hover:bg-[#34d17a]/15'
                  : 'border-line bg-surface-2/65 text-ink hover:border-brand/55 hover:bg-surface-2'
              }`}
            >
              <PlugConnectGraphic connected={isConnected} />
              <span className="flex items-center gap-1 text-[11px] font-bold leading-tight text-ink">
                <MapIcon size={12} className={`shrink-0 ${isConnected ? 'text-[#34d17a]' : 'text-brand'}`} />
                <span className="truncate">{EXTERNAL_MAP_LABELS[target]}</span>
              </span>
              <span
                className={`text-[10px] font-semibold leading-none transition-colors duration-200 ${
                  isConnected ? 'text-[#34d17a]' : 'text-ink-muted group-hover:text-ink'
                }`}
              >
                {isConnected ? '연결됨' : '연결하기'}
              </span>
            </a>
          );
        })}
      </div>
      {preferred ? (
        <p className="text-xs leading-[1.45] text-ink-muted">
          자주 사용하는 지도 앱({EXTERNAL_MAP_LABELS[preferred]})만 활성화돼 있어요 ·{' '}
          <Link href="/me" className="whitespace-nowrap font-semibold text-brand underline underline-offset-2">
            설정에서 변경
          </Link>
        </p>
      ) : null}
    </div>
  );
}

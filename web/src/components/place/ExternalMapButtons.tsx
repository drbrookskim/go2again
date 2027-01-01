'use client';
// WF 0-3 외부 지도 바로가기(S-04에서만) — REQ-07 AC-3·AC-4, D-08. 3개 같은 크기.
// - 자주 사용하는 지도 앱(preferred)이 설정된 경우: 선택된 앱은 '연결됨'(플러그 결합 + 그린 LED), 나머지는 '미연결'(분리된 플러그, disabled).
// - 전체 사용(preferred === null)인 경우: 미연결 상태로 표시되며, 탭 시 플러그가 결합되는 모션(첨부2→첨부3) 후 지도 페이지로 연결한다.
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

const CONNECT_ANIM_MS = 460;

/** 첨부2(미연결: 기울어진 분리 플러그) ↔ 첨부3(연결됨: 수평 결합 플러그 + 그린 LED) 애니메이션 SVG */
function PlugConnectGraphic({ connected }: { connected: boolean }) {
  return (
    <svg
      width="68"
      height="22"
      viewBox="0 0 84 26"
      fill="none"
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      {/* 좌측 플러그(수컷) + 케이블 */}
      <g
        style={{
          transformOrigin: '36px 13px',
          transform: connected ? 'translate(0px, 0px) rotate(0deg)' : 'translate(-6px, 0.5px) rotate(-11deg)',
          transition: 'transform 380ms cubic-bezier(0.22, 1.28, 0.36, 1)',
        }}
      >
        {/* 케이블 */}
        <path
          d={connected ? 'M 2 13 L 22 13' : 'M 2 15 Q 10 9 22 13'}
          stroke="#8c8c92"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* 넥 */}
        <rect x="20" y="10" width="4" height="6" rx="1.5" fill="#9a9aa0" />
        {/* 플러그 핀(결합 시 소켓 안으로 자연스럽게 삽입) */}
        <rect
          x="39"
          y="9.5"
          width="6.5"
          height="7"
          rx="1.2"
          fill="#9a9aa0"
          style={{
            opacity: connected ? 0 : 1,
            transition: 'opacity 180ms ease',
          }}
        />
        <rect
          x="41.5"
          y="11"
          width="2.2"
          height="1.3"
          rx="0.5"
          fill="#26262a"
          style={{ opacity: connected ? 0 : 1, transition: 'opacity 180ms ease' }}
        />
        <rect
          x="41.5"
          y="13.7"
          width="2.2"
          height="1.3"
          rx="0.5"
          fill="#26262a"
          style={{ opacity: connected ? 0 : 1, transition: 'opacity 180ms ease' }}
        />
        {/* 좌측 플러그 바디 */}
        <path
          d="M 29 6.5 H 40.5 V 19.5 H 29 C 25.5 19.5 23.5 17.2 23.5 13 C 23.5 8.8 25.5 6.5 29 6.5 Z"
          fill="currentColor"
          className="text-ink"
        />
        {/* 은은한 이음새 라인 */}
        <rect x="37" y="6.5" width="1.6" height="13" fill="#b4b4ba" opacity="0.55" />
      </g>

      {/* 우측 소켓(암컷) + 상태 LED + 케이블 */}
      <g
        style={{
          transformOrigin: '48px 13px',
          transform: connected ? 'translate(0px, 0px) rotate(0deg)' : 'translate(6px, 0.5px) rotate(11deg)',
          transition: 'transform 380ms cubic-bezier(0.22, 1.28, 0.36, 1)',
        }}
      >
        {/* 케이블 */}
        <path
          d={connected ? 'M 62 13 L 82 13' : 'M 62 13 Q 72 17 82 11'}
          stroke="#8c8c92"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* 넥 */}
        <rect x="60" y="10" width="4" height="6" rx="1.5" fill="#9a9aa0" />
        {/* 우측 소켓 바디 */}
        <path
          d="M 42 6.5 H 55 C 58.5 6.5 60.5 8.8 60.5 13 C 60.5 17.2 58.5 19.5 55 19.5 H 42 V 6.5 Z"
          fill="currentColor"
          className="text-ink"
        />
        {/* 이음새 라인 */}
        <rect x="44" y="6.5" width="1.6" height="13" fill="#b4b4ba" opacity="0.55" />
        {/* 상태 표시 점 (미연결: 회색 / 연결됨: 에메랄드 그린) */}
        <circle
          cx="52"
          cy="13"
          r="2.4"
          fill={connected ? '#34d17a' : '#7a7a82'}
          style={{ transition: 'fill 260ms ease' }}
        />
      </g>
    </svg>
  );
}

const CARD_BASE =
  'group relative flex min-h-[76px] w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-2.5 text-center transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export function ExternalMapButtons({ placeId, place }: { placeId: string; place: DeeplinkPlace }) {
  const [preferred] = usePreferredMap();
  const [connectingTarget, setConnectingTarget] = useState<ExternalMapTarget | null>(null);
  const timerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  function openExternalMap(target: ExternalMapTarget, url: string) {
    trackClient(
      'external_map_opened',
      { place_id: placeId, target_app: target, source: 'place_detail', session_id: activeSessionId() },
      { beacon: true },
    );
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) {
      window.location.href = url;
    }
  }

  function handleAllModeClick(e: React.MouseEvent<HTMLAnchorElement>, target: ExternalMapTarget, url: string) {
    // 이미 연결된 기본 지도 앱(preferred === target)이면 즉시 연결
    if (preferred === target) {
      trackClient(
        'external_map_opened',
        { place_id: placeId, target_app: target, source: 'place_detail', session_id: activeSessionId() },
        { beacon: true },
      );
      return;
    }

    // 전체 사용 모드(preferred === null): 미연결 → 연결 모션(460ms) 후 지도 페이지 이동
    e.preventDefault();
    if (connectingTarget) return;

    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    setConnectingTarget(target);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);

    timerRef.current = window.setTimeout(
      () => {
        openExternalMap(target, url);
        resetTimerRef.current = window.setTimeout(() => {
          setConnectingTarget(null);
        }, 900);
      },
      reduce ? 80 : CONNECT_ANIM_MS,
    );
  }

  return (
    <div className="flex flex-col gap-[var(--spacing-03)]">
      <div className="grid grid-cols-3 gap-[var(--spacing-02)]">
        {EXTERNAL_MAP_TARGETS.map((target) => {
          const disabled = preferred !== null && preferred !== target;
          const isConnected = preferred === target || connectingTarget === target;
          const MapIcon = MAP_SKETCH_ICONS[target];
          const url = buildExternalMapUrl(target, place);

          if (disabled) {
            return (
              <button
                key={target}
                type="button"
                disabled
                aria-disabled="true"
                className={`${CARD_BASE} cursor-not-allowed border-line/70 bg-surface-2/35 text-ink-muted opacity-50`}
              >
                <span className="flex items-center justify-center gap-1 text-[11px] font-bold leading-none">
                  <MapIcon size={12} className="shrink-0" />
                  <span className="truncate">{EXTERNAL_MAP_LABELS[target]}</span>
                </span>
                <span className="text-[10px] font-medium leading-none text-ink-muted">미연결</span>
                <PlugConnectGraphic connected={false} />
              </button>
            );
          }

          return (
            <a
              key={target}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleAllModeClick(e, target, url)}
              className={`${CARD_BASE} cursor-pointer active:scale-[0.98] ${
                isConnected
                  ? 'border-[#34d17a]/55 bg-[#34d17a]/10 text-ink shadow-sm hover:border-[#34d17a]'
                  : 'border-line bg-surface-2/65 text-ink hover:border-brand/55 hover:bg-surface-2'
              }`}
            >
              <span className="flex items-center justify-center gap-1 text-[11px] font-bold leading-none text-ink">
                <MapIcon size={12} className={`shrink-0 ${isConnected ? 'text-[#34d17a]' : 'text-brand'}`} />
                <span className="truncate">{EXTERNAL_MAP_LABELS[target]}</span>
              </span>
              <span
                className={`text-[10px] font-bold leading-none transition-colors duration-200 ${
                  isConnected ? 'text-[#34d17a]' : 'text-ink-muted'
                }`}
              >
                {isConnected ? '연결됨' : '연결하기'}
              </span>
              <PlugConnectGraphic connected={isConnected} />
            </a>
          );
        })}
      </div>
      {preferred ? (
        <p className="text-xs font-medium leading-[1.5] text-ink-muted">
          자주 사용하는 지도 앱(<strong className="font-bold text-ink">{EXTERNAL_MAP_LABELS[preferred]}</strong>)만 활성화돼 있어요. 다른 지도 앱을 쓰려면{' '}
          <Link href="/me" className="whitespace-nowrap font-semibold text-brand underline underline-offset-2">
            설정에서 변경
          </Link>
          해 주세요.
        </p>
      ) : (
        <p className="text-xs font-medium leading-[1.5] text-ink-muted">
          네이버·카카오·구글 지도를 모두 연결해 길찾기할 수 있어요. 원하는 지도를 누르면 바로 연결돼요 ·{' '}
          <Link href="/me" className="whitespace-nowrap font-semibold text-brand underline underline-offset-2">
            기본 지도 설정
          </Link>
        </p>
      )}
    </div>
  );
}

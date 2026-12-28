'use client';
// WF 0-3 외부 지도 바로가기(S-04에서만) — REQ-07 AC-3·AC-4, D-08. 3개 같은 크기.
// 설정에서 자주 사용하는 지도 앱을 고르면 해당 앱 외 나머지는 disabled 처리된다.
// 길찾기·영업시간·예약은 외부 앱이 한다(보완재). 이동 직전 external_map_opened를 sendBeacon으로 보낸다(K-06 종료).
import Link from 'next/link';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS, type DeeplinkPlace } from '@/lib/deeplink';
import { usePreferredMap } from '@/lib/preferred-map';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver } from '@/components/ui/SketchIcons';
import { activeSessionId, trackClient } from '@/lib/track-client';

const MAP_SKETCH_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;

const MAP_BUTTON_BASE =
  'inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-[var(--spacing-02)] whitespace-nowrap rounded-full border px-[var(--spacing-03)] text-xs font-semibold leading-none tracking-[-0.01em] transition active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export function ExternalMapButtons({ placeId, place }: { placeId: string; place: DeeplinkPlace }) {
  const [preferred] = usePreferredMap();

  return (
    <div className="flex flex-col gap-[var(--spacing-03)]">
      <div className="grid grid-cols-3 gap-[var(--spacing-03)]">
        {EXTERNAL_MAP_TARGETS.map((target) => {
          const disabled = preferred !== null && preferred !== target;
          const MapIcon = MAP_SKETCH_ICONS[target];
          if (disabled) {
            return (
              <button
                key={target}
                type="button"
                disabled
                aria-disabled="true"
                className={`${MAP_BUTTON_BASE} cursor-not-allowed border-line/70 bg-surface-2/40 text-ink-muted opacity-45 active:scale-100`}
              >
                <MapIcon size={14} className="shrink-0" />
                <span className="whitespace-nowrap">{EXTERNAL_MAP_LABELS[target]}</span>
              </button>
            );
          }
          const isPreferred = preferred === target;
          return (
            <a
              key={target}
              href={buildExternalMapUrl(target, place)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${MAP_BUTTON_BASE} cursor-pointer ${
                isPreferred
                  ? 'border-brand bg-brand text-brand-ink hover:border-brand-strong hover:bg-brand-strong'
                  : 'border-line bg-surface-2/75 text-ink hover:border-brand/55 hover:bg-brand-soft/60 hover:text-brand'
              }`}
              onClick={() =>
                trackClient(
                  'external_map_opened',
                  { place_id: placeId, target_app: target, source: 'place_detail', session_id: activeSessionId() },
                  { beacon: true },
                )
              }
            >
              <MapIcon size={14} className="shrink-0" />
              <span className="whitespace-nowrap">{EXTERNAL_MAP_LABELS[target]}</span>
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

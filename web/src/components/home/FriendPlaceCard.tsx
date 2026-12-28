'use client';
// S-01 친구 재방문 오버레이 카드 — REQ-04 AC-5: 장소명 + "민수 4회 · 지은 3회 다시 감" + `[ 저장 ]`.
// 카드를 누르면 S-04. 하단에 길찾기(네이버 지도 딥링크)·저장·공유 액션 배치.
import Link from 'next/link';
import { SaveButton } from '@/components/place/SaveButton';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import { SketchRepeat, SketchShare } from '@/components/ui/SketchIcons';
import { buildExternalMapUrl, EXTERNAL_MAP_LABELS } from '@/lib/deeplink';
import { usePreferredMap } from '@/lib/preferred-map';
import { useToast } from '@/components/feedback/ToastProvider';
import type { AreaFriendPlaceItem } from '@/types/api';
import { friendsLine } from './copy';

export function FriendPlaceCard({
  item,
  onSavedChange,
  active = false,
  onActivate,
}: {
  item: AreaFriendPlaceItem;
  onSavedChange: (saved: boolean) => void;
  active?: boolean;
  onActivate?: () => void;
}) {
  const { showToast } = useToast();
  const [preferredMap] = usePreferredMap();
  const mapTarget = preferredMap ?? 'naver';
  const naverUrl = buildExternalMapUrl(mapTarget, {
    name: item.place.name,
    area: item.place.area,
  });

  const handleShare = async () => {
    const url = `${window.location.origin}/places/${encodeURIComponent(item.place.placeId)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('링크를 복사했어요');
    } catch {
      showToast('링크 복사에 실패했어요');
    }
  };

  return (
    <li
      id={`place-card-${item.place.placeId}`}
      onMouseEnter={onActivate}
      onClick={onActivate}
      className={`flex flex-col gap-2.5 rounded-2xl border bg-surface/95 p-3 shadow-float backdrop-blur transition ${
        active ? 'border-brand ring-2 ring-brand/20' : 'border-line hover:border-brand/60'
      }`}
    >
      <Link
        href={`/places/${encodeURIComponent(item.place.placeId)}`}
        className="flex items-center gap-3 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <span
          className={`flex h-16 w-[74px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border transition ${
            active
              ? 'border-brand bg-brand-soft text-brand'
              : 'border-line bg-surface-2 text-brand'
          }`}
        >
          <SketchCategoryIcon category={item.place.category} size={24} />
          <span className="text-[10.5px] font-bold">{item.place.category}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
          <span className="truncate text-[15px] font-bold text-ink">{item.place.name}</span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand">
            <SketchRepeat size={13} />
            <span className="truncate">{friendsLine(item.friends)}</span>
          </span>
        </span>
      </Link>
      <div className="flex items-center gap-1.5">
        <a
          href={naverUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`${EXTERNAL_MAP_LABELS[mapTarget]}로 열기`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-full border border-brand bg-brand px-2.5 text-xs font-bold text-brand-ink transition hover:bg-brand-strong"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
            <path d="m12 3.2 8.2 8.2a1 1 0 0 1 0 1.4L12 21a1 1 0 0 1-1.4 0L2.4 12.8a1 1 0 0 1 0-1.4L10.6 3.2a1 1 0 0 1 1.4 0Z" />
            <path d="M9.2 14.4v-2.8a1.2 1.2 0 0 1 1.2-1.2h4.2" />
            <path d="m12.8 8.4 2.1 2-2.1 2" />
          </svg>
          길찾기
        </a>
        <div className="flex-1 [&_button]:min-h-8 [&_button]:w-full [&_button]:rounded-full [&_button]:px-2.5 [&_button]:text-xs" onClick={(e) => e.stopPropagation()}>
          <SaveButton
            placeId={item.place.placeId}
            placeName={item.place.name}
            saved={item.saved}
            source="friend_list"
            onChange={onSavedChange}
          />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void handleShare();
          }}
          className="inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-xs font-semibold text-ink transition hover:border-brand/60 hover:text-brand"
        >
          <SketchShare size={13} />
          공유
        </button>
      </div>
    </li>
  );
}

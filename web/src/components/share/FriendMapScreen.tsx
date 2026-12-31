'use client';
// S-06 6-b 친구의 내 맛집 지도 — REQ-14(AC-1~5), REQ-06 AC-6
// 맞팔 친구만 열 수 있다(아니면 친구 목록으로 돌아간다). 방문 2회 이상 장소만, 서버 정렬(방문 횟수 ↓ → 최근 방문일 ↓) 그대로.
// '나만 보기'와 기록 없음은 같은 문구로 보여 공개 여부가 드러나지 않게 한다. 공통 CTA는 없다(리더 기본값 1).
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { RecordRow } from '@/components/records/RecordRow';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { formatPlaceRegion, formatVisitLine } from '@/domain/format';
import { trackClient } from '@/lib/track-client';
import { useApiQuery } from '@/lib/use-api-query';
import type { FriendMapResult } from '@/types/api';
import { BackHeader } from './BackHeader';
import * as T from './copy';

export function FriendMapScreen({ userId }: { userId: string }) {
  const router = useRouter();
  const q = useApiQuery<FriendMapResult>(`/api/friends/${encodeURIComponent(userId)}/places`);
  const viewed = useRef(false);

  useEffect(() => {
    if (q.status === 'error' && q.code === 'NOT_FRIEND') router.replace('/friends');
    if (q.status === 'success' && !viewed.current) {
      viewed.current = true;
      trackClient('list_viewed', { list_type: 'friend_map' });
    }
  }, [q, router]);

  if (q.status === 'loading' || (q.status === 'error' && q.code === 'NOT_FRIEND')) {
    return (
      <section className="space-y-[var(--spacing-04)]">
        <BackHeader title="" />
        <div className="px-[var(--spacing-05)]"><Skeleton /></div>
      </section>
    );
  }
  if (q.status === 'error') {
    return (
      <section className="space-y-[var(--spacing-04)]">
        <BackHeader title="" />
        <div className="px-[var(--spacing-05)]"><ErrorState kind={q.kind} onRetry={q.retry} /></div>
      </section>
    );
  }
  return (
    <section className="space-y-[var(--spacing-04)] pb-[var(--spacing-05)]">
      <BackHeader title={T.friendMapTitle(q.data.friend.name)} />
      <div className="px-[var(--spacing-05)]">
        {q.data.items.length === 0 ? (
          <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-06)] text-center">
            <p className="text-sm font-semibold leading-[1.45] text-ink-muted">{T.FRIEND_MAP_EMPTY}</p>
          </div>
        ) : (
          <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-04)]">
            <ul className="flex flex-col gap-[var(--spacing-03)]">
              {q.data.items.map((i) => {
                const region = formatPlaceRegion(i.place.area, i.place.address);
                const sub =
                  i.visitCount > 0
                    ? formatVisitLine(i.visitCount, i.lastVisitedAt)
                    : [region, i.place.category !== '기타' ? i.place.category : null].filter(Boolean).join(' · ') || '공유된 맛집';
                return (
                  <RecordRow
                    key={i.place.placeId}
                    placeId={i.place.placeId}
                    text={`${i.place.name} · ${sub}`}
                  />
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

'use client';
// S-06 6-b 친구의 내 맛집 지도 — MY 패널(리스트/카드 전환 · 3D 플립 카드 · 아바타 그룹 한줄 메모) 동일 적용
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MemoAuthorAvatar,
  PlaceBubbleGrid,
  shortPlaceTitle,
  type CirclePlace,
  type ViewMode,
} from '@/components/home/MobileHomeView';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { Button, LinkButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { formatPlaceRegion } from '@/domain/format';
import { formatMonthDayKst } from '@/domain/time';
import type { PlaceMemoEntry } from '@/domain/ontology';
import { apiFetch } from '@/lib/fetch-api';
import { markDataMutated } from '@/lib/mutation-sync';
import { trackClient } from '@/lib/track-client';
import { useApiQuery } from '@/lib/use-api-query';
import type { FriendMapResult, MemoResult } from '@/types/api';
import { BackHeader } from './BackHeader';
import * as T from './copy';

const VIEW_MODE_KEY = 'dg_my_view_mode';

export function FriendMapScreen({ userId }: { userId: string }) {
  const router = useRouter();
  const q = useApiQuery<FriendMapResult>(`/api/friends/${encodeURIComponent(userId)}/places`);
  const viewed = useRef(false);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [memoSheetPlace, setMemoSheetPlace] = useState<CirclePlace | null>(null);
  const [sheetMemoDraft, setSheetMemoDraft] = useState('');
  const [sheetMemoSaving, setSheetMemoSaving] = useState(false);
  const [sheetMemoError, setSheetMemoError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_KEY);
      if (saved === 'list' || saved === 'grid') setViewMode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  function changeViewMode(next: ViewMode) {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }

  useEffect(() => {
    if (q.status === 'error' && q.code === 'NOT_FRIEND') router.replace('/friends');
    if (q.status === 'success' && !viewed.current) {
      viewed.current = true;
      trackClient('list_viewed', { list_type: 'friend_map' });
    }
  }, [q, router]);

  const items: CirclePlace[] = useMemo(() => {
    if (q.status !== 'success') return [];
    const friend = q.data.friend;
    return q.data.items.map((item) => {
      const memos: PlaceMemoEntry[] = item.memo?.trim()
        ? [
            {
              userId: friend.userId,
              userName: friend.name,
              ...(friend.image ? { userImage: friend.image } : {}),
              isMe: false,
              memo: item.memo.trim(),
              updatedAt: item.lastVisitedAt,
            },
          ]
        : [];
      return {
        placeId: item.place.placeId,
        name: item.place.name,
        category: item.place.category,
        areaLabel: formatPlaceRegion(item.place.area, item.place.address),
        highlighted: Boolean(item.mySaved),
        tierLabel: item.mySaved ? '공동 맛집' : null,
        visibility: item.visibility ?? 'friends',
        myRegistered: Boolean(item.mySaved),
        memos,
      };
    });
  }, [q]);

  function openMemoSheet(place: CirclePlace) {
    const mine = place.memos.find((m) => m.isMe);
    setSheetMemoDraft(mine?.memo ?? '');
    setSheetMemoError(null);
    setMemoSheetPlace(place);
  }

  async function submitSheetMemo(e: React.FormEvent) {
    e.preventDefault();
    if (!memoSheetPlace || sheetMemoSaving) return;
    const trimmed = sheetMemoDraft.trim();
    if (!trimmed) return;
    setSheetMemoSaving(true);
    setSheetMemoError(null);
    const r = await apiFetch<MemoResult>(
      `/api/places/${encodeURIComponent(memoSheetPlace.placeId)}/memo`,
      { method: 'POST', body: { memo: trimmed } },
    );
    setSheetMemoSaving(false);
    if (!r.ok) {
      setSheetMemoError('메모를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    const savedMemo = r.data.memo ?? trimmed;
    const nowIso = new Date().toISOString();
    setMemoSheetPlace((prev) => {
      if (!prev) return null;
      const others = prev.memos.filter((m) => !m.isMe);
      const nextEntry: PlaceMemoEntry = {
        userId: 'me',
        userName: '나',
        isMe: true,
        memo: savedMemo,
        updatedAt: nowIso,
      };
      return { ...prev, memos: [nextEntry, ...others] };
    });
    markDataMutated();
    window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
  }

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
    <section className="flex min-h-[calc(100dvh-var(--spacing-11)-env(safe-area-inset-top)-var(--bottom-safe))] flex-col gap-[var(--spacing-04)] pb-[var(--spacing-05)]">
      <BackHeader title={T.friendMapTitle(q.data.friend.name)} />
      <div className="flex min-h-0 flex-1 flex-col px-[var(--spacing-05)]">
        {items.length === 0 ? (
          <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-06)] text-center">
            <p className="text-sm font-semibold leading-[1.45] text-ink-muted">{T.FRIEND_MAP_EMPTY}</p>
          </div>
        ) : (
          <div
            role="region"
            aria-label={T.friendMapTitle(q.data.friend.name)}
            className="luxury-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-panel)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-[var(--spacing-03)] border-b border-line/60 px-[var(--spacing-04)] py-[var(--spacing-02)]">
              <span className="min-w-0 truncate text-[11px] font-bold tracking-[0.02em] text-ink-muted">
                전체
              </span>
              <div
                role="group"
                aria-label="보기 방식"
                className="soft-seg inline-flex shrink-0 items-center gap-0.5 rounded-full p-0.5"
              >
                <button
                  type="button"
                  aria-label="리스트 보기"
                  title="리스트 보기"
                  aria-pressed={viewMode === 'list'}
                  onClick={() => changeViewMode('list')}
                  className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition active:scale-[0.95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                    viewMode === 'list' ? 'soft-seg-active' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 6h12" />
                    <path d="M8 12h12" />
                    <path d="M8 18h12" />
                    <path d="M4 6h.01" />
                    <path d="M4 12h.01" />
                    <path d="M4 18h.01" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="카드 보기"
                  title="카드 보기"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => changeViewMode('grid')}
                  className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition active:scale-[0.95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
                    viewMode === 'grid' ? 'soft-seg-active' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
                    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
                    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
                    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <PlaceBubbleGrid
                items={items}
                ariaLabel={`${q.data.friend.name}의 공유한 맛집 목록`}
                viewMode={viewMode}
                mode="friend"
                onOpenMemos={(place) => openMemoSheet(place)}
              />
            </div>
          </div>
        )}
      </div>

      {memoSheetPlace ? (
        <Dialog
          title={`${shortPlaceTitle(memoSheetPlace.name)} 한 줄 메모`}
          lead={memoSheetPlace.areaLabel ?? undefined}
          onClose={() => setMemoSheetPlace(null)}
          testId="place-memos-sheet"
        >
          {memoSheetPlace.memos.length > 0 ? (
            <ul aria-label="한 줄 메모 목록" className="divide-y divide-line/60 overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface-2/35">
              {memoSheetPlace.memos.map((entry) => (
                <li
                  key={`${entry.userId}-${entry.updatedAt ?? entry.memo}`}
                  className="flex items-start gap-[var(--spacing-03)] px-[var(--spacing-04)] py-[var(--spacing-03)]"
                >
                  <MemoAuthorAvatar
                    name={entry.userName}
                    isMe={entry.isMe}
                    userImage={entry.userImage}
                    size="md"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center gap-[var(--spacing-02)]">
                      <span className="truncate text-xs font-bold text-ink">{entry.userName}</span>
                      {entry.isMe ? (
                        <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold leading-none text-brand">
                          나
                        </span>
                      ) : null}
                      {entry.updatedAt ? (
                        <span className="ml-auto shrink-0 text-[11px] font-medium text-ink-muted tabular-nums">
                          {formatMonthDayKst(entry.updatedAt)}
                        </span>
                      ) : null}
                    </div>
                    <p className="break-keep text-sm font-medium leading-[1.45] text-ink">
                      {entry.memo}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs font-medium text-ink-muted">
              아직 한 줄 메모가 없어요. 첫 번째 메모를 남겨 보세요.
            </p>
          )}
          <form onSubmit={(e) => void submitSheetMemo(e)} className="mt-[var(--spacing-04)] flex flex-col gap-[var(--spacing-02)]">
            <div className="flex items-center gap-[var(--spacing-02)]">
              <input
                type="text"
                maxLength={40}
                value={sheetMemoDraft}
                onChange={(e) => setSheetMemoDraft(e.target.value)}
                aria-label="내 한 줄 메모 입력"
                placeholder="내 한 줄 메모 추가 (최대 40자)"
                className="min-h-10 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 text-xs font-medium text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <Button
                type="submit"
                variant="primary"
                className="min-h-10 shrink-0 px-4 text-xs"
                disabled={sheetMemoSaving || !sheetMemoDraft.trim()}
              >
                {sheetMemoSaving ? '저장 중…' : memoSheetPlace.memos.some((m) => m.isMe) ? '수정' : '추가'}
              </Button>
            </div>
            {sheetMemoError ? <p className="text-xs text-accent">{sheetMemoError}</p> : null}
          </form>
          <div className="mt-[var(--spacing-03)] flex items-center gap-[var(--spacing-02)]">
            <LinkButton
              href={`/places/${encodeURIComponent(memoSheetPlace.placeId)}`}
              variant="secondary"
              className="min-h-10 flex-1 text-xs"
            >
              장소 상세 보기
            </LinkButton>
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-5 text-xs"
              onClick={() => setMemoSheetPlace(null)}
            >
              닫기
            </Button>
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}

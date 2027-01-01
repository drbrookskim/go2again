'use client';
// S-05 북마크 탭 — 실제방문 / 방문예정 탭 메뉴 + 균일 리스트 행(Media · Title · Text · End slot · 키보드 방향키 탐색)
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCheckin } from '@/components/checkin/CheckinProvider';
import { useToast } from '@/components/feedback/ToastProvider';
import { PageHero } from '@/components/layout/PageHero';
import { ErrorState, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { formatVisitLine } from '@/domain/format';
import { apiFetch } from '@/lib/fetch-api';
import { markDataMutated } from '@/lib/mutation-sync';
import { trackClient } from '@/lib/track-client';
import { useApiQuery } from '@/lib/use-api-query';
import { useOfflinePending } from '@/lib/use-offline-pending';
import type { MyRecordsResult, RecordDeleteResult, RecordItem } from '@/types/api';
import { BookmarkList, type BookmarkListRow } from './BookmarkList';
import { CollectionsTab } from './CollectionsTab';
import { zeroRowText } from './rows';
import * as T from './copy';

export { zeroRowText } from './rows';

type ZeroPlaceItem = MyRecordsResult['zeroPlaces'][number];

type SubTab = 'actual' | 'planned';

function actualRowFromRecord(
  r: RecordItem,
  highlighted: boolean,
  onDelete: () => void,
): BookmarkListRow {
  const visitSummary = r.visitCount > 0 ? formatVisitLine(r.visitCount, r.lastVisitedAt) : '방문 0회';
  const secondaryText = r.memo?.trim() ? `${r.memo.trim()} · ${visitSummary}` : visitSummary;
  return {
    placeId: r.place.placeId,
    title: r.place.name,
    secondaryText,
    category: r.place.category,
    highlighted,
    endBadge: r.visitCount > 0 ? `${r.visitCount}회` : null,
    onDelete,
  };
}

function actualRowFromZero(r: ZeroPlaceItem, onDelete: () => void): BookmarkListRow {
  const statusText =
    r.origin === 'held'
      ? '방문 기록을 확인하고 있어요'
      : `인증 전 기록 ${r.unverifiedCount}건`;
  const secondaryText = r.memo?.trim() ? r.memo.trim() : statusText;
  return {
    placeId: r.place.placeId,
    title: r.place.name,
    secondaryText,
    category: r.place.category,
    highlighted: false,
    endBadge: r.origin === 'held' ? '확인 중' : null,
    onDelete,
  };
}

function plannedRowFromZero(r: ZeroPlaceItem, onDelete: () => void): BookmarkListRow {
  const fallbackText = r.origin === 'picked' ? '공개 맛집에서 담아 둔 곳' : 'MY에 저장한 곳';
  const secondaryText = r.memo?.trim() ? r.memo.trim() : fallbackText;
  return {
    placeId: r.place.placeId,
    title: r.place.name,
    secondaryText,
    category: r.place.category,
    highlighted: false,
    endBadge: r.origin === 'picked' ? '담음' : 'MY',
    onDelete,
  };
}

function AllTab() {
  const { recordedVersion } = useCheckin();
  const { showToast } = useToast();
  const q = useApiQuery<MyRecordsResult>('/api/me/records');
  const pending = useOfflinePending();
  const viewed = useRef(false);
  const autoSwitched = useRef(false);
  const [subTab, setSubTab] = useState<SubTab>('actual');
  const [deleteTarget, setDeleteTarget] = useState<{ placeId: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const actualTabRef = useRef<HTMLButtonElement | null>(null);
  const plannedTabRef = useRef<HTMLButtonElement | null>(null);
  const { retry } = q;

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const r = await apiFetch<RecordDeleteResult>(`/api/me/records/${encodeURIComponent(deleteTarget.placeId)}`, {
      method: 'DELETE',
    });
    setDeleting(false);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return;
    }
    showToast(`${deleteTarget.name} 기록을 삭제했어요`);
    markDataMutated();
    setDeleteTarget(null);
    retry();
  }

  // 체크인이 반영되면 다시 읽는다
  const firstVersion = useRef(recordedVersion);
  useEffect(() => {
    if (recordedVersion !== firstVersion.current) retry();
  }, [recordedVersion, retry]);

  useEffect(() => {
    if (q.status === 'success' && !viewed.current) {
      viewed.current = true;
      trackClient('list_viewed', { list_type: 'my_record' });
    }
  }, [q.status]);

  // 실제방문이 비어 있고 방문예정만 있으면 처음 진입 시 방문예정 탭을 바로 보여준다
  useEffect(() => {
    if (q.status !== 'success' || autoSwitched.current) return;
    const { myPlaces, oncePlaces, zeroPlaces } = q.data;
    const actualCnt =
      myPlaces.length +
      oncePlaces.length +
      zeroPlaces.filter((r) => r.origin === 'unverified' || r.origin === 'held').length;
    const plannedCnt = zeroPlaces.filter((r) => r.origin === 'picked' || r.origin === 'saved').length;
    if (actualCnt === 0 && plannedCnt > 0) {
      setSubTab('planned');
    }
    autoSwitched.current = true;
  }, [q]);

  const pendingLine =
    pending > 0 ? (
      <p className="px-[var(--spacing-01)] text-sm font-medium text-ink-muted">{T.PENDING_OFFLINE}</p>
    ) : null;

  if (q.status === 'loading') return <div className="p-[var(--spacing-05)]"><Skeleton /></div>;
  if (q.status === 'error') return <div className="p-[var(--spacing-05)]"><ErrorState kind={q.kind} onRetry={q.retry} /></div>;

  const { myPlaces, oncePlaces, zeroPlaces } = q.data;
  const personalUnverified = zeroPlaces.filter((r) => r.origin === 'unverified');
  const heldPlaces = zeroPlaces.filter((r) => r.origin === 'held');
  const plannedPlaces = zeroPlaces.filter((r) => r.origin === 'picked' || r.origin === 'saved');

  const actualRows: BookmarkListRow[] = [
    ...myPlaces.map((r) =>
      actualRowFromRecord(r, true, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name })),
    ),
    ...oncePlaces.map((r) =>
      actualRowFromRecord(r, false, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name })),
    ),
    ...personalUnverified.map((r) =>
      actualRowFromZero(r, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name })),
    ),
    ...heldPlaces.map((r) =>
      actualRowFromZero(r, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name })),
    ),
  ];

  const plannedRows: BookmarkListRow[] = plannedPlaces.map((r) =>
    plannedRowFromZero(r, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name })),
  );

  const actualCount = actualRows.length;
  const plannedCount = plannedRows.length;

  if (actualCount + plannedCount === 0) {
    return (
      <div className="space-y-[var(--spacing-04)] px-[var(--spacing-05)] pt-[var(--spacing-05)]">
        {pendingLine}
        <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-[var(--spacing-05)] py-[var(--spacing-07)] text-center">
          <p className="text-sm font-semibold leading-[1.45] text-ink">{T.RECORDS_EMPTY}</p>
        </div>
      </div>
    );
  }

  function handleSubTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next: SubTab = subTab === 'actual' ? 'planned' : 'actual';
      setSubTab(next);
      (next === 'actual' ? actualTabRef : plannedTabRef).current?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSubTab('actual');
      actualTabRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setSubTab('planned');
      plannedTabRef.current?.focus();
    }
  }

  const activeRows = subTab === 'actual' ? actualRows : plannedRows;

  return (
    <div className="space-y-[var(--spacing-04)] px-[var(--spacing-05)] pt-[var(--spacing-04)]">
      {pendingLine}

      {/* 실제방문 / 방문예정 탭 메뉴 */}
      <div
        role="tablist"
        aria-label="방문 구분"
        className="soft-seg grid grid-cols-2 gap-1 rounded-[var(--radius-control)] p-1"
      >
        <button
          ref={actualTabRef}
          id="records-subtab-actual"
          type="button"
          role="tab"
          aria-selected={subTab === 'actual'}
          aria-controls="records-subpanel-actual"
          tabIndex={subTab === 'actual' ? 0 : -1}
          onClick={() => setSubTab('actual')}
          onKeyDown={handleSubTabKeyDown}
          className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-nested)] px-3 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
            subTab === 'actual'
              ? 'soft-seg-active font-bold'
              : 'font-semibold text-ink-muted hover:text-ink'
          }`}
        >
          <span>{T.ACTUAL_VISITS}</span>
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums leading-none ${
              subTab === 'actual' ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-ink-muted'
            }`}
          >
            {actualCount}
          </span>
        </button>

        <button
          ref={plannedTabRef}
          id="records-subtab-planned"
          type="button"
          role="tab"
          aria-selected={subTab === 'planned'}
          aria-controls="records-subpanel-planned"
          tabIndex={subTab === 'planned' ? 0 : -1}
          onClick={() => setSubTab('planned')}
          onKeyDown={handleSubTabKeyDown}
          className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-nested)] px-3 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
            subTab === 'planned'
              ? 'soft-seg-active font-bold'
              : 'font-semibold text-ink-muted hover:text-ink'
          }`}
        >
          <span>{T.PLANNED_VISITS}</span>
          <span
            className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums leading-none ${
              subTab === 'planned' ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-ink-muted'
            }`}
          >
            {plannedCount}
          </span>
        </button>
      </div>

      {/* 선택된 탭의 균일 리스트 패널 */}
      <div
        id={subTab === 'actual' ? 'records-subpanel-actual' : 'records-subpanel-planned'}
        role="tabpanel"
        aria-labelledby={subTab === 'actual' ? 'records-subtab-actual' : 'records-subtab-planned'}
      >
        {activeRows.length > 0 ? (
          <BookmarkList
            ariaLabel={subTab === 'actual' ? `${T.ACTUAL_VISITS} 목록` : `${T.PLANNED_VISITS} 목록`}
            rows={activeRows}
          />
        ) : (
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-[var(--spacing-05)] py-[var(--spacing-07)] text-center">
            <p className="text-sm font-semibold leading-[1.45] text-ink">
              {subTab === 'actual'
                ? '아직 다녀온 기록이 없어요'
                : '아직 담아 둔 방문예정 장소가 없어요'}
            </p>
            <p className="mt-1 text-xs font-medium text-ink-muted">
              {subTab === 'actual'
                ? '우측 하단 + 다녀왔어요 버튼으로 다녀온 맛집을 남겨 보세요.'
                : '상단의 공개 맛집에서 골라보기로 가고 싶은 곳을 담아 둘 수 있어요.'}
            </p>
          </div>
        )}
      </div>

      {deleteTarget ? (
        <ConfirmDeleteDialog
          title={`${deleteTarget.name} 삭제`}
          description="이 장소의 방문·담음·저장 기록이 모두 삭제돼요. 되돌릴 수 없어요."
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}

export function RecordsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = params.get('tab') === 'collections' ? 'collections' : 'all';

  const chip = (key: 'all' | 'collections', label: string) => (
    <button
      type="button"
      aria-pressed={tab === key}
      onClick={() => router.replace(key === 'all' ? pathname : `${pathname}?tab=collections`, { scroll: false })}
      className={`min-h-[36px] cursor-pointer whitespace-nowrap rounded-full px-[var(--spacing-05)] text-sm leading-[1.25] transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
        tab === key
          ? 'soft-seg-active font-bold'
          : 'font-semibold text-ink-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section>
      <PageHero
        eyebrow="BOOKMARK · MY PLACES"
        title="내 맛집 북마크"
        description={
          <span className="flex flex-wrap items-center gap-x-[var(--spacing-04)] gap-y-[var(--spacing-02)]">
            <span>
              내 맛집 <strong className="font-bold text-brand">인증 2회+</strong>
            </span>
            <span>
              기록 <strong className="font-bold text-ink">영수증·위치·수동</strong>
            </span>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center justify-between gap-[var(--spacing-03)]">
            <div
              role="group"
              aria-label={T.RECORDS_TITLE}
              className="soft-seg inline-flex items-center gap-0.5 rounded-full p-1"
            >
              {chip('all', T.TAB_ALL)}
              {chip('collections', T.TAB_COLLECTIONS)}
            </div>
            <Link
              href="/pick"
              className="inline-flex min-h-[var(--spacing-08)] cursor-pointer items-center whitespace-nowrap rounded-full border border-line bg-surface px-[var(--spacing-04)] text-sm font-semibold leading-[1.25] text-ink shadow-sm transition hover:border-brand/50 hover:text-brand active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {T.PICK_TITLE}
            </Link>
          </div>
        }
      />
      {tab === 'all' ? <AllTab /> : <CollectionsTab />}
    </section>
  );
}

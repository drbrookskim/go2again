'use client';
// S-05 기록 탭 — REQ-02 AC-4·AC-5, REQ-07(저장 장소), REQ-08 AC-2(고른 장소), REQ-09, REQ-12(메모 표시), EX-03
// 장소별 1행으로 "내 맛집"(인증 방문 2회 이상) / "한 번 다녀온 곳" / "방문 0회인 곳"으로 묶는다. 방문 1건씩 나열하지 않는다.
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCheckin } from '@/components/checkin/CheckinProvider';
import { useToast } from '@/components/feedback/ToastProvider';
import { PageHero } from '@/components/layout/PageHero';
import { ErrorState, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { apiFetch } from '@/lib/fetch-api';
import { markDataMutated } from '@/lib/mutation-sync';
import { trackClient } from '@/lib/track-client';
import { useApiQuery } from '@/lib/use-api-query';
import { useOfflinePending } from '@/lib/use-offline-pending';
import type { MyRecordsResult, RecordDeleteResult, RecordItem } from '@/types/api';
import { CollectionsTab } from './CollectionsTab';
import { RecordRow } from './RecordRow';
import { zeroRowText } from './rows';
import * as T from './copy';

export { zeroRowText } from './rows';

const GROUP_TITLE = 'pb-[var(--spacing-03)] text-[12px] font-bold leading-[1.3] tracking-[0.01em] text-ink-muted';
const SECTION_HEAD = 'flex items-center gap-[var(--spacing-03)] pb-[var(--spacing-04)]';

function deleteButton(placeName: string, onClick: () => void) {
  return (
    <button
      type="button"
      aria-label={`${placeName} 삭제`}
      onClick={onClick}
      className="inline-flex min-h-[var(--spacing-07)] shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-nested)] border border-line bg-surface px-[var(--spacing-04)] text-[12px] font-semibold leading-none text-ink-muted transition hover:border-accent/60 hover:bg-surface-2 hover:text-accent active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
    >
      삭제
    </button>
  );
}

function Group({
  title,
  rows,
  onDelete,
}: {
  title: string;
  rows: RecordItem[];
  onDelete: (target: { placeId: string; name: string }) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title} className="mt-[var(--spacing-04)]">
      <h3 className={GROUP_TITLE}>{title}</h3>
      <ul className="flex flex-col gap-[var(--spacing-03)]">
        {rows.map((r) => (
          <RecordRow
            key={r.place.placeId}
            placeId={r.place.placeId}
            text={T.placeVisitLine(r.place.name, r.visitCount, r.lastVisitedAt)}
            memo={r.memo}
            action={deleteButton(r.place.name, () => onDelete({ placeId: r.place.placeId, name: r.place.name }))}
          />
        ))}
      </ul>
    </section>
  );
}

function AllTab() {
  const { recordedVersion } = useCheckin();
  const { showToast } = useToast();
  const q = useApiQuery<MyRecordsResult>('/api/me/records');
  const pending = useOfflinePending();
  const viewed = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<{ placeId: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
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

  const pendingLine = pending > 0 ? <p className="px-[var(--spacing-05)] pt-[var(--spacing-04)] text-sm font-medium text-ink-muted">{T.PENDING_OFFLINE}</p> : null;

  if (q.status === 'loading') return <div className="p-[var(--spacing-05)]"><Skeleton /></div>;
  if (q.status === 'error') return <div className="p-[var(--spacing-05)]"><ErrorState kind={q.kind} onRetry={q.retry} /></div>;
  const { myPlaces, oncePlaces, zeroPlaces } = q.data;
  // 실제방문(인증 방문·수동 입력·보류)과 방문예정(가본 곳 고르기·저장)을 분리해 표시한다.
  // 친구 공개용 재방문 승격 기준(인증 2회 이상 → 내 맛집)은 그대로 유지한다.
  const personalUnverified = zeroPlaces.filter((r) => r.origin === 'unverified');
  const heldPlaces = zeroPlaces.filter((r) => r.origin === 'held');
  const plannedPlaces = zeroPlaces.filter((r) => r.origin === 'picked' || r.origin === 'saved');

  const actualCount = myPlaces.length + oncePlaces.length + personalUnverified.length + heldPlaces.length;
  const plannedCount = plannedPlaces.length;
  const hasPersonal = oncePlaces.length + personalUnverified.length > 0;

  if (actualCount + plannedCount === 0) {
    return (
      <>
        {pendingLine}
        <div className="mt-[var(--spacing-05)] px-[var(--spacing-05)]">
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-[var(--spacing-05)] py-[var(--spacing-07)] text-center">
            <p className="text-sm font-semibold leading-[1.45] text-ink">{T.RECORDS_EMPTY}</p>
          </div>
        </div>
      </>
    );
  }
  return (
    <div className="space-y-[var(--spacing-05)] px-[var(--spacing-05)] pt-[var(--spacing-05)]">
      {pendingLine}
      {actualCount > 0 ? (
        <section aria-label={T.ACTUAL_VISITS} className="rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)]">
          <div className={SECTION_HEAD}>
            <h2 className="text-base font-bold leading-[1.25] text-ink">{T.ACTUAL_VISITS}</h2>
            <span className="inline-flex h-[var(--spacing-06)] min-w-[var(--spacing-06)] items-center justify-center rounded-full bg-brand-soft px-[var(--spacing-03)] text-[12px] font-bold tabular-nums leading-none text-brand">
              {actualCount}
            </span>
          </div>
          <Group title={T.MY_PLACES} rows={myPlaces} onDelete={setDeleteTarget} />
          {hasPersonal ? (
            <section aria-label={T.PERSONAL_PLACES} className="mt-[var(--spacing-05)]">
              <h3 className={GROUP_TITLE}>{T.PERSONAL_PLACES}</h3>
              <p className="pb-[var(--spacing-03)] text-[12px] font-medium leading-[1.4] text-ink-muted">
                나만 볼 수 있어요 · 영수증이나 현재 위치로 2번 인증하면 친구에게도 공개돼요
              </p>
              <ul className="flex flex-col gap-[var(--spacing-03)]">
                {oncePlaces.map((r) => (
                  <RecordRow
                    key={r.place.placeId}
                    placeId={r.place.placeId}
                    text={T.placeVisitLine(r.place.name, r.visitCount, r.lastVisitedAt)}
                    memo={r.memo}
                    action={deleteButton(r.place.name, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name }))}
                  />
                ))}
                {personalUnverified.map((r) => (
                  <RecordRow
                    key={r.place.placeId}
                    placeId={r.place.placeId}
                    text={zeroRowText(r)}
                    memo={r.memo}
                    action={deleteButton(r.place.name, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name }))}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {heldPlaces.length > 0 ? (
            <section aria-label={T.HELD_PLACES} className="mt-[var(--spacing-05)]">
              <h3 className={GROUP_TITLE}>{T.HELD_PLACES}</h3>
              <ul className="flex flex-col gap-[var(--spacing-03)]">
                {heldPlaces.map((r) => (
                  <RecordRow
                    key={r.place.placeId}
                    placeId={r.place.placeId}
                    text={zeroRowText(r)}
                    memo={r.memo}
                    action={deleteButton(r.place.name, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name }))}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </section>
      ) : null}

      {plannedCount > 0 ? (
        <section aria-label={T.PLANNED_VISITS} className="rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)]">
          <div className={SECTION_HEAD}>
            <h2 className="text-base font-bold leading-[1.25] text-ink">{T.PLANNED_VISITS}</h2>
            <span className="inline-flex h-[var(--spacing-06)] min-w-[var(--spacing-06)] items-center justify-center rounded-full bg-surface-2 px-[var(--spacing-03)] text-[12px] font-bold tabular-nums leading-none text-ink-muted">
              {plannedCount}
            </span>
          </div>
          <p className="pb-[var(--spacing-03)] text-[12px] font-medium leading-[1.4] text-ink-muted">
            가본 곳 고르기에서 담았거나 저장한 곳이에요
          </p>
          <ul className="flex flex-col gap-[var(--spacing-03)]">
            {plannedPlaces.map((r) => (
              <RecordRow
                key={r.place.placeId}
                placeId={r.place.placeId}
                text={zeroRowText(r)}
                memo={r.memo}
                badge={r.origin === 'picked' ? '담음' : '저장'}
                action={deleteButton(r.place.name, () => setDeleteTarget({ placeId: r.place.placeId, name: r.place.name }))}
              />
            ))}
          </ul>
        </section>
      ) : null}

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

'use client';
// S-05 컬렉션 상세 — REQ-09 AC-1(넣기·빼기, 항목도 "N회 방문" 형식)·AC-3(나만 봄). list_viewed(collection).
// 넣을 수 있는 장소는 내 기록(방문·저장·담은 곳)뿐이다.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { ErrorState, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { apiFetch } from '@/lib/fetch-api';
import { trackClient } from '@/lib/track-client';
import { useApiQuery } from '@/lib/use-api-query';
import type {
  CollectionDeleteResult,
  CollectionDetailResult,
  CollectionItemAddResult,
  CollectionItemRemoveResult,
  MyRecordsResult,
  PlaceSummary,
} from '@/types/api';
import { RecordRow } from './RecordRow';
import { recordRowText } from './rows';
import * as T from './copy';

export function CollectionDetailScreen({ collectionId }: { collectionId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const base = `/api/collections/${encodeURIComponent(collectionId)}`;
  const q = useApiQuery<CollectionDetailResult>(base);
  const records = useApiQuery<MyRecordsResult>('/api/me/records');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingCollection, setDeletingCollection] = useState(false);
  const viewed = useRef(false);

  async function confirmDeleteCollection() {
    if (deletingCollection) return;
    setDeletingCollection(true);
    const r = await apiFetch<CollectionDeleteResult>(base, { method: 'DELETE' });
    setDeletingCollection(false);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return;
    }
    showToast('컬렉션을 삭제했어요');
    router.replace('/records?tab=collections');
  }

  useEffect(() => {
    if (q.status === 'success' && !viewed.current) {
      viewed.current = true;
      trackClient('list_viewed', { list_type: 'collection' });
    }
  }, [q.status]);

  async function add(p: PlaceSummary) {
    setBusy(p.placeId);
    const r = await apiFetch<CollectionItemAddResult>(`${base}/items`, { method: 'POST', body: { placeId: p.placeId } });
    setBusy(null);
    if (!r.ok) return showToast(queryErrorMessage(r.kind));
    q.retry();
  }

  async function remove(placeId: string) {
    setBusy(placeId);
    const r = await apiFetch<CollectionItemRemoveResult>(`${base}/items/${encodeURIComponent(placeId)}`, { method: 'DELETE' });
    setBusy(null);
    if (!r.ok) return showToast(queryErrorMessage(r.kind));
    q.setData((d) => ({ ...d, items: d.items.filter((i) => i.place.placeId !== placeId) }));
  }

  const actionBtn = (label: string, ariaLabel: string, onClick: () => void, tone: 'add' | 'remove') => (
    <button
      type="button"
      disabled={busy !== null}
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border px-3.5 text-xs font-bold leading-none transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
        tone === 'add'
          ? 'border-brand/50 bg-brand-soft text-brand hover:border-brand hover:bg-brand hover:text-brand-ink'
          : 'border-line bg-surface text-ink-muted hover:border-accent/60 hover:text-accent'
      }`}
    >
      {label}
    </button>
  );

  const header = (
    <header className="soft-card rounded-[var(--radius-panel)] px-[var(--spacing-04)] py-[var(--spacing-04)]">
      <div className="flex items-center gap-[var(--spacing-03)]">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="뒤로"
          title="뒤로"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2/80 text-ink transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <span aria-hidden="true" className="text-base leading-none">&lt;</span>
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold leading-[1.25] tracking-[-0.02em] text-ink">
          {q.status === 'success' ? q.data.name : ''}
        </h1>
        {q.status === 'success' ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex min-h-8 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink-muted transition hover:border-accent/60 hover:text-accent active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          >
            컬렉션 삭제
          </button>
        ) : null}
      </div>
      {q.status === 'success' ? (
        <p className="mt-[var(--spacing-03)] pl-12 text-[12px] font-medium leading-[1.4] text-ink-muted">
          {T.COLLECTION_PRIVATE}
        </p>
      ) : null}
    </header>
  );

  if (q.status === 'loading') {
    return (
      <section className="space-y-[var(--spacing-04)] px-[var(--spacing-05)] pt-[var(--spacing-04)]">
        {header}
        <Skeleton />
      </section>
    );
  }
  if (q.status === 'error') {
    return (
      <section className="space-y-[var(--spacing-04)] px-[var(--spacing-05)] pt-[var(--spacing-04)]">
        {header}
        <ErrorState kind={q.kind} onRetry={q.retry} />
      </section>
    );
  }

  const inside = new Set(q.data.items.map((i) => i.place.placeId));
  const candidates =
    records.status === 'success'
      ? [
          ...records.data.myPlaces,
          ...records.data.oncePlaces,
          ...records.data.zeroPlaces.filter((r) => r.origin !== 'held'),
        ].filter((r) => !inside.has(r.place.placeId))
      : [];

  return (
    <section className="space-y-[var(--spacing-04)] px-[var(--spacing-05)] pt-[var(--spacing-04)] pb-[var(--spacing-05)]">
      {header}
      {q.data.items.length > 0 ? (
        <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-04)]">
          <ul className="flex flex-col gap-[var(--spacing-03)]">
            {q.data.items.map((i) => (
              <RecordRow
                key={i.place.placeId}
                placeId={i.place.placeId}
                text={T.placeVisitLine(i.place.name, i.visitCount, i.lastVisitedAt)}
                action={actionBtn(
                  T.REMOVE,
                  `${i.place.name} ${T.REMOVE}`,
                  () => void remove(i.place.placeId),
                  'remove',
                )}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {candidates.length > 0 ? (
        <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-04)]">
          <p className="pb-[var(--spacing-03)] text-[12px] font-bold tracking-[0.01em] text-ink-muted">
            담을 수 있는 내 장소
          </p>
          <ul className="flex flex-col gap-[var(--spacing-03)]" aria-label={T.ADD}>
            {candidates.map((r) => (
              <RecordRow
                key={r.place.placeId}
                placeId={r.place.placeId}
                text={recordRowText(r)}
                action={actionBtn(
                  T.ADD,
                  `${r.place.name} ${T.ADD}`,
                  () => void add(r.place),
                  'add',
                )}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {confirmDeleteOpen ? (
        <ConfirmDeleteDialog
          title={`${q.data.name} 삭제`}
          description="컬렉션만 삭제되며, 안에 있던 장소의 방문 기록은 유지돼요."
          busy={deletingCollection}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={() => void confirmDeleteCollection()}
        />
      ) : null}
    </section>
  );
}

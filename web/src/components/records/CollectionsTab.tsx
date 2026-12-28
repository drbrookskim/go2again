'use client';
// S-05 ( 컬렉션 ) 탭 — REQ-09 AC-1·AC-2·AC-3. 컬렉션은 나만 본다. 컬렉션에 안 넣어도 기록과 승격은 똑같이 동작한다.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { ErrorState, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { Button } from '@/components/ui/Button';
import { ConfirmDeleteDialog } from '@/components/ui/ConfirmDeleteDialog';
import { SketchArrowRight } from '@/components/ui/SketchIcons';
import { apiFetch } from '@/lib/fetch-api';
import { trackClient } from '@/lib/track-client';
import { useApiQuery } from '@/lib/use-api-query';
import type { CollectionDeleteResult, CollectionsResult } from '@/types/api';
import { NewCollectionSheet } from './NewCollectionSheet';
import * as T from './copy';

export function CollectionsTab() {
  const q = useApiQuery<CollectionsResult>('/api/collections');
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ collectionId: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const viewed = useRef(false);

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const r = await apiFetch<CollectionDeleteResult>(`/api/collections/${encodeURIComponent(deleteTarget.collectionId)}`, {
      method: 'DELETE',
    });
    setDeleting(false);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return;
    }
    const targetId = deleteTarget.collectionId;
    showToast(`${deleteTarget.name} 컬렉션을 삭제했어요`);
    setDeleteTarget(null);
    q.setData((d) => ({ items: d.items.filter((c) => c.collectionId !== targetId) }));
  }

  useEffect(() => {
    if (q.status === 'success' && !viewed.current) {
      viewed.current = true;
      trackClient('list_viewed', { list_type: 'collection' });
    }
  }, [q.status]);

  const newButton = (
    <Button variant="secondary" onClick={() => setCreating(true)}>
      {T.NEW_COLLECTION}
    </Button>
  );

  let body: React.ReactNode;
  if (q.status === 'loading') body = <Skeleton />;
  else if (q.status === 'error') body = <ErrorState kind={q.kind} onRetry={q.retry} />;
  else if (q.data.items.length === 0)
    body = (
      <div className="soft-card flex flex-col items-start gap-[var(--spacing-05)] rounded-[var(--radius-panel)] p-[var(--spacing-06)]">
        <p className="text-sm font-semibold leading-[1.45] text-ink">{T.COLLECTIONS_EMPTY}</p>
        {newButton}
      </div>
    );
  else
    body = (
      <>
        <ul className="flex flex-col gap-[var(--spacing-03)]">
          {q.data.items.map((c) => (
            <li
              key={c.collectionId}
              className="soft-card flex min-h-[var(--spacing-10)] items-center gap-[var(--spacing-03)] rounded-[var(--radius-panel)] ps-[var(--spacing-05)] pe-[var(--spacing-04)] transition hover:border-brand/40"
            >
              <Link
                href={`/records/collections/${encodeURIComponent(c.collectionId)}`}
                className="group flex min-h-[var(--spacing-09)] flex-1 cursor-pointer items-center justify-between text-sm font-semibold leading-[1.35] text-ink focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
              >
                <span>{c.name}</span>
                <SketchArrowRight size={16} className="text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand" />
              </Link>
              <button
                type="button"
                aria-label={`${c.name} 삭제`}
                onClick={() => setDeleteTarget({ collectionId: c.collectionId, name: c.name })}
                className="inline-flex min-h-[var(--spacing-07)] shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-nested)] border border-line bg-canvas px-[var(--spacing-04)] text-[12px] font-semibold leading-none text-ink-muted transition hover:border-accent/60 hover:text-accent active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
        <div className="pt-[var(--spacing-05)]">{newButton}</div>
      </>
    );

  return (
    <div className="px-[var(--spacing-05)] pt-[var(--spacing-05)]">
      <p className="pb-[var(--spacing-03)] text-[12px] font-medium leading-[1.4] text-ink-muted">{T.COLLECTION_PRIVATE}</p>
      {body}
      {creating ? (
        <NewCollectionSheet
          onClose={() => setCreating(false)}
          onCreated={(c) => {
            setCreating(false);
            q.setData((d) => ({ items: [c, ...d.items] }));
          }}
        />
      ) : null}
      {deleteTarget ? (
        <ConfirmDeleteDialog
          title={`${deleteTarget.name} 삭제`}
          description="컬렉션만 삭제되며, 안에 있던 장소의 방문 기록은 유지돼요."
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}

'use client';
// S-08 공유 링크 및 위치 안내 — 장소별 공유 범위는 MY 각 맛집 상세에서 개별 선택한다.
import { useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { ErrorState, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/fetch-api';
import { LINK_COPIED_TOAST, shareOrCopy } from '@/lib/share';
import { useApiQuery } from '@/lib/use-api-query';
import type { MeResult, ShareLinkResult, VisibilityRequest } from '@/types/api';
import { BackHeader } from './BackHeader';
import { FriendKnowledgeGraphCard } from './FriendKnowledgeGraphCard';
import * as T from './copy';

export function VisibilityScreen() {
  const { showToast } = useToast();
  const me = useApiQuery<MeResult>('/api/me');
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  async function makeLink() {
    if (me.status !== 'success' || linking) return;
    setLinking(true);
    if (me.data.visibility !== 'link') {
      const visRes = await apiFetch<MeResult>('/api/me/visibility', {
        method: 'PATCH',
        body: { visibility: 'link' } satisfies VisibilityRequest,
      });
      if (!visRes.ok) {
        setLinking(false);
        showToast(queryErrorMessage(visRes.kind));
        return;
      }
      me.setData(() => visRes.data);
    }
    const r = await apiFetch<ShareLinkResult>('/api/share-links', { method: 'POST', body: {} });
    setLinking(false);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return;
    }
    const outcome = await shareOrCopy(r.data.url);
    if (outcome === 'copied') showToast(LINK_COPIED_TOAST);
    if (outcome === 'manual') setManualLink(r.data.url);
  }

  if (me.status === 'loading')
    return (
      <section className="space-y-[var(--spacing-04)]">
        <BackHeader title={T.VISIBILITY_TITLE} />
        <div className="px-[var(--spacing-05)]"><Skeleton /></div>
      </section>
    );
  if (me.status === 'error')
    return (
      <section className="space-y-[var(--spacing-04)]">
        <BackHeader title={T.VISIBILITY_TITLE} />
        <div className="px-[var(--spacing-05)]"><ErrorState kind={me.kind} onRetry={me.retry} /></div>
      </section>
    );

  return (
    <section className="space-y-[var(--spacing-04)] pb-[var(--spacing-05)]">
      <BackHeader title={T.VISIBILITY_TITLE} />
      <div className="flex flex-col gap-[var(--spacing-04)] px-[var(--spacing-05)]">
        <FriendKnowledgeGraphCard />

        <div className="soft-card flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
          <div className="flex flex-col gap-[var(--spacing-01)]">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
              SHARE LINK
            </p>
            <p className="text-[12px] font-medium leading-[1.45] text-ink-muted">
              각 맛집의 공유 범위(나만 보기·친구 공개·전체공개)는 MY 목록에서 맛집을 눌러 개별 설정할 수 있어요.
            </p>
          </div>
          <Button onClick={() => void makeLink()} disabled={linking}>
            {T.MAKE_LINK}
          </Button>
          {manualLink ? (
            <input
              readOnly
              value={manualLink}
              aria-label={T.SHARE_LINK_LABEL}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-[var(--spacing-09)] rounded-[var(--radius-control)] border border-line bg-canvas px-[var(--spacing-04)] text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            />
          ) : null}
        </div>

        <p className="rounded-[var(--radius-control)] border border-line bg-surface/60 px-[var(--spacing-05)] py-[var(--spacing-04)] text-[12px] font-medium leading-[1.45] text-ink-muted">
          {T.LOCATION_NOTICE_1}
          <br />
          {T.LOCATION_NOTICE_2}
        </p>
      </div>
    </section>
  );
}

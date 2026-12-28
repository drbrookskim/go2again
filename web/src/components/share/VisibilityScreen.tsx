'use client';
// S-08 공개 범위 설정 — REQ-06(AC-2·3·6), REQ-05(AC-2·4·5), EX-10, D-01
// 기본은 친구 공개(맞팔 친구에게만, 웹 링크에는 비공개). 링크 공개는 사용자가 직접 켠다.
// [ 내 맛집 지도 링크 만들기 ]는 링크 공개일 때만 활성이고(공개 범위 저장 중에는 비활성, QA M6), 누르면 링크를 만들어 공유 시트(없으면 복사)를 연다. 파일 내보내기 없음.
import { useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { ErrorState, RETRY_LABEL, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/fetch-api';
import { LINK_COPIED_TOAST, shareOrCopy } from '@/lib/share';
import { useApiQuery } from '@/lib/use-api-query';
import type { MeResult, ShareLinkResult, Visibility, VisibilityRequest } from '@/types/api';
import { BackHeader } from './BackHeader';
import * as T from './copy';

export function VisibilityScreen() {
  const { showToast } = useToast();
  const me = useApiQuery<MeResult>('/api/me');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<Visibility | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  async function change(next: Visibility) {
    if (me.status !== 'success' || saving) return;
    const prev = me.data.visibility;
    if (prev === next) return;
    setSaving(true);
    setFailed(null);
    me.setData((d) => ({ ...d, visibility: next }));
    const r = await apiFetch<MeResult>('/api/me/visibility', {
      method: 'PATCH',
      body: { visibility: next } satisfies VisibilityRequest,
    });
    setSaving(false);
    if (!r.ok) {
      me.setData((d) => ({ ...d, visibility: prev })); // 선택은 이전 값으로 되돌린다
      setFailed(next);
      return;
    }
    me.setData(() => r.data);
    if (next !== 'link') setManualLink(null);
    // 토스트는 항상 '바뀐 뒤 상태' 기준(리더 결정): 나만 보기 → "친구에게도 보이지 않아요",
    // 링크 공개에서 친구 공개로 → "링크 공개를 껐어요…"
    if (next === 'private') showToast(T.PRIVATE_TOAST);
    else if (prev === 'link') showToast(T.LINK_OFF_TOAST);
  }

  async function makeLink() {
    setLinking(true);
    const r = await apiFetch<ShareLinkResult>('/api/share-links', { method: 'POST', body: {} });
    setLinking(false);
    if (!r.ok) {
      showToast(r.code === 'VISIBILITY_NOT_LINK' ? T.MAKE_LINK_DISABLED : queryErrorMessage(r.kind));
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

  const current = me.data.visibility;
  return (
    <section className="space-y-[var(--spacing-04)] pb-[var(--spacing-05)]">
      <BackHeader title={T.VISIBILITY_TITLE} />
      <div className="flex flex-col gap-[var(--spacing-04)] px-[var(--spacing-05)]">
        <fieldset
          className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-05)]"
          disabled={saving}
        >
          <legend className="float-left mb-[var(--spacing-04)] w-full text-base font-bold leading-[1.3] text-ink">
            {T.VISIBILITY_QUESTION}
          </legend>
          <div className="clear-both flex flex-col gap-[var(--spacing-03)]">
            {T.VISIBILITY_OPTIONS.map((o) => {
              const selected = current === o.value;
              return (
                <label
                  key={o.value}
                  className={`flex min-h-[var(--spacing-10)] cursor-pointer items-start gap-[var(--spacing-04)] rounded-[var(--radius-control)] border px-[var(--spacing-04)] py-[var(--spacing-04)] transition focus-within:outline focus-within:outline-2 focus-within:outline-brand ${
                    selected
                      ? 'border-brand/60 bg-brand-soft'
                      : 'border-line bg-surface-2/50 hover:border-brand/40 hover:bg-surface-2'
                  }`}
                >
                  <input
                    type="radio"
                    name="visibility"
                    value={o.value}
                    checked={selected}
                    onChange={() => void change(o.value)}
                    className="mt-[var(--spacing-01)] h-[var(--spacing-05)] w-[var(--spacing-05)] shrink-0 accent-[var(--brand)]"
                    aria-labelledby={`vis-${o.value}-label`}
                    aria-describedby={`vis-${o.value}`}
                  />
                  <span className="flex flex-col">
                    <span id={`vis-${o.value}-label`} className="text-sm font-bold leading-[1.3] text-ink">
                      {o.label}
                    </span>
                    <span id={`vis-${o.value}`} className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.35] text-ink-muted">
                      {o.desc}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {failed ? (
          <div role="alert" className="flex items-center justify-between gap-[var(--spacing-03)] rounded-[var(--radius-control)] border border-accent/40 bg-surface px-[var(--spacing-05)] py-[var(--spacing-04)]">
            <p className="text-sm font-semibold text-ink">{T.CHANGE_FAILED}</p>
            <Button variant="secondary" onClick={() => void change(failed)}>
              {RETRY_LABEL}
            </Button>
          </div>
        ) : null}

        <div className="soft-card flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            SHARE LINK
          </p>
          <Button onClick={() => void makeLink()} disabled={current !== 'link' || linking || saving} aria-describedby="make-link-hint">
            {T.MAKE_LINK}
          </Button>
          {current !== 'link' ? (
            <p id="make-link-hint" className="text-[12px] font-medium leading-[1.4] text-ink-muted">
              {T.MAKE_LINK_DISABLED}
            </p>
          ) : null}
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

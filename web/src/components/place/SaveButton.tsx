'use client';
// MY 등록/해제 버튼:
// - 미등록 상태에서 누르면 'MY에 등록하기' 모달을 열어 '실제 방문했어요' 체크 옵션 후 등록한다.
// - 실제 방문을 체크하고 등록하면 MY 등록과 함께 북마크의 '실제방문'으로 이동한다.
import { useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { queryErrorMessage } from '@/components/states/ErrorState';
import { Button, buttonClass } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { apiFetch } from '@/lib/fetch-api';
import { markDataMutated } from '@/lib/mutation-sync';
import type { SaveRequest, SaveResult, SaveSource } from '@/types/api';
import { SAVE, SAVED } from '@/components/home/copy';

type Props = {
  placeId: string;
  placeName: string;
  saved: boolean;
  source: SaveSource;
  compact?: boolean;
  iconOnly?: boolean;
  onChange?: (saved: boolean, visited?: boolean) => void;
};

function MyStarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2.9 14.9 8.7l6.4.9-4.6 4.5 1.1 6.4L12 17.5 6.2 20.5l1.1-6.4L2.7 9.6l6.4-.9L12 2.9Z" />
    </svg>
  );
}

export function SaveButton({
  placeId,
  placeName,
  saved,
  source,
  compact = false,
  iconOnly = false,
  onChange,
}: Props) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [visitedChecked, setVisitedChecked] = useState(true);

  async function confirmRegister() {
    if (busy) return;
    setBusy(true);
    const r = await apiFetch<SaveResult>('/api/saves', {
      method: 'POST',
      body: { placeId, source, visited: visitedChecked } satisfies SaveRequest,
    });
    setBusy(false);
    if (r.ok) {
      setConfirmOpen(false);
      onChange?.(r.data.saved, visitedChecked);
      markDataMutated();
      window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
      showToast(
        visitedChecked
          ? 'MY에 등록하고 실제방문으로 반영했어요'
          : 'MY에 등록했어요 (북마크는 방문예정 유지)',
      );
      return;
    }
    showToast(queryErrorMessage(r.kind));
  }

  async function unregister() {
    if (busy) return;
    setBusy(true);
    onChange?.(false);
    const r = await apiFetch<SaveResult>(`/api/saves/${encodeURIComponent(placeId)}`, { method: 'DELETE' });
    setBusy(false);
    if (r.ok) {
      onChange?.(r.data.saved);
      markDataMutated();
      window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
      showToast('MY에서 해제했어요');
      return;
    }
    onChange?.(true);
    showToast(queryErrorMessage(r.kind));
  }

  function handleClick() {
    if (busy) return;
    if (saved) {
      void unregister();
    } else {
      setVisitedChecked(true);
      setConfirmOpen(true);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`${placeName} ${saved ? SAVED : SAVE}`}
        title={saved ? 'MY 등록됨 (탭하여 해제)' : 'MY에 등록하기'}
        onClick={handleClick}
        disabled={busy}
        className={
          iconOnly
            ? `inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition active:scale-[0.95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 ${
                saved
                  ? 'border-brand bg-brand text-brand-ink shadow-sm hover:brightness-95'
                  : 'border-line bg-surface-2/80 text-ink-muted hover:border-brand/50 hover:bg-brand-soft hover:text-brand'
              }`
            : buttonClass(
                saved ? 'primary' : 'secondary',
                compact ? 'min-h-9 shrink-0 whitespace-nowrap px-3.5 text-xs' : 'min-w-20',
              )
        }
      >
        {iconOnly ? <MyStarIcon filled={saved} /> : saved ? SAVED : SAVE}
      </button>

      {confirmOpen ? (
        <Dialog
          title="MY에 등록하기"
          lead={placeName}
          onClose={() => {
            if (!busy) setConfirmOpen(false);
          }}
          testId="my-register-dialog"
        >
          <label className="flex cursor-pointer items-start gap-[var(--spacing-03)] rounded-[var(--radius-control)] border border-line bg-surface-2/50 p-[var(--spacing-04)] transition hover:border-brand/50">
            <input
              type="checkbox"
              checked={visitedChecked}
              disabled={busy}
              onChange={(e) => setVisitedChecked(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-bold leading-[1.3] text-ink">실제 방문했어요</span>
              <span className="text-[12px] font-medium leading-[1.4] text-ink-muted">
                체크하면 북마크의 &lsquo;실제방문&rsquo;으로 이동하고, 해제하면 &lsquo;방문예정&rsquo;에 유지돼요.
              </span>
            </span>
          </label>

          <div className="mt-[var(--spacing-04)] flex items-center gap-[var(--spacing-02)]">
            <Button
              type="button"
              variant="primary"
              className="min-h-10 flex-1 text-xs"
              disabled={busy}
              onClick={() => void confirmRegister()}
            >
              {busy ? '등록 중…' : 'MY 등록'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 px-5 text-xs"
              disabled={busy}
              onClick={() => setConfirmOpen(false)}
            >
              취소
            </Button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

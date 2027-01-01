'use client';
// REQ-07 AC-1 `[ 저장 ]` ↔ `[ 저장됨 ]`. 다시 누르면 해제. place_saved는 서버가 기록한다(source 전달).
// 저장 수는 어디에도 보이지 않는다.
import { useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { queryErrorMessage } from '@/components/states/ErrorState';
import { buttonClass } from '@/components/ui/Button';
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
  onChange?: (saved: boolean) => void;
};

export function SaveButton({ placeId, placeName, saved, source, compact = false, onChange }: Props) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    const next = !saved;
    setBusy(true);
    onChange?.(next); // 바로 바꿔 보이고 실패하면 되돌린다
    const r = next
      ? await apiFetch<SaveResult>('/api/saves', { method: 'POST', body: { placeId, source } satisfies SaveRequest })
      : await apiFetch<SaveResult>(`/api/saves/${encodeURIComponent(placeId)}`, { method: 'DELETE' });
    setBusy(false);
    if (r.ok) {
      onChange?.(r.data.saved);
      markDataMutated();
      window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
      showToast(r.data.saved ? 'MY에 등록했어요' : 'MY에서 해제했어요');
      return;
    }
    onChange?.(saved);
    showToast(queryErrorMessage(r.kind));
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`${placeName} ${saved ? SAVED : SAVE}`}
      onClick={() => void toggle()}
      disabled={busy}
      className={buttonClass(
        saved ? 'primary' : 'secondary',
        compact ? 'min-h-9 shrink-0 whitespace-nowrap px-3.5 text-xs' : 'min-w-20',
      )}
    >
      {saved ? SAVED : SAVE}
    </button>
  );
}

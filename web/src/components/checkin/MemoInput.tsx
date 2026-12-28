'use client';
// S-03 한 줄 메모(REQ-12 AC-1·AC-2, D-12). 선택 입력이고, 안 남겨도 기록은 이미 완료다.
// 40자(코드포인트)를 넘기면 입력이 멈추고 카운터가 "40/40"이 된다. 줄바꿈은 받지 않는다.
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { RETRY_LABEL } from '@/components/states/ErrorState';
import { MEMO_MAX_LENGTH } from '@/domain/constants';
import { apiFetch } from '@/lib/fetch-api';
import type { MemoRequest, MemoResult } from '@/types/api';
import * as T from './copy';

/** 코드포인트 기준으로 자르고 줄바꿈을 지운다 */
export function clampMemo(raw: string): string {
  return Array.from(raw.replace(/[\r\n]+/g, ' ')).slice(0, MEMO_MAX_LENGTH).join('');
}

export function MemoInput({ visitId, onSaved }: { visitId: string; onSaved: (memo: string | null) => void }) {
  const [memo, setMemo] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const length = Array.from(memo).length;

  async function submit() {
    setStatus('saving');
    const r = await apiFetch<MemoResult>(`/api/visits/${encodeURIComponent(visitId)}/memo`, {
      method: 'PATCH',
      body: { memo: memo.trim() } satisfies MemoRequest,
    });
    if (r.ok) {
      onSaved(r.data.memo);
      return;
    }
    setStatus('failed');
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (status !== 'saving') void submit();
      }}
    >
      <label htmlFor="memo-input" className="text-base font-medium text-ink">
        {T.MEMO_TITLE}
      </label>
      <input
        id="memo-input"
        type="text"
        value={memo}
        onChange={(e) => setMemo(clampMemo(e.target.value))}
        enterKeyHint="done"
        aria-describedby="memo-count"
        className="min-h-11 rounded-xl border border-line px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
      />
      <div className="flex items-center justify-between">
        <span id="memo-count" className="text-sm text-ink-muted">
          {length}/{MEMO_MAX_LENGTH}
        </span>
        <Button type="submit" disabled={status === 'saving'}>
          {T.MEMO_SAVE}
        </Button>
      </div>
      {status === 'failed' ? (
        <div role="alert" className="flex items-center justify-between gap-2">
          <p className="text-sm text-ink">{T.MEMO_FAILED}</p>
          <Button variant="secondary" onClick={() => void submit()}>
            {RETRY_LABEL}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

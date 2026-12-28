'use client';
// S-05 새 컬렉션 시트 — REQ-09 AC-1·AC-3. 이름은 제안 칩을 탭하거나 직접 입력(20자). 공개 범위 선택 UI는 없다.
import { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { queryErrorMessage } from '@/components/states/ErrorState';
import { COLLECTION_NAME_MAX_LENGTH } from '@/domain/constants';
import { apiFetch } from '@/lib/fetch-api';
import type { CollectionCreateRequest, CollectionSummary } from '@/types/api';
import * as T from './copy';

const clampName = (v: string) => Array.from(v.replace(/[\r\n]+/g, ' ')).slice(0, COLLECTION_NAME_MAX_LENGTH).join('');

export function NewCollectionSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (c: CollectionSummary) => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function create() {
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    const r = await apiFetch<CollectionSummary>('/api/collections', {
      method: 'POST',
      body: { name: trimmed } satisfies CollectionCreateRequest,
    });
    setBusy(false);
    if (r.ok) onCreated(r.data);
    else setError(queryErrorMessage(r.kind));
  }

  return (
    <Dialog title={T.NEW_COLLECTION_TITLE} onClose={onClose} busy={busy} testId="new-collection">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label htmlFor="collection-name" className="text-sm font-medium text-ink">
          {T.NAME_LABEL}
        </label>
        <div className="flex flex-wrap gap-2">
          {T.NAME_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={trimmed === s}
              onClick={() => setName(s)}
              className="min-h-11 rounded-full border border-line px-4 text-base aria-pressed:border-brand aria-pressed:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            >
              {s}
            </button>
          ))}
        </div>
        <input
          id="collection-name"
          value={name}
          onChange={(e) => setName(clampName(e.target.value))}
          className="min-h-11 rounded-xl border border-line px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        />
        <p className="text-sm text-ink-muted">{T.COLLECTION_PRIVATE}</p>
        {error ? (
          <p role="alert" className="text-sm text-ink">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={!trimmed || busy}>
          {T.CREATE}
        </Button>
      </form>
    </Dialog>
  );
}

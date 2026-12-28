// S-05 기록 행: 장소별 1행(REQ-02 AC-4). Carbon 중첩 반경(--radius-nested) & 내부 패딩(--spacing-04) 통일.
import Link from 'next/link';

export function RecordRow({
  placeId,
  text,
  memo,
  badge,
  action,
}: {
  placeId: string;
  text: string;
  memo?: string | null;
  badge?: string | null;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-[var(--spacing-03)] rounded-[var(--radius-nested)] border border-line bg-surface-2/50 px-[var(--spacing-04)] py-[var(--spacing-03)] transition hover:border-brand/40 hover:bg-surface-2">
      <Link
        href={`/places/${encodeURIComponent(placeId)}`}
        className="flex min-h-[var(--spacing-09)] min-w-0 flex-1 cursor-pointer flex-col justify-center gap-[var(--spacing-01)] rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <span className="flex flex-wrap items-center gap-[var(--spacing-02)] text-sm font-semibold leading-[1.4] text-ink">
          <span className="break-words">{text}</span>
          {badge ? (
            <span className="rounded-[var(--radius-nested)] border border-line bg-surface px-[var(--spacing-03)] py-[var(--spacing-01)] text-[11px] font-semibold leading-[1.2] text-ink-muted">
              {badge}
            </span>
          ) : null}
        </span>
        {memo ? <span className="text-[12px] font-medium leading-[1.35] text-ink-muted">{memo}</span> : null}
      </Link>
      {action}
    </li>
  );
}

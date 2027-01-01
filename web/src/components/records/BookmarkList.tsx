'use client';
// 북마크 균일 리스트 컴포넌트:
// - 모든 행 동일 높이(h-[68px]), 긴 줄 말줄임(truncate)
// - Media(카테고리 스케치 아이콘) · Title(굵은 1행) · Text(연한 2행) · End slot(배지/삭제/화살표)
// - 행 전체 클릭(스트레치 링크) + 방향키(↑/↓/Home/End) 행 이동 키보드 접근성
import Link from 'next/link';
import { useRef } from 'react';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';

export type BookmarkListRow = {
  placeId: string;
  title: string;
  secondaryText: string;
  category: string;
  highlighted?: boolean;
  endBadge?: string | null;
  onDelete: () => void;
};

export function BookmarkList({
  ariaLabel,
  rows,
}: {
  ariaLabel: string;
  rows: BookmarkListRow[];
}) {
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLAnchorElement>, idx: number) {
    if (rows.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      linkRefs.current[(idx + 1) % rows.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      linkRefs.current[(idx - 1 + rows.length) % rows.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      linkRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      linkRefs.current[rows.length - 1]?.focus();
    }
  }

  return (
    <ul
      aria-label={ariaLabel}
      className="divide-y divide-line/60 overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface"
    >
      {rows.map((row, idx) => (
        <li
          key={row.placeId}
          className="group relative flex h-[68px] items-center gap-[var(--spacing-04)] px-[var(--spacing-04)] transition-colors hover:bg-surface-2/55 focus-within:bg-surface-2/55"
        >
          {/* Media: 시작 아이콘 */}
          <span
            aria-hidden="true"
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              row.highlighted ? 'place-medallion-featured' : 'place-medallion'
            }`}
          >
            <span className="place-medallion-ring pointer-events-none absolute inset-[3px] rounded-full" />
            <SketchCategoryIcon
              category={row.category}
              size={18}
              strokeWidth={1.55}
              className="place-medallion-icon relative"
            />
          </span>

          {/* Title + Text (전체 행 클릭 스트레치 링크 + 방향키 이동) */}
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
            <Link
              ref={(el) => {
                linkRefs.current[idx] = el;
              }}
              href={`/places/${encodeURIComponent(row.placeId)}`}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className="truncate text-[14px] font-bold leading-[1.3] text-ink transition-colors group-hover:text-brand after:absolute after:inset-0 after:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {row.title}
            </Link>
            <p className="truncate text-[12px] font-medium leading-[1.35] text-ink-muted">
              {row.secondaryText}
            </p>
          </div>

          {/* End slot: 상태 배지 · 삭제 버튼(z-10) · 화살표 */}
          <div className="relative z-10 flex shrink-0 items-center gap-[var(--spacing-02)]">
            {row.endBadge ? (
              <span
                className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                  row.highlighted
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-line bg-surface-2 text-ink-muted'
                }`}
              >
                {row.endBadge}
              </span>
            ) : null}
            <button
              type="button"
              aria-label={`${row.title} 삭제`}
              onClick={row.onDelete}
              className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-nested)] border border-line bg-surface px-2.5 text-[11px] font-semibold leading-none text-ink-muted transition hover:border-accent/60 hover:bg-surface-2 hover:text-accent active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            >
              삭제
            </button>
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 text-ink-muted/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
          </div>
        </li>
      ))}
    </ul>
  );
}

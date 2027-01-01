'use client';
// 북마크 균일 리스트 컴포넌트:
// - 모든 행 동일 높이(h-[68px]), 긴 줄 말줄임(truncate)
// - Media(카테고리 스케치 아이콘) · Title(굵은 1행) · Text(연한 2행) · End slot(배지/화살표)
// - 우측→좌측 슬라이드(스와이프) 시 우측에 빨간색 삭제 버튼 노출
// - 행 전체 클릭 + 방향키(↑/↓/Home/End) 행 이동, Delete/Backspace/← 키로 삭제 액션 열기
import Link from 'next/link';
import { useRef, useState } from 'react';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';

const DELETE_REVEAL_W = 84;

export type BookmarkListRow = {
  placeId: string;
  title: string;
  secondaryText: string;
  category: string;
  highlighted?: boolean;
  endBadge?: string | null;
  onDelete: () => void;
};

function SwipeBookmarkItem({
  row,
  isOpen,
  onOpen,
  onClose,
  linkRef,
  onRowKeyDown,
}: {
  row: BookmarkListRow;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  linkRef: (el: HTMLAnchorElement | null) => void;
  onRowKeyDown: (e: React.KeyboardEvent<HTMLAnchorElement>) => void;
}) {
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    baseOffset: number;
    locked: 'none' | 'x' | 'y';
    lastX: number;
    lastT: number;
    vx: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const offset = dragOffset !== null ? dragOffset : isOpen ? -DELETE_REVEAL_W : 0;
  const isDragging = dragOffset !== null;

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClickRef.current = false;
    dragRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOffset: isOpen ? -DELETE_REVEAL_W : 0,
      locked: 'none',
      lastX: e.clientX,
      lastT: performance.now(),
      vx: 0,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (d.locked === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        d.locked = 'y';
        return;
      }
      d.locked = 'x';
      suppressClickRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore capture error
      }
    }
    if (d.locked !== 'x') return;

    const now = performance.now();
    const dt = Math.max(1, now - d.lastT) / 1000;
    d.vx = d.vx * 0.5 + ((e.clientX - d.lastX) / dt) * 0.5;
    d.lastX = e.clientX;
    d.lastT = now;

    const raw = d.baseOffset + dx;
    // 좌측(열림)으로는 약간의 러버밴드 허용, 우측(닫힘)은 0에서 멈춤
    const clamped =
      raw > 0
        ? 0
        : raw < -DELETE_REVEAL_W
          ? -DELETE_REVEAL_W + (raw + DELETE_REVEAL_W) * 0.25
          : raw;
    setDragOffset(clamped);
  }

  function onPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    dragRef.current = null;
    if (d.locked !== 'x') return;

    const current = dragOffset ?? d.baseOffset;
    setDragOffset(null);
    if (current < -DELETE_REVEAL_W / 2 || d.vx < -320) {
      onOpen();
    } else {
      onClose();
    }
  }

  function handleLinkClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (suppressClickRef.current) {
      e.preventDefault();
      suppressClickRef.current = false;
      return;
    }
    if (isOpen) {
      e.preventDefault();
      onClose();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLAnchorElement>) {
    if (e.key === 'ArrowLeft' || e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onOpen();
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        onClose();
      }
      return;
    }
    onRowKeyDown(e);
  }

  return (
    <li className="relative h-[68px] overflow-hidden bg-surface">
      {/* 뒷면 우측 빨간색 삭제 액션 영역 */}
      <div className="absolute inset-y-0 right-0 flex w-[84px] items-stretch">
        <button
          type="button"
          aria-label={`${row.title} 삭제`}
          onClick={() => {
            onClose();
            row.onDelete();
          }}
          className="flex w-full cursor-pointer flex-col items-center justify-center gap-0.5 bg-[#e5484d] text-[12px] font-bold leading-none text-white transition-colors hover:bg-[#d9383d] active:bg-[#c82d32] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 6h18" />
            <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          </svg>
          <span>삭제</span>
        </button>
      </div>

      {/* 앞면 슬라이드 행 */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        style={{
          transform: `translate3d(${offset}px, 0, 0)`,
          touchAction: 'pan-y',
        }}
        className={`group relative z-10 flex h-full w-full select-none items-center gap-[var(--spacing-04)] bg-surface px-[var(--spacing-04)] hover:bg-surface-2/55 focus-within:bg-surface-2/55 ${
          isDragging
            ? ''
            : 'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
        }`}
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
            ref={linkRef}
            href={`/places/${encodeURIComponent(row.placeId)}`}
            onClick={handleLinkClick}
            onKeyDown={handleKeyDown}
            className="truncate text-[14px] font-bold leading-[1.3] text-ink transition-colors group-hover:text-brand after:absolute after:inset-0 after:content-[''] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {row.title}
          </Link>
          <p className="truncate text-[12px] font-medium leading-[1.35] text-ink-muted">
            {row.secondaryText}
          </p>
        </div>

        {/* End slot: 상태 배지 · 화살표 */}
        <div className="flex shrink-0 items-center gap-[var(--spacing-02)]">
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
      </div>
    </li>
  );
}

export function BookmarkList({
  ariaLabel,
  rows,
}: {
  ariaLabel: string;
  rows: BookmarkListRow[];
}) {
  const [openPlaceId, setOpenPlaceId] = useState<string | null>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  function handleRowKeyDown(e: React.KeyboardEvent<HTMLAnchorElement>, idx: number) {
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
        <SwipeBookmarkItem
          key={row.placeId}
          row={row}
          isOpen={openPlaceId === row.placeId}
          onOpen={() => setOpenPlaceId(row.placeId)}
          onClose={() => setOpenPlaceId((cur) => (cur === row.placeId ? null : cur))}
          linkRef={(el) => {
            linkRefs.current[idx] = el;
          }}
          onRowKeyDown={(e) => handleRowKeyDown(e, idx)}
        />
      ))}
    </ul>
  );
}

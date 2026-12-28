'use client';
// 모달·바텀시트 공통 틀. role="dialog" + aria-modal, 열릴 때 첫 포커스, Esc·바깥 탭으로 닫기,
// 닫힐 때 연 요소로 포커스를 돌려준다. Tab 순환은 대화상자 안에 가둔다.
import { useEffect, useId, useRef } from 'react';

type Props = {
  /** 제목(aria-labelledby). 화면에 보이는 첫 줄 문구 */
  title: React.ReactNode;
  /** 제목 위 안내(예: EX-01 "위치 없이도 괜찮아요…") */
  lead?: React.ReactNode;
  children: React.ReactNode;
  onClose?: () => void;
  variant?: 'sheet' | 'center';
  busy?: boolean;
  /** 바뀌면 안쪽 첫 요소로 포커스를 옮긴다(시트 단계 전환) */
  focusKey?: string;
  testId?: string;
};

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({ title, lead, children, onClose, variant = 'sheet', busy = false, focusKey, testId }: Props) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    };
  }, []);

  useEffect(() => {
    const el = panel.current;
    const first = el?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? el)?.focus();
  }, [focusKey]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape' && onCloseRef.current) {
      e.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (e.key !== 'Tab' || !panel.current) return;
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const position =
    variant === 'sheet'
      ? 'items-end'
      : 'items-center px-[var(--spacing-05)]';
  const shape =
    variant === 'sheet'
      ? 'max-h-[88dvh] w-full max-w-[480px] rounded-t-[var(--radius-card)] pb-[max(var(--spacing-05),env(safe-area-inset-bottom))]'
      : 'w-full max-w-[448px] rounded-[var(--radius-panel)]';

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center bg-black/45 backdrop-blur-[2px] ${position}`}
      data-testid={testId ? `${testId}-backdrop` : undefined}
      onClick={(e) => {
        // 바깥(어두운 영역)을 누르면 닫는다. 닫을 수 없는 상태(onClose 없음)면 무시
        if (e.target === e.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy || undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-testid={testId}
        className={`flex flex-col gap-[var(--spacing-04)] overflow-y-auto border-t border-line/60 bg-paper p-[var(--spacing-05)] shadow-xl outline-none ${shape}`}
      >
        {variant === 'sheet' ? (
          <span
            aria-hidden="true"
            className="mx-auto -mt-1 mb-0.5 block h-1 w-9 shrink-0 rounded-full bg-line"
          />
        ) : null}
        {lead ? (
          <p role="status" className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-ink">
            {lead}
          </p>
        ) : null}
        <h2 id={titleId} className="text-lg font-bold text-ink">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

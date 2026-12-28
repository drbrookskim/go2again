'use client';
// REQ-01 공통 CTA `[ 📷 다녀왔어요 ]` (WF 0-2). 홈·기록·친구 탭과 S-04에서 하단 고정.
// 문구는 이것 하나만 쓴다. 누르면 S-02 시트를 연다(checkin_started는 CheckinProvider가 보낸다).
import { useCheckin } from '@/components/checkin/CheckinProvider';
import { SketchCamera } from '@/components/ui/SketchIcons';
import type { EntryPoint } from '@/types/api';

export const CHECKIN_CTA_LABEL = '다녀왔어요';

export function CheckinCta({ entryPoint }: { entryPoint: EntryPoint }) {
  const { openCheckin } = useCheckin();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--spacing-10)+env(safe-area-inset-bottom))] z-30 mx-auto w-full max-w-[480px] px-[var(--spacing-05)] pb-[var(--spacing-05)] ps-[max(var(--spacing-05),env(safe-area-inset-left))] pe-[max(var(--spacing-05),env(safe-area-inset-right))]">
      <button
        type="button"
        onClick={() => openCheckin(entryPoint)}
        className="pointer-events-auto flex min-h-[var(--spacing-09)] w-full cursor-pointer items-center justify-center gap-[var(--spacing-03)] rounded-full bg-accent text-base font-bold leading-[1.25] text-accent-ink shadow-float transition hover:bg-accent-strong active:scale-[0.99] active:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <SketchCamera size={18} />
        {CHECKIN_CTA_LABEL}
      </button>
    </div>
  );
}

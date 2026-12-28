'use client';
// `<` 뒤로 + 제목 헤더(S-08, 6-b)
import { useRouter } from 'next/navigation';
import { SketchArrowLeft } from '@/components/ui/SketchIcons';

export function BackHeader({ title }: { title: string }) {
  const router = useRouter();
  return (
    <div className="px-[var(--spacing-05)] pt-[var(--spacing-04)]">
      <header className="soft-card flex min-h-14 items-center gap-[var(--spacing-03)] rounded-[var(--radius-panel)] px-[var(--spacing-04)] py-[var(--spacing-03)]">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="뒤로"
          title="뒤로"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2/80 text-ink transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <SketchArrowLeft size={16} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold leading-[1.25] tracking-[-0.02em] text-ink">
          {title}
        </h1>
      </header>
    </div>
  );
}

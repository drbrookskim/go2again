// Settings 탭(/me). IBM Carbon 토큰($spacing-01~$spacing-13) & 반경 토큰 통일.
// 공개 범위 화면(S-08, /me/visibility)은 M5. 다른 요소(활동 수치 등)를 추가하지 않는다.
import Link from 'next/link';
import { signOut } from '@/auth';
import { PageHero } from '@/components/layout/PageHero';
import { PreferredMapCard } from '@/components/settings/PreferredMapCard';
import { NotificationSettingsCard } from '@/components/settings/NotificationSettingsCard';
import { SketchArrowRight, SketchLogout, SketchShield } from '@/components/ui/SketchIcons';

async function logout() {
  'use server';
  await signOut({ redirectTo: '/welcome' });
}

const ROW =
  'group flex min-h-[var(--spacing-10)] w-full cursor-pointer items-center justify-between gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)] text-start text-ink transition ' +
  'hover:bg-surface-2/70 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand';

export default function MePage() {
  return (
    <section className="space-y-[var(--spacing-05)]">
      <PageHero
        eyebrow="SETTINGS · PRIVACY"
        title="공개 범위 및 계정"
        description={
          <span className="flex flex-wrap items-center gap-x-[var(--spacing-04)] gap-y-[var(--spacing-02)]">
            <span>
              지도 <strong className="font-bold text-brand">공개 범위</strong>
            </span>
            <span>
              연동 <strong className="font-bold text-ink">네이버·카카오·구글</strong>
            </span>
          </span>
        }
      />

      <div className="flex flex-col gap-[var(--spacing-05)] px-[var(--spacing-05)]">
        <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
          <Link href="/me/visibility" className={ROW}>
            <div className="flex min-w-0 items-center gap-[var(--spacing-04)]">
              <span className="flex h-[var(--spacing-08)] w-[var(--spacing-08)] shrink-0 items-center justify-center rounded-[var(--radius-nested)] bg-brand-soft text-brand">
                <SketchShield size={20} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-[1.3] text-ink">친구들과의 맛집 지도</p>
                <p className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.35] text-ink-muted">
                  공유 링크 만들기 · 위치 안내
                </p>
              </div>
            </div>
            <SketchArrowRight
              size={18}
              className="shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
            />
          </Link>
        </div>

        <PreferredMapCard />

        <NotificationSettingsCard />

        <form action={logout} className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
          <button
            type="submit"
            className="group flex min-h-[var(--spacing-10)] w-full cursor-pointer items-center justify-between gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)] text-start text-ink transition hover:bg-surface-2/70 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
          >
            <span className="flex min-w-0 items-center gap-[var(--spacing-04)]">
              <span className="flex h-[var(--spacing-08)] w-[var(--spacing-08)] shrink-0 items-center justify-center rounded-[var(--radius-nested)] bg-accent/12 text-accent">
                <SketchLogout size={20} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-[1.3] text-ink">로그아웃</span>
                <span className="mt-[var(--spacing-01)] block text-[12px] font-medium leading-[1.35] text-ink-muted">
                  현재 계정에서 안전하게 나가요
                </span>
              </span>
            </span>
            <SketchArrowRight
              size={18}
              className="shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-accent"
            />
          </button>
        </form>
      </div>
    </section>
  );
}

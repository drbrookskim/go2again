// 로그인(/login): Google 계정 OAuth 기본 진입.
// 로컬·QA 환경에서만 접힌(collapsed) 보조 영역으로 dev 테스트 계정을 제공한다(운영 배포 시 자동 제거).
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isGoogleAuthEnabled, signIn } from '@/auth';
import { BrandMark } from '@/components/ui/BrandMark';
import { buttonClass } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { prisma } from '@/server/db';
import { isDevLoginEnabled } from '@/server/dev-login';

export const dynamic = 'force-dynamic';

/** 미들웨어가 붙인 ?next= 는 같은 사이트 경로만 받는다(열린 리디렉트 방지) */
function safeNext(raw: unknown): string {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/home';
}

async function loginWithGoogle(formData: FormData) {
  'use server';
  const next = safeNext(formData.get('next'));
  await signIn('google', { redirectTo: next });
}

async function loginAs(formData: FormData) {
  'use server';
  const userId = String(formData.get('userId') ?? '');
  const newUserName = String(formData.get('newUserName') ?? '').trim();
  const next = userId ? safeNext(formData.get('next')) : '/onboarding';
  await signIn('dev', { userId, newUserName, redirectTo: next });
  redirect(next);
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const googleEnabled = isGoogleAuthEnabled();
  const devEnabled = isDevLoginEnabled();
  const users = devEnabled
    ? await prisma.user.findMany({
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true },
        take: 20,
      })
    : [];

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col overflow-hidden bg-canvas text-ink sm:border-x sm:border-line/50">
      <div aria-hidden="true" className="diner-glow pointer-events-none absolute inset-0" />

      <header className="relative z-10 flex items-center justify-between gap-[var(--spacing-03)] px-[var(--spacing-05)] py-[var(--spacing-04)]">
        <Link
          href="/"
          aria-label="Go2Again 메인으로 이동"
          className="inline-flex shrink-0 cursor-pointer rounded-[var(--radius-control)] transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        >
          <BrandMark compact />
        </Link>
        <ThemeToggle compact />
      </header>

      <main className="relative z-10 flex flex-1 flex-col justify-center gap-[var(--spacing-04)] px-[var(--spacing-05)] pb-[var(--spacing-08)]">
        <section className="soft-card flex flex-col gap-[var(--spacing-05)] rounded-[var(--radius-panel)] p-[var(--spacing-06)]">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
              Go2Again 고고맛집 · Sign in
            </p>
            <h1 className="mt-[var(--spacing-02)] text-2xl font-bold leading-[1.25] tracking-[-0.02em] text-ink">
              Google 계정으로 시작하기
            </h1>
            <p className="mt-[var(--spacing-02)] text-[13px] font-medium leading-[1.45] text-ink-muted">
              별도 가입 절차 없이 구글 계정 하나로 내 맛집과 친구 지도를 바로 연결해요.
            </p>
          </div>

          <form action={loginWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              disabled={!googleEnabled}
              aria-disabled={!googleEnabled || undefined}
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-[var(--spacing-03)] rounded-full border border-line bg-surface px-5 text-sm font-bold text-ink shadow-[0_4px_14px_-8px_rgba(23,22,20,0.22)] transition hover:border-brand/50 hover:bg-surface-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <GoogleMark />
              <span>Google 계정으로 계속하기</span>
            </button>
          </form>

          {!googleEnabled ? (
            <div
              role="note"
              className="rounded-[var(--radius-control)] border border-brand/30 bg-brand-soft/55 p-[var(--spacing-04)] text-xs leading-[1.5] text-ink"
            >
              <p className="font-bold text-brand">Google OAuth 키 설정이 필요해요</p>
              <p className="mt-1 text-ink-muted">
                <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px] text-ink">web/.env</code>에{' '}
                <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px] text-ink">AUTH_GOOGLE_ID</code>와{' '}
                <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px] text-ink">AUTH_GOOGLE_SECRET</code>을
                추가하고 서버를 재시작하면 활성화돼요.
              </p>
              <p className="mt-1.5 break-all font-mono text-[11px] text-ink-muted">
                콜백 URL: http://localhost:3000/api/auth/callback/google
              </p>
            </div>
          ) : null}

          <p className="text-[11px] font-medium leading-[1.45] text-ink-muted">
            최초 로그인 시 공개 범위 기본값은 <strong className="text-ink">친구 공개</strong>이며, 언제든 설정에서 바꿀 수 있어요.
          </p>
        </section>

        {devEnabled ? (
          <details className="soft-card rounded-[var(--radius-panel)] px-[var(--spacing-05)] py-[var(--spacing-03)]">
            <summary className="cursor-pointer select-none py-1 text-xs font-semibold text-ink-muted hover:text-ink">
              개발 환경 테스트 계정으로 전환
            </summary>
            <div className="mt-[var(--spacing-03)] flex flex-col gap-[var(--spacing-03)] border-t border-line/60 pb-[var(--spacing-02)] pt-[var(--spacing-03)]">
              <ul className="flex flex-col gap-[var(--spacing-02)]">
                {users.map((u) => (
                  <li key={u.id}>
                    <form action={loginAs}>
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="next" value={next} />
                      <button type="submit" className={buttonClass('secondary', 'min-h-10 w-full justify-between px-4 text-xs')}>
                        <span className="truncate font-semibold">{u.name}</span>
                        <span className="shrink-0 font-mono text-[11px] text-ink-muted">{u.id}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={loginAs} className="flex flex-col gap-[var(--spacing-02)] border-t border-line/60 pt-[var(--spacing-03)]">
                <input type="hidden" name="next" value={next} />
                <label htmlFor="newUserName" className="sr-only">
                  새 사용자 이름
                </label>
                <input
                  id="newUserName"
                  name="newUserName"
                  required
                  placeholder="새 사용자 이름"
                  className="min-h-10 w-full rounded-full border border-line bg-canvas px-4 text-xs text-ink placeholder:text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
                />
                <button type="submit" className={buttonClass('primary', 'min-h-10 w-full text-xs')}>
                  새 사용자로 시작
                </button>
              </form>
            </div>
          </details>
        ) : null}
      </main>
    </div>
  );
}

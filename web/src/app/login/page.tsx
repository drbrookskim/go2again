// dev 로그인(/login). 로컬·QA 전용(Q-04). 시드 사용자 고르기 또는 '새 사용자로 시작'(api_contract G절).
// 실제 소셜 로그인이 붙으면 이 화면을 바꾼다. 서비스 화면이 아니라 WF 문구 대상이 아니다.
import { redirect } from 'next/navigation';
import { signIn } from '@/auth';
import { buttonClass } from '@/components/ui/Button';
import { prisma } from '@/server/db';

export const dynamic = 'force-dynamic';

/** 미들웨어가 붙인 ?next= 는 같은 사이트 경로만 받는다(열린 리디렉트 방지) */
function safeNext(raw: unknown): string {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/home';
}

async function loginAs(formData: FormData) {
  'use server';
  const userId = String(formData.get('userId') ?? '');
  const newUserName = String(formData.get('newUserName') ?? '').trim();
  // 새 사용자는 가입 직후 화면(S-10 /onboarding)으로 바로 보낸다(QA M2-B1)
  const next = userId ? safeNext(formData.get('next')) : '/onboarding';
  await signIn('dev', { userId, newUserName, redirectTo: next });
  redirect(next);
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true },
    take: 20,
  });
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center overflow-hidden bg-canvas px-[var(--spacing-05)] py-[var(--spacing-06)] text-ink sm:border-x sm:border-line/50">
      <div aria-hidden="true" className="diner-glow pointer-events-none absolute inset-0" />
      <section className="soft-card relative flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] p-[var(--spacing-06)]">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">Go2Again 고고맛집 · Dev sign in</p>
        <h1 className="text-2xl font-bold text-ink">dev 로그인</h1>
        <ul className="flex flex-col gap-[var(--spacing-02)]">
          {users.map((u) => (
            <li key={u.id}>
              <form action={loginAs}>
                <input type="hidden" name="userId" value={u.id} />
                <input type="hidden" name="next" value={next} />
                <button type="submit" className={buttonClass('secondary', 'w-full justify-between px-4 text-sm')}>
                  <span className="truncate font-semibold">{u.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-muted">{u.id}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={loginAs} className="flex flex-col gap-[var(--spacing-03)] border-t border-line/60 pt-[var(--spacing-04)]">
          <input type="hidden" name="next" value={next} />
          <label htmlFor="newUserName" className="sr-only">
            새 사용자 이름
          </label>
          <input
            id="newUserName"
            name="newUserName"
            required
            placeholder="새 사용자 이름"
            className="min-h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink placeholder:text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          />
          <button type="submit" className={buttonClass('primary', 'w-full text-sm')}>
            새 사용자로 시작
          </button>
        </form>
      </section>
    </div>
  );
}

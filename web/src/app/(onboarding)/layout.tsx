// S-10 온보딩 전용 레이아웃(하단 탭·CTA 없음, 리더 기본값 5). 로그인 필요.
// (app) 레이아웃 밖에 둔다: (app)은 onboardedAt이 없으면 언제나 /onboarding으로 보내고,
// 이 그룹은 그 리디렉트를 받지 않으므로 요청 헤더(x-pathname)에 기대지 않는다(QA M2-B1 무한 리디렉트 수정).
import { redirect } from 'next/navigation';
import { SessionStart } from '@/components/layout/SessionStart';
import { getSessionUserId } from '@/server/auth-session';

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUserId())) redirect('/welcome');
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <SessionStart platform="app" />
      <main className="mx-auto min-h-dvh w-full max-w-[480px]">{children}</main>
    </div>
  );
}

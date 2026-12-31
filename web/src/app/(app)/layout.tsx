// (app) 그룹 레이아웃: 로그인 필요 화면(S-01·S-04·S-05·S-06·S-08·S-09).
// 미로그인 상태에서도 각 메뉴 페이지는 열어 두고 '로그인이 필요해요' 안내를 보여 준다.
// 로그인 후 onboardedAt이 없으면 /onboarding으로 보낸다(api_contract G절).
// 하단 탭(WF 0-1)·공통 CTA(WF 0-2, REQ-01)·session_started(platform=app)는 AppShell이 맡는다.
import { redirect } from 'next/navigation';
import { LoginRequiredView } from '@/components/auth/LoginRequiredView';
import { AppShell } from '@/components/layout/AppShell';
import { getSessionUser } from '@/server/auth-session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    return (
      <AppShell showCta={false}>
        <LoginRequiredView />
      </AppShell>
    );
  }
  if (!user.onboardedAt) redirect('/onboarding');
  return <AppShell>{children}</AppShell>;
}

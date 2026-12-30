// S-10 온보딩: 첫 화면으로 WelcomeScreen을 보여 주고, [ 시작하기 ] 후 맞팔 제안 단계(?step=connect)로 이동한다.
import { OnboardingScreen } from '@/components/friends/OnboardingScreen';
import { WelcomeScreen } from '@/components/welcome/WelcomeScreen';
import { getSessionUser } from '@/server/auth-session';

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>;
}) {
  const { step } = await searchParams;
  if (step === 'connect') {
    return <OnboardingScreen />;
  }
  const user = await getSessionUser();
  return (
    <WelcomeScreen
      ctaHref="/onboarding?step=connect"
      isLoggedIn={Boolean(user)}
      userName={user?.name ?? null}
      userImage={user?.image ?? null}
      showBottomNav={false}
    />
  );
}

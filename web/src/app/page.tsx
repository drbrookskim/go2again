// 메인 진입점(/): 로그인 여부와 관계없이 항상 WelcomeScreen(S-10)을 표시한다.
// 지도·친구 재방문 홈 화면(S-01)은 /home에서 열린다.
import { WelcomeScreen, safeWelcomeNext } from '@/components/welcome/WelcomeScreen';
import { getSessionUser } from '@/server/auth-session';

export default async function IndexPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getSessionUser();
  const next = safeWelcomeNext((await searchParams).next);
  return (
    <WelcomeScreen
      next={next}
      isLoggedIn={Boolean(user)}
      userName={user?.name ?? null}
      userImage={user?.image ?? null}
    />
  );
}

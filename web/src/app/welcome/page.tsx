// S-10
// REQ-05 서비스 소개(앱 첫 실행, S-07 `[ 다시감 시작하기 ]`, 초대 링크 비회원 진입).
import { WelcomeScreen, safeWelcomeNext } from '@/components/welcome/WelcomeScreen';
import { getSessionUser } from '@/server/auth-session';
import { getHomeOverview } from '@/server/services/home-overview';

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [user, sp] = await Promise.all([getSessionUser(), searchParams]);
  const next = safeWelcomeNext(sp.next);
  const overview = user ? await getHomeOverview(user.userId).catch(() => null) : null;
  return (
    <WelcomeScreen
      next={next}
      isLoggedIn={Boolean(user)}
      userName={user?.name ?? null}
      userImage={user?.image ?? null}
      overview={overview}
    />
  );
}

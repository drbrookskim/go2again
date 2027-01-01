// 메인 진입점(/): 홈 화면(WelcomeScreen)을 표시한다.
// 로그인 상태라면 최근 MY 맛집·친구 공유 맛집을 서버에서 병렬 조회해 초기 깜빡임 없이 내려준다.
import { WelcomeScreen, safeWelcomeNext } from '@/components/welcome/WelcomeScreen';
import { getSessionUser } from '@/server/auth-session';
import { getHomeOverview } from '@/server/services/home-overview';

export default async function IndexPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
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

// S-01
// REQ-04 지역별 친구 재방문 목록(상권 칩·5곳·더 보기·초기 기록자), REQ-07 저장. 위치 권한 요청 없음(REQ-04 AC-6).
import { HomeScreen } from '@/components/home/HomeScreen';
import { getSessionUser } from '@/server/auth-session';

export default async function HomePage() {
  const user = await getSessionUser();
  return <HomeScreen userName={user?.name ?? null} userImage={user?.image ?? null} />;
}

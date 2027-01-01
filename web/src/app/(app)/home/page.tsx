// S-01
// REQ-04 지역별 친구 재방문 목록(상권 칩·5곳·더 보기·초기 기록자), REQ-07 저장. 위치 권한 요청 없음(REQ-04 AC-6).
import { HomeScreen } from '@/components/home/HomeScreen';
import { getSessionUser } from '@/server/auth-session';
import { listCollections } from '@/server/services/collections';
import { getOntologyNetwork } from '@/server/services/network';

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    return <HomeScreen userName={null} userImage={null} />;
  }
  const [initialGraph, initialCollections] = await Promise.all([
    getOntologyNetwork(user.userId),
    listCollections(user.userId),
  ]);
  return (
    <HomeScreen
      userName={user.name}
      userHandle={user.handle}
      userBio={user.bio}
      userImage={user.image}
      initialGraph={initialGraph}
      initialCollections={initialCollections}
    />
  );
}

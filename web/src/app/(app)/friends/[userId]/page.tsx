// S-06
// 6-b 친구의 내 맛집 지도(REQ-14). 공통 CTA 없음.
import { FriendMapScreen } from '@/components/share/FriendMapScreen';

export default async function FriendMapPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <FriendMapScreen userId={userId} />;
}

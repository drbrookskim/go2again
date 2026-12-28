// S-04
// REQ-04 AC-8 친구 재방문 기록, REQ-07 저장·외부 지도(네이버·카카오·구글), REQ-10 AC-5 신고·확인 필요 라벨.
import { PlaceDetailScreen } from '@/components/place/PlaceDetailScreen';

export default async function PlaceDetailPage({ params }: { params: Promise<{ placeId: string }> }) {
  const { placeId } = await params;
  return <PlaceDetailScreen placeId={placeId} />;
}

// S-05
// REQ-09 컬렉션 상세(넣기·빼기, 나만 봄).
import { CollectionDetailScreen } from '@/components/records/CollectionDetailScreen';

export default async function CollectionPage({ params }: { params: Promise<{ collectionId: string }> }) {
  const { collectionId } = await params;
  return <CollectionDetailScreen collectionId={collectionId} />;
}

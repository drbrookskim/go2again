// S-05
// REQ-02 AC-4·AC-5 장소별 누적 기록, REQ-07·REQ-08 방문 0회인 곳, REQ-09 컬렉션, REQ-12 메모 표시.
import { Suspense } from 'react';
import { RecordsScreen } from '@/components/records/RecordsScreen';
import { Skeleton } from '@/components/states/Skeleton';

export default function RecordsPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <RecordsScreen />
    </Suspense>
  );
}

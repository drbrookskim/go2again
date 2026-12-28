// S-09
// REQ-08 가본 곳 고르기(MVP는 시드 장소 체크, D-07), REQ-04 AC-7 초기 기록자, 콜드 스타트 빈 화면.
import { Suspense } from 'react';
import { PickScreen } from '@/components/records/PickScreen';
import { Skeleton } from '@/components/states/Skeleton';

export default function PickPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <PickScreen />
    </Suspense>
  );
}

'use client';
// S-07 오류: "지도를 불러오지 못했어요" + [ 다시 시도 ](WF S-07 상태)
import { ErrorState } from '@/components/states/ErrorState';
import { MAP_LOAD_FAILED } from '@/components/share/copy';

export default function PublicMapError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState message={MAP_LOAD_FAILED} onRetry={reset} />;
}

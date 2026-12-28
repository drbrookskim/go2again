// WF 0-4 로딩: 스켈레톤 줄 3개, 문구 없음. 5초가 넘으면 fetch-api가 오류로 바꾼다.
export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3 p-4" data-testid="skeleton">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-12 animate-pulse rounded-lg bg-surface-2" />
      ))}
    </div>
  );
}

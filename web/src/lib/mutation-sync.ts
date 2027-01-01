// 클라이언트 화면 간 데이터 변경 동기화:
// 장소 상세(/places/[id]) 등에서 메모·MY 등록·공유 범위·체크인·삭제를 수행한 뒤
// 뒤로 가기(router.back() 또는 스와이프)로 돌아왔을 때 최신 데이터를 즉시 다시 불러오도록 한다.
let mutationVersion = 0;

export function markDataMutated(): number {
  mutationVersion += 1;
  return mutationVersion;
}

export function getMutationVersion(): number {
  return mutationVersion;
}

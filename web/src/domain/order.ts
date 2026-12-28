// 목록 정렬 규칙(순수 함수). 기준은 재방문 사실(방문 횟수·최근 방문일)뿐이다.
// 지역 목록: 친구 방문 합계 ↓ → 친구 최근 방문일 최댓값 ↓ → placeId ↑(REQ-04 AC-3, D-05)
// 카드 친구 표시·장소 상세 친구 기록: visitCount ↓ → lastVisitedAt ↓ → 이름 → userId(REQ-04 AC-5)
// 친구 지도·초기 기록자: visitCount ↓ → lastVisitedAt ↓ → placeId(REQ-14 AC-4, REQ-04 AC-7)

export type FriendVisitRow = { userId: string; name: string; visitCount: number; lastVisitedAt: Date | null };

const t = (d: Date | null) => (d ? d.getTime() : -Infinity);

export function compareFriendVisits(a: FriendVisitRow, b: FriendVisitRow): number {
  return (
    b.visitCount - a.visitCount ||
    t(b.lastVisitedAt) - t(a.lastVisitedAt) ||
    a.name.localeCompare(b.name, 'ko') ||
    a.userId.localeCompare(b.userId)
  );
}

/** 장소별 친구 방문을 묶어 D-05 순서로 정렬한다. 합계는 정렬에만 쓰고 결과에 담지 않는다(C-5) */
export function orderFriendPlaces<P extends { placeId: string }>(
  groups: Array<{ place: P; friends: FriendVisitRow[] }>,
): Array<{ place: P; friends: FriendVisitRow[] }> {
  const keyed = groups.map((g) => ({
    g: { place: g.place, friends: [...g.friends].sort(compareFriendVisits) },
    sum: g.friends.reduce((s, f) => s + f.visitCount, 0),
    last: Math.max(...g.friends.map((f) => t(f.lastVisitedAt))),
  }));
  keyed.sort((a, b) => b.sum - a.sum || b.last - a.last || a.g.place.placeId.localeCompare(b.g.place.placeId));
  return keyed.map((k) => k.g);
}

export function compareVisitLines(
  a: { visitCount: number; lastVisitedAt: Date | null; placeId: string },
  b: { visitCount: number; lastVisitedAt: Date | null; placeId: string },
): number {
  return b.visitCount - a.visitCount || t(b.lastVisitedAt) - t(a.lastVisitedAt) || a.placeId.localeCompare(b.placeId);
}

/** 친구 지도·공개 지도 정렬(REQ-14 AC-4): visitCount ↓ → lastVisitedAt ↓ → placeId */
export function orderFriendMap<T extends { visitCount: number; lastVisitedAt: Date | null; placeId: string }>(rows: T[]): T[] {
  return [...rows].sort(compareVisitLines);
}

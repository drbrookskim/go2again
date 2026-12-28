// REQ-03 맞팔 규칙(순수 함수). 맞팔 1건 = Friendship 1행, userLowId < userHighId(TD-14)
export function friendPair(a: string, b: string): { userLowId: string; userHighId: string } {
  return a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };
}

/** 친구 목록 정렬: 이름 가나다순(같으면 id) */
export function compareByName(a: { name: string; userId: string }, b: { name: string; userId: string }): number {
  return a.name.localeCompare(b.name, 'ko') || a.userId.localeCompare(b.userId);
}

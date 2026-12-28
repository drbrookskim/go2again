// REQ-02 AC-4, REQ-05 AC-1 표시 형식. 점수가 아니라 방문 사실(횟수·최근 방문일)만 보여 준다.
import { formatMonthDayKst } from './time';

/** "{N}회 방문 · 최근 MM.DD" (KST). 방문일이 없으면 "{N}회 방문" */
export function formatVisitLine(visitCount: number, lastVisitedAt: string | Date | null): string {
  const head = `${visitCount}회 방문`;
  return lastVisitedAt ? `${head} · 최근 ${formatMonthDayKst(lastVisitedAt)}` : head;
}

/** 친구 행 "{이름} {N}회 · 최근 MM.DD" */
export function formatFriendVisitLine(
  name: string,
  visitCount: number,
  lastVisitedAt: string | Date | null,
): string {
  const head = `${name} ${visitCount}회`;
  return lastVisitedAt ? `${head} · 최근 ${formatMonthDayKst(lastVisitedAt)}` : head;
}

/** 초기 기록자 행 "이름 · 장소 N회 · 최근 MM.DD" (정오표 C-05) */
export function formatSeederLine(
  name: string,
  placeName: string,
  visitCount: number,
  lastVisitedAt: string | Date | null,
): string {
  const head = `${name} · ${placeName} ${visitCount}회`;
  return lastVisitedAt ? `${head} · 최근 ${formatMonthDayKst(lastVisitedAt)}` : head;
}

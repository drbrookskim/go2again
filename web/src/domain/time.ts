// 시간 도메인 규칙. 하루 경계 = KST 달력일(DAY_BOUNDARY_TIMEZONE, Q-09).
const KST_OFFSET_MS = 9 * 60 * 60 * 1000; // Asia/Seoul은 서머타임이 없다

/** KST 기준 날짜 키 'YYYY-MM-DD' */
export function kstDateKey(date: Date): string {
  const k = new Date(date.getTime() + KST_OFFSET_MS);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const d = String(k.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 그 시각이 속한 KST 하루의 [시작, 끝) (UTC Date) */
export function kstDayRange(date: Date): { start: Date; end: Date } {
  const k = new Date(date.getTime() + KST_OFFSET_MS);
  const startUtcMs = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - KST_OFFSET_MS;
  return { start: new Date(startUtcMs), end: new Date(startUtcMs + 24 * 60 * 60 * 1000) };
}

/** KST 기준 'MM.DD' */
export function formatMonthDayKst(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const k = new Date(d.getTime() + KST_OFFSET_MS);
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const day = String(k.getUTCDate()).padStart(2, '0');
  return `${m}.${day}`;
}

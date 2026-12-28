import { describe, expect, test } from 'vitest';
import { formatFriendVisitLine, formatSeederLine, formatVisitLine } from '@/domain/format';
import { kstDateKey, kstDayRange } from '@/domain/time';

describe('표시 형식', () => {
  test('REQ-02 AC-4: formatVisitLine은 "N회 방문 · 최근 MM.DD"(KST)', () => {
    // UTC 11-21 15:30 = KST 11-22 00:30 → 날짜는 KST 기준
    expect(formatVisitLine(3, '2026-11-21T15:30:00.000Z')).toBe('3회 방문 · 최근 11.22');
    expect(formatVisitLine(1, new Date('2026-01-05T03:00:00.000Z'))).toBe('1회 방문 · 최근 01.05');
    expect(formatVisitLine(0, null)).toBe('0회 방문');
  });

  test('REQ-04 AC-5: 친구 행은 "이름 N회 · 최근 MM.DD"', () => {
    expect(formatFriendVisitLine('민수', 4, '2026-11-05T03:00:00.000Z')).toBe('민수 4회 · 최근 11.05');
  });

  test('REQ-04 AC-7: 초기 기록자 행은 "이름 · 장소 N회 · 최근 MM.DD"(정오표 C-05)', () => {
    expect(formatSeederLine('서연', '성수 골목국수', 5, '2026-11-05T03:00:00.000Z')).toBe(
      '서연 · 성수 골목국수 5회 · 최근 11.05',
    );
  });

  test('M0: 하루 경계는 KST 달력일', () => {
    expect(kstDateKey(new Date('2026-11-21T14:59:59.000Z'))).toBe('2026-11-21');
    expect(kstDateKey(new Date('2026-11-21T15:00:00.000Z'))).toBe('2026-11-22');
    const r = kstDayRange(new Date('2026-11-22T03:00:00.000Z'));
    expect(r.start.toISOString()).toBe('2026-11-21T15:00:00.000Z');
    expect(r.end.toISOString()).toBe('2026-11-22T15:00:00.000Z');
  });
});

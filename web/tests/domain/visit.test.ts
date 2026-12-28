// src/domain/visit.ts 순수 규칙
import { describe, expect, test } from 'vitest';
import {
  applyCountedVisit,
  clampCapturedAt,
  isSavedWithin30d,
  judgeHold,
  normalizeMemo,
  validateCheckinInput,
} from '@/domain/visit';
import { HOLD_SAME_USER_WINDOW_MS } from '@/domain/constants';

const T0 = new Date('2026-11-22T03:00:00.000Z'); // KST 12:00
const at = (ms: number) => new Date(T0.getTime() + ms);
const H = 60 * 60 * 1000;

describe('judgeHold', () => {
  test('REQ-10 AC-4: (가) 4시간 정각은 보류, 4시간 1초는 counted', () => {
    expect(HOLD_SAME_USER_WINDOW_MS).toBe(4 * H);
    const base = { userId: 'u1', deviceAccountsInOrder: [] };
    expect(judgeHold({ ...base, occurredAt: at(4 * H), sameUserVisits: [{ occurredAt: T0 }] })).toEqual({
      status: 'held',
      reason: 'same_user_within_4h',
    });
    expect(judgeHold({ ...base, occurredAt: at(4 * H + 1000), sameUserVisits: [{ occurredAt: T0 }] })).toEqual({
      status: 'counted',
      reason: null,
    });
    // 오프라인 반영으로 먼저 도착한 방문보다 이른 시각이어도 같은 기준
    expect(judgeHold({ ...base, occurredAt: at(-3 * H), sameUserVisits: [{ occurredAt: T0 }] }).status).toBe('held');
  });

  test('REQ-10 AC-4: (나) 같은 기기 3번째 계정부터 보류, 앞선 2계정은 계속 counted', () => {
    const t = { occurredAt: T0, sameUserVisits: [] };
    expect(judgeHold({ ...t, userId: 'u1', deviceAccountsInOrder: [] }).status).toBe('counted');
    expect(judgeHold({ ...t, userId: 'u2', deviceAccountsInOrder: ['u1'] }).status).toBe('counted');
    expect(judgeHold({ ...t, userId: 'u3', deviceAccountsInOrder: ['u1', 'u2'] })).toEqual({
      status: 'held',
      reason: 'device_multi_account',
    });
    expect(judgeHold({ ...t, userId: 'u4', deviceAccountsInOrder: ['u1', 'u2', 'u3'] }).reason).toBe('device_multi_account');
    // 첫 계정이 다시 오면 순위 1 그대로
    expect(judgeHold({ ...t, userId: 'u1', deviceAccountsInOrder: ['u1', 'u2', 'u3', 'u1'] }).status).toBe('counted');
  });

  test('REQ-10 AC-4: (가)와 (나)가 겹치면 (가) 사유', () => {
    expect(judgeHold({ userId: 'u3', occurredAt: T0, sameUserVisits: [{ occurredAt: at(-H) }], deviceAccountsInOrder: ['u1', 'u2', 'u3'] }).reason).toBe(
      'same_user_within_4h',
    );
  });
});

describe('applyCountedVisit', () => {
  test('REQ-02 AC-2: 2가 되는 순간에만 promoted', () => {
    const one = applyCountedVisit(null, T0);
    expect(one).toEqual({ visitCount: 1, lastVisitedAt: T0, promoted: false });
    const two = applyCountedVisit(one, at(24 * H));
    expect(two.promoted).toBe(true);
    expect(applyCountedVisit(two, at(48 * H)).promoted).toBe(false);
  });

  test('REQ-02 AC-1: lastVisitedAt은 더 늦은 시각을 유지(오프라인 늦은 반영)', () => {
    const r = applyCountedVisit({ visitCount: 3, lastVisitedAt: at(48 * H) }, T0);
    expect(r.visitCount).toBe(4);
    expect(r.lastVisitedAt).toEqual(at(48 * H));
  });
});

describe('입력·메모·보정', () => {
  test('REQ-01 AC-4: placeId 없으면 PLACE_REQUIRED', () => {
    expect(validateCheckinInput({ clientCheckinId: 'abcdefgh-1', method: 'location' })).toMatchObject({ ok: false, code: 'PLACE_REQUIRED' });
    expect(validateCheckinInput({ clientCheckinId: 'abcdefgh-1', method: 'location', placeId: '  ' })).toMatchObject({ ok: false, code: 'PLACE_REQUIRED' });
  });

  test('REQ-06 AC-5: 체크인 본문의 좌표는 거절', () => {
    const r = validateCheckinInput({ clientCheckinId: 'abcdefgh-1', method: 'location', placeId: 'p', lat: 37.5, lng: 127 });
    expect(r).toMatchObject({ ok: false, code: 'VALIDATION_ERROR' });
  });

  test('REQ-12 AC-2: 41자 메모는 MEMO_TOO_LONG, 40자·이모지 포함 40코드포인트는 허용, 줄바꿈 제거', () => {
    expect(normalizeMemo('가'.repeat(41))).toEqual({ ok: false, code: 'MEMO_TOO_LONG' });
    expect(normalizeMemo('가'.repeat(40))).toEqual({ ok: true, memo: '가'.repeat(40) });
    expect(normalizeMemo('🍜'.repeat(40))).toEqual({ ok: true, memo: '🍜'.repeat(40) });
    expect(normalizeMemo('국물\n진함')).toEqual({ ok: true, memo: '국물 진함' });
    expect(normalizeMemo('   ')).toEqual({ ok: true, memo: null });
  });

  test('REQ-10 AC-3: 촬영 시각은 [now−7일, now]로 보정', () => {
    expect(clampCapturedAt('2026-11-25T00:00:00.000Z', T0)).toEqual(T0);
    expect(clampCapturedAt('2026-10-01T00:00:00.000Z', T0)).toEqual(at(-7 * 24 * H));
    expect(clampCapturedAt('2026-11-21T03:00:00.000Z', T0)).toEqual(at(-24 * H));
    expect(clampCapturedAt('nope', T0)).toEqual(T0);
  });

  test('REQ-07 AC-2: saved_within_30d 경계', () => {
    expect(isSavedWithin30d({ savedAt: at(-30 * 24 * H), removedAt: null }, T0)).toBe(true);
    expect(isSavedWithin30d({ savedAt: at(-30 * 24 * H - 1), removedAt: null }, T0)).toBe(false);
    expect(isSavedWithin30d({ savedAt: at(-H), removedAt: at(-1) }, T0)).toBe(false);
    expect(isSavedWithin30d({ savedAt: at(H), removedAt: null }, T0)).toBe(false);
    expect(isSavedWithin30d(null, T0)).toBe(false);
  });
});

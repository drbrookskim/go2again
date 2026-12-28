// O-M2-1 연락처 매칭 열거 방지: 시간당 10회, 하루(KST) 누적 해시 1,000개, 요청당 500개 → 429 RATE_LIMITED
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import {
  CONTACT_MATCH_DAILY_HASH_LIMIT,
  CONTACT_MATCH_HOURLY_REQUEST_LIMIT,
  CONTACT_MATCH_MAX,
} from '@/domain/constants';
import { hashPhone } from '@/server/phone-hash';
import type { ContactMatchResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);
const { POST: contactsPOST } = await import('@/app/api/contacts/match/route');

const H = 60 * 60 * 1000;
const T0 = new Date('2026-11-22T03:00:00.000Z'); // KST 12:00
const minsu = hashPhone('+821011110001');
const fake = (i: number) => hashPhone(`+8210999${String(i).padStart(5, '0')}`);

async function match(userId: string, phoneHashes: string[]) {
  setSessionUser(userId);
  return callRoute<ContactMatchResult>(contactsPOST, '/api/contacts/match', { body: { phoneHashes } });
}

describe('연락처 매칭 제한(O-M2-1)', () => {
  beforeEach(async () => {
    await seedDb(T0);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  test('O-M2-1: 제한값은 상수(요청당 500, 시간당 10회, 하루 1,000개)', () => {
    expect([CONTACT_MATCH_MAX, CONTACT_MATCH_HOURLY_REQUEST_LIMIT, CONTACT_MATCH_DAILY_HASH_LIMIT]).toEqual([500, 10, 1000]);
  });

  test('REQ-03 AC-3 O-M2-1: 60분 11번째 요청·하루 해시 1,000개 초과는 429 RATE_LIMITED, 매칭 없음', async () => {
    for (let i = 0; i < 10; i++) expect((await match('usr_me', [minsu])).status).toBe(200);
    const eleventh = await match('usr_me', [minsu]);
    expect([eleventh.status, eleventh.json.error?.code, eleventh.json.data]).toEqual([429, 'RATE_LIMITED', null]);
    const batch = (start: number) => Array.from({ length: 500 }, (_, i) => fake(start + i));
    expect((await match('usr_doyun', batch(0))).status).toBe(200);
    expect((await match('usr_doyun', batch(500))).status).toBe(200);
    const over = await match('usr_doyun', [minsu]);
    expect([over.status, over.json.error?.code, over.json.data]).toEqual([429, 'RATE_LIMITED', null]);
  });

  test('O-M2-1: 사용자별 최근 60분 요청 10회 초과는 429 RATE_LIMITED, 60분 지나면 다시 허용', async () => {
    for (let i = 0; i < 10; i++) {
      const r = await match('usr_me', [minsu]);
      expect(r.status, `req ${i + 1}`).toBe(200);
    }
    const over = await match('usr_me', [minsu]);
    expect([over.status, over.json.error?.code, over.json.data]).toEqual([429, 'RATE_LIMITED', null]);
    // 다른 사용자는 영향 없음
    expect((await match('usr_doyun', [minsu])).status).toBe(200);
    // 첫 요청 뒤 60분 1초 → 다시 허용
    vi.setSystemTime(new Date(T0.getTime() + H + 1000));
    expect((await match('usr_me', [minsu])).status).toBe(200);
  });

  test('O-M2-1: 하루(KST) 누적 해시 1,000개 초과는 429, 다음 날 초기화', async () => {
    const batch = (start: number) => Array.from({ length: 500 }, (_, i) => fake(start + i));
    expect((await match('usr_me', batch(0))).status).toBe(200);
    expect((await match('usr_me', batch(500))).status).toBe(200); // 누적 1,000
    const over = await match('usr_me', [minsu]); // 1,001번째
    expect([over.status, over.json.error?.code]).toEqual([429, 'RATE_LIMITED']);
    // 한도 초과 요청은 기록되지 않는다(누적을 더 늘리지 않음)
    expect((await prisma.contactMatchLog.aggregate({ where: { userId: 'usr_me' }, _sum: { hashCount: true } }))._sum.hashCount).toBe(1000);
    // KST 다음 날 00:00(= UTC 15:00)부터 다시 허용
    vi.setSystemTime(new Date('2026-11-22T15:00:00.000Z'));
    const next = await match('usr_me', [minsu]);
    expect(next.status).toBe(200);
    expect(next.json.data?.candidates.map((c) => c.userId)).toEqual(['usr_minsu']);
  });

  test('O-M2-1: 요청당 500개 초과는 기존대로 400 TOO_MANY_CONTACTS(누적에 넣지 않음)', async () => {
    const r = await match('usr_me', Array.from({ length: 501 }, (_, i) => fake(i)));
    expect([r.status, r.json.error?.code]).toEqual([400, 'TOO_MANY_CONTACTS']);
    expect(await prisma.contactMatchLog.count()).toBe(0);
  });

  test('O-M2-1: 기록에는 해시 개수만 남고 해시 값은 어디에도 없다', async () => {
    await match('usr_me', [minsu, fake(1)]);
    const logs = await prisma.contactMatchLog.findMany();
    expect(logs.map((l) => [l.userId, l.hashCount])).toEqual([['usr_me', 2]]);
    const dump = JSON.stringify([logs, await prisma.event.findMany()]);
    expect(dump).not.toContain(fake(1));
  });
});

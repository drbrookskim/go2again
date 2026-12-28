// M6 보류 체크인 수동 해제(Q-02) — scripts/release-held-visit.ts가 쓰는 서비스
import { execFileSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { prisma } from '../helpers/db';
import { baseFixture, eventsByName, newCheckinId, placeById } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import { releaseHeldVisit } from '@/server/services/held-release';
import type { CheckinResult, NearbyResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);
const { POST: nearbyPOST } = await import('@/app/api/places/nearby/route');
const { POST: checkinPOST } = await import('@/app/api/checkins/route');

const H = 60 * 60 * 1000;
const T0 = new Date('2026-11-22T03:00:00.000Z');

async function locationCheckin(userId: string, placeId: string) {
  setSessionUser(userId);
  const p = placeById(placeId);
  const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
  return callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
    body: { clientCheckinId: newCheckinId(), placeId, method: 'location', locationProof: near.json.data!.locationProof, tapCount: 3 },
    cookies: { dg_device: `dev_${userId}` },
  });
}

describe('보류 해제', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    await baseFixture();
  });
  afterEach(() => vi.useRealTimers());

  test('REQ-10: release-held-visit 실행 시 visitCount 반영', async () => {
    await locationCheckin('usr_me', 'pl_sn_01');
    vi.setSystemTime(new Date(T0.getTime() + H));
    const held = await locationCheckin('usr_me', 'pl_sn_01');
    expect(held.json.data).toMatchObject({ status: 'held', visitCount: 1 });
    const visitId = held.json.data!.visitId;

    // dry-run은 아무것도 바꾸지 않는다
    const dry = await releaseHeldVisit(visitId, { dryRun: true });
    expect(dry).toMatchObject({ visitCount: 2, promoted: true });
    expect((await prisma.visit.findUniqueOrThrow({ where: { id: visitId } })).status).toBe('held');

    const r = await releaseHeldVisit(visitId);
    expect(r).toEqual({
      visitId,
      userId: 'usr_me',
      placeId: 'pl_sn_01',
      visitCount: 2,
      lastVisitedAt: new Date(T0.getTime() + H).toISOString(),
      promoted: true,
    });
    const v = await prisma.visit.findUniqueOrThrow({ where: { id: visitId } });
    expect([v.status, v.heldReason]).toEqual(['counted', null]);
    const stat = await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_sn_01' } });
    expect([stat.visitCount, stat.lastVisitedAt]).toEqual([2, new Date(T0.getTime() + H)]);
    const evts = await eventsByName('checkin_completed');
    expect(evts.map((e) => [e.props.visit_count, e.props.is_promoted])).toEqual([
      [1, false],
      [2, true],
    ]);

    // 이미 해제한 건·없는 건은 오류, 상태 불변
    await expect(releaseHeldVisit(visitId)).rejects.toThrow(/not held/);
    await expect(releaseHeldVisit('vs_nope')).rejects.toThrow(/not found/);
    expect((await eventsByName('checkin_completed')).length).toBe(2);
  });

  test('REQ-10: 3회째 보류를 해제하면 visitCount 3, promoted false. 담기만 한 행의 pickedAt은 유지', async () => {
    await prisma.placeStat.create({ data: { userId: 'usr_me', placeId: 'pl_yn_01', visitCount: 0, pickedAt: T0 } });
    await locationCheckin('usr_me', 'pl_yn_01');
    vi.setSystemTime(new Date(T0.getTime() + 5 * H));
    await locationCheckin('usr_me', 'pl_yn_01');
    vi.setSystemTime(new Date(T0.getTime() + 6 * H));
    const held = await locationCheckin('usr_me', 'pl_yn_01');
    expect(held.json.data?.status).toBe('held');
    const r = await releaseHeldVisit(held.json.data!.visitId);
    expect([r.visitCount, r.promoted]).toEqual([3, false]);
    const stat = await prisma.placeStat.findFirstOrThrow({ where: { userId: 'usr_me', placeId: 'pl_yn_01' } });
    expect(stat.pickedAt).toEqual(T0);
  });

  test('M6: 운영 스크립트 --list가 보류 목록을 출력한다', async () => {
    await locationCheckin('usr_me', 'pl_sn_01');
    vi.setSystemTime(new Date(T0.getTime() + H));
    const held = await locationCheckin('usr_me', 'pl_sn_01');
    vi.useRealTimers();
    const out = execFileSync('npx', ['tsx', 'scripts/release-held-visit.ts', '--list'], { env: process.env, encoding: 'utf8' });
    expect(out).toContain(held.json.data!.visitId);
    expect(out).toContain('[release-held] held=1');
  }, 60_000);
});

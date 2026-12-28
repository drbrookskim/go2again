// M0 시드 검증(tech_design 2.4)
import { beforeAll, describe, expect, test } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { LOCATION_RADIUS_M } from '@/domain/constants';
import { haversineMeters } from '@/domain/geo';

const SEEDED_AREAS = ['seongsu', 'yeonnam', 'euljiro', 'suwon', 'suwon_ingye'] as const;

describe('M0 시드', () => {
  beforeAll(async () => {
    await seedDb();
  });

  test('M0: 시드에 기본 상권 장소 각 10곳과 상권 밖 장소가 있다', async () => {
    for (const area of SEEDED_AREAS) {
      expect(await prisma.place.count({ where: { area, pickable: true } })).toBe(10);
    }
    expect(await prisma.place.count({ where: { area: 'outside' } })).toBeGreaterThanOrEqual(3);
  });

  test('M0: 시드 상권마다 서로 150m 안에 붙은 장소가 3곳 이상 있다(근처 후보·EX-11)', async () => {
    for (const area of SEEDED_AREAS) {
      const places = await prisma.place.findMany({ where: { area }, orderBy: { id: 'asc' } });
      const best = Math.max(
        ...places.map(
          (p) => places.filter((q) => haversineMeters(p, q) <= LOCATION_RADIUS_M).length, // 자기 자신 포함
        ),
      );
      expect(best).toBeGreaterThanOrEqual(3);
    }
  });

  test('M0: 시드 PlaceStat은 counted Visit 수·최근 방문일과 일치한다(REQ-02 집계 경로)', async () => {
    const stats = await prisma.placeStat.findMany();
    expect(stats.length).toBeGreaterThan(0);
    for (const s of stats) {
      const visits = await prisma.visit.findMany({
        where: { userId: s.userId, placeId: s.placeId, status: 'counted' },
        orderBy: { occurredAt: 'desc' },
      });
      expect(s.visitCount).toBe(visits.length);
      expect(s.lastVisitedAt?.toISOString()).toBe(visits[0]?.occurredAt.toISOString());
    }
  });

  test('M0: 시드 관계 — 맞팔(민수·지은·유나), 하나의 pending 요청, 동의한 초기 기록자만 seederConsentAt', async () => {
    const friendships = await prisma.friendship.findMany();
    const friendsOfMe = friendships
      .filter((f) => f.userLowId === 'usr_me' || f.userHighId === 'usr_me')
      .map((f) => (f.userLowId === 'usr_me' ? f.userHighId : f.userLowId))
      .sort();
    expect(friendsOfMe).toEqual(['usr_jieun', 'usr_minsu', 'usr_yuna']);
    for (const f of friendships) expect(f.userLowId < f.userHighId).toBe(true);

    const pending = await prisma.friendRequest.findMany({ where: { toUserId: 'usr_me', status: 'pending' } });
    expect(pending.map((r) => r.fromUserId)).toEqual(['usr_hana']);

    const seeders = await prisma.user.findMany({ where: { isSeeder: true }, orderBy: { id: 'asc' } });
    expect(seeders.map((u) => [u.id, u.seederConsentAt !== null])).toEqual([
      ['usr_dohyun', true],
      ['usr_junho', false],
      ['usr_seoyeon', true],
    ]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'usr_yuna' } })).visibility).toBe('private');
  });

  test('REQ-06 AC-5: 스키마의 Visit에 좌표 열이 없다', async () => {
    const v = await prisma.visit.findFirstOrThrow();
    const keys = Object.keys(v);
    expect(keys.some((k) => /lat|lng|lon|coord/i.test(k))).toBe(false);
  });
});

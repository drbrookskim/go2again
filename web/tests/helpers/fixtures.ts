// M1+ 테스트 픽스처: 시드 장소 전체 + 테스트용 사용자(친구 관계·방문 없음)
import { randomUUID } from 'node:crypto';
import places from '../../prisma/seed-data/places.json';
import { prisma, resetDb } from './db';

export const TEST_USERS = ['usr_me', 'usr_a', 'usr_b', 'usr_c', 'usr_d'] as const;

export async function baseFixture() {
  await resetDb();
  await prisma.place.createMany({ data: places });
  for (const id of TEST_USERS) {
    await prisma.user.create({ data: { id, name: id.replace('usr_', ''), handle: `h_${id.slice(4)}x`, onboardedAt: new Date() } });
  }
}

export function placeById(id: string) {
  const p = places.find((x) => x.id === id);
  if (!p) throw new Error(`no place ${id}`);
  return p;
}

export function newCheckinId() {
  return randomUUID();
}

export async function eventsByName(name: string) {
  const rows = await prisma.event.findMany({ where: { name }, orderBy: { createdAt: 'asc' } });
  return rows.map((r) => ({ ...r, props: JSON.parse(r.props) as Record<string, unknown> }));
}

/** 모든 테이블을 JSON 문자열로 덤프(좌표 잔존 검사용) */
export async function dumpAllTables(): Promise<string> {
  const parts = await Promise.all([
    prisma.user.findMany(),
    prisma.visit.findMany(),
    prisma.placeStat.findMany(),
    prisma.receipt.findMany(),
    prisma.save.findMany(),
    prisma.event.findMany(),
    prisma.friendship.findMany(),
    prisma.friendRequest.findMany(),
    prisma.invite.findMany(),
    prisma.shareLink.findMany(),
    prisma.collection.findMany(),
    prisma.collectionItem.findMany(),
    prisma.report.findMany(),
    prisma.account.findMany(),
    prisma.contactMatchLog.findMany(),
  ]);
  return JSON.stringify(parts);
}

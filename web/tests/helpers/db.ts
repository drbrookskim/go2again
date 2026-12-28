// 테스트 DB 도우미. 테스트마다 resetDb() 또는 seedDb()로 초기화한다.
import { prisma } from '@/server/db';
import { runSeed } from '../../prisma/seed';

export { prisma };

export async function resetDb() {
  await prisma.event.deleteMany();
  await prisma.collectionItem.deleteMany();
  await prisma.collection.deleteMany();
  await prisma.report.deleteMany();
  await prisma.save.deleteMany();
  await prisma.visit.deleteMany();
  await prisma.receipt.deleteMany();
  await prisma.placeStat.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.friendRequest.deleteMany();
  await prisma.invite.deleteMany();
  await prisma.shareLink.deleteMany();
  await prisma.contactMatchLog.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany();
  await prisma.place.deleteMany();
}

/** 시드 전체를 넣는다. now를 고정하면 방문 시각이 결정적이다 */
export async function seedDb(now = new Date('2026-11-22T03:00:00.000Z')) {
  await runSeed(prisma, { now });
}

// 다시감 시드(tech_design 2.4). 외부 API 키 없이 전체 흐름이 돌도록 장소·사용자·친구·방문을 넣는다.
// 장소 이름은 모두 가상이다. 실행: npm run seed (또는 npm run db:reset)
// 방문은 PlaceStat을 직접 쓰지 않고 체크인 서비스의 recordVisitTx(occurredAt 지정)로 넣는다.
// 시드 방문이 남긴 checkin_completed 이벤트는 지표를 흐리지 않게 마지막에 지운다.
import { PrismaClient } from '@prisma/client';
import places from './seed-data/places.json';
import usersData from './seed-data/users.json';
import visitsData from './seed-data/visits.json';
import { hashPhone } from '../src/server/phone-hash';
import { recordVisitTx } from '../src/server/services/checkin';

const DAY_MS = 24 * 60 * 60 * 1000;

type SeedOptions = { now?: Date; log?: boolean };

async function clearAll(db: PrismaClient) {
  // 자식 → 부모 순서
  await db.event.deleteMany();
  await db.collectionItem.deleteMany();
  await db.collection.deleteMany();
  await db.report.deleteMany();
  await db.save.deleteMany();
  await db.visit.deleteMany();
  await db.receipt.deleteMany();
  await db.placeStat.deleteMany();
  await db.friendship.deleteMany();
  await db.friendRequest.deleteMany();
  await db.invite.deleteMany();
  await db.shareLink.deleteMany();
  await db.contactMatchLog.deleteMany();
  await db.account.deleteMany();
  await db.user.deleteMany();
  await db.place.deleteMany();
}

async function seedVisit(db: PrismaClient, userId: string, placeId: string, occurredAt: Date, seq: number) {
  // 체크인과 같은 집계 경로(recordVisitTx: 판정 → Visit → PlaceStat → 이벤트)를 쓴다
  const place = await db.place.findUniqueOrThrow({ where: { id: placeId }, select: { id: true, name: true, area: true } });
  const result = await db.$transaction((tx) =>
    recordVisitTx(tx, {
      userId,
      place,
      method: 'location',
      occurredAt,
      deviceId: `seed_device_${userId}`,
      clientCheckinId: `seed_${userId}_${placeId}_${seq}`,
      wasOffline: false,
      tapCount: null,
      receiptId: null,
      evidenceAt: occurredAt,
    }),
  );
  if (result.status !== 'counted') throw new Error(`seed visit held: ${userId} ${placeId} #${seq}`);
}

export async function runSeed(db: PrismaClient, opts: SeedOptions = {}) {
  const now = opts.now ?? new Date();
  await clearAll(db);

  await db.place.createMany({ data: places });

  const longAgo = new Date(now.getTime() - 120 * DAY_MS);
  for (const u of usersData.users) {
    const extra = u as { phone?: string; isSeeder?: boolean; seederConsent?: boolean };
    await db.user.create({
      data: {
        id: u.id,
        name: u.name,
        handle: u.handle,
        visibility: u.visibility,
        phoneHash: extra.phone ? hashPhone(extra.phone) : null,
        isSeeder: extra.isSeeder ?? false,
        seederConsentAt: extra.isSeeder && extra.seederConsent ? longAgo : null,
        signupRef: 'organic',
        onboardedAt: longAgo,
        createdAt: longAgo,
      },
    });
  }

  for (const f of usersData.friendships) {
    const [low, high] = [f.a, f.b].sort();
    await db.friendship.create({ data: { userLowId: low, userHighId: high, channel: f.channel, createdAt: longAgo } });
  }
  for (const r of usersData.friendRequests) {
    await db.friendRequest.create({
      data: { id: r.id, fromUserId: r.from, toUserId: r.to, channel: r.channel, status: 'pending' },
    });
  }
  for (const iv of usersData.invites) {
    await db.invite.create({ data: { code: iv.code, inviterId: iv.inviterId } });
  }

  let visitCount = 0;
  for (const v of visitsData.visits) {
    const ordered = [...v.daysAgo].sort((a, b) => b - a); // 오래된 방문부터
    for (let i = 0; i < ordered.length; i++) {
      const occurredAt = new Date(now.getTime() - ordered[i] * DAY_MS);
      await seedVisit(db, v.userId, v.placeId, occurredAt, i + 1);
      visitCount++;
    }
  }

  await db.event.deleteMany();

  if (opts.log) {
    console.log(
      `[seed] places=${places.length} users=${usersData.users.length} friendships=${usersData.friendships.length} visits=${visitCount}`,
    );
  }
}

const isMain = process.argv[1] ? /seed\.ts$/.test(process.argv[1]) : false;
if (isMain) {
  const db = new PrismaClient();
  runSeed(db, { log: true })
    .then(() => db.$disconnect())
    .catch(async (e) => {
      console.error(e);
      await db.$disconnect();
      process.exit(1);
    });
}

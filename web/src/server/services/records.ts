// REQ-02 AC-4·AC-5 내 기록(장소당 1행, 인증 visitCount로 묶음) · REQ-07 저장 · REQ-08 담기 · REQ-12 메모 표시 · D-15-a 미인증
// 본인 전용 응답이다. unverifiedCount는 여기에만 있고 다른 사람에게 가는 응답에는 없다(C-5).
// 보류(held)만 있는 장소도 0회 묶음에 origin=held로 남긴다(Q-15). heldCount도 본인 응답에만 있다.
import { ApiFailure } from '@/lib/api-error';
import { PROMOTION_MIN_VISITS } from '@/domain/constants';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma } from '@/server/db';
import type { MyRecordsResult, RecordDeleteResult, RecordItem, ZeroOrigin, ZeroRecordItem } from '@/types/api';

const t = (d: Date | null | undefined) => (d ? d.getTime() : -Infinity);

export async function getMyRecords(userId: string, db = prisma): Promise<MyRecordsResult> {
  const [stats, visits, saves] = await Promise.all([
    db.placeStat.findMany({ where: { userId } }),
    db.visit.findMany({
      where: { userId },
      select: { placeId: true, status: true, memo: true, occurredAt: true, createdAt: true },
    }),
    db.save.findMany({ where: { userId, removedAt: null }, select: { placeId: true, savedAt: true } }),
  ]);

  type Acc = {
    visitCount: number;
    lastVisitedAt: Date | null;
    pickedAt: Date | null;
    savedAt: Date | null;
    unverifiedCount: number;
    lastUnverifiedAt: Date | null;
    heldCount: number;
    lastHeldAt: Date | null;
    memo: string | null;
    memoAt: number;
  };
  const acc = new Map<string, Acc>();
  const get = (placeId: string): Acc => {
    let a = acc.get(placeId);
    if (!a) {
      a = { visitCount: 0, lastVisitedAt: null, pickedAt: null, savedAt: null, unverifiedCount: 0, lastUnverifiedAt: null, heldCount: 0, lastHeldAt: null, memo: null, memoAt: -Infinity };
      acc.set(placeId, a);
    }
    return a;
  };

  for (const s of stats) Object.assign(get(s.placeId), { visitCount: s.visitCount, lastVisitedAt: s.lastVisitedAt, pickedAt: s.pickedAt });
  for (const s of saves) get(s.placeId).savedAt = s.savedAt;
  for (const v of visits) {
    const a = get(v.placeId);
    if (v.status === 'unverified') {
      a.unverifiedCount++;
      if (t(v.occurredAt) > t(a.lastUnverifiedAt)) a.lastUnverifiedAt = v.occurredAt;
    } else if (v.status === 'held') {
      a.heldCount++;
      if (t(v.occurredAt) > t(a.lastHeldAt)) a.lastHeldAt = v.occurredAt;
    }
    // 가장 최근 메모(상태 무관)
    const at = v.occurredAt.getTime();
    if (v.memo && at >= a.memoAt) {
      a.memo = v.memo;
      a.memoAt = at;
    }
  }

  const places = await db.place.findMany({ where: { id: { in: [...acc.keys()] } } });
  const byId = new Map(places.map((p) => [p.id, p]));

  const myPlaces: Array<RecordItem & { _k: number }> = [];
  const oncePlaces: Array<RecordItem & { _k: number }> = [];
  const zeroPlaces: Array<ZeroRecordItem & { _k: number }> = [];

  for (const [placeId, a] of acc) {
    const p = byId.get(placeId);
    if (!p) continue;
    const base: RecordItem = {
      place: toPlaceSummary(p),
      visitCount: a.visitCount,
      lastVisitedAt: a.lastVisitedAt ? a.lastVisitedAt.toISOString() : null,
      memo: a.memo,
      unverifiedCount: a.unverifiedCount,
      heldCount: a.heldCount,
    };
    if (a.visitCount >= PROMOTION_MIN_VISITS) myPlaces.push({ ...base, _k: t(a.lastVisitedAt) });
    else if (a.visitCount === 1) oncePlaces.push({ ...base, _k: t(a.lastVisitedAt) });
    else {
      // 0회 묶음: 보류 > 미인증 > 담기 > 저장 순으로 origin을 정한다(Q-15, api_contract v3.3)
      const origin: ZeroOrigin | null =
        a.heldCount > 0 ? 'held' : a.unverifiedCount > 0 ? 'unverified' : a.pickedAt ? 'picked' : a.savedAt ? 'saved' : null;
      if (!origin) continue;
      zeroPlaces.push({
        ...base,
        origin,
        _k: Math.max(t(a.pickedAt), t(a.savedAt), t(a.lastUnverifiedAt), t(a.lastHeldAt)),
      });
    }
  }

  const order = <T extends { _k: number; place: { placeId: string } }>(rows: T[]) =>
    rows
      .sort((x, y) => y._k - x._k || x.place.placeId.localeCompare(y.place.placeId))
      .map((row) => {
        const { _k, ...rest } = row;
        void _k;
        return rest;
      });

  return {
    myPlaces: order(myPlaces),
    oncePlaces: order(oncePlaces),
    zeroPlaces: order(zeroPlaces) as ZeroRecordItem[],
  };
}

/** 내 기록에 있는 장소인가(방문·담기·저장·미인증 체크인). 컬렉션에 넣을 수 있는 장소 */
export async function isInMyRecords(userId: string, placeId: string, db = prisma): Promise<boolean> {
  const [stat, save, visit] = await Promise.all([
    db.placeStat.findUnique({ where: { userId_placeId: { userId, placeId } }, select: { id: true } }),
    db.save.findFirst({ where: { userId, placeId, removedAt: null }, select: { id: true } }),
    db.visit.findFirst({ where: { userId, placeId, status: 'unverified' }, select: { id: true } }),
  ]);
  return !!(stat || save || visit);
}

/** 내 방문(전체)·통계·담기·저장·내 컬렉션 항목에서 해당 장소를 삭제한다 */
export async function deleteMyRecord(userId: string, placeId: string, db = prisma): Promise<RecordDeleteResult> {
  if (!placeId) throw new ApiFailure(400, 'VALIDATION_ERROR', 'placeId is required');
  const now = new Date();
  return db.$transaction(async (tx) => {
    const [visits, stats, saves] = await Promise.all([
      tx.visit.deleteMany({ where: { userId, placeId } }),
      tx.placeStat.deleteMany({ where: { userId, placeId } }),
      tx.save.updateMany({ where: { userId, placeId, removedAt: null }, data: { removedAt: now } }),
      tx.collectionItem.deleteMany({ where: { placeId, collection: { userId } } }),
    ]);
    return { placeId, deleted: visits.count > 0 || stats.count > 0 || saves.count > 0 };
  });
}

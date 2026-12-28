// 보류 체크인 수동 해제(Q-02, REQ-10 AC-4, EX-04 "확인되면 횟수에 반영돼요"). 운영자 스크립트 전용(API 없음).
// 해제하면 Visit을 counted로 바꾸고, 그 사용자·장소의 PlaceStat을 counted Visit 전체로 다시 계산한다.
// 이번 해제로 visitCount가 2가 되면 promoted. 해제는 '저장된 체크인'이 되는 순간이므로 checkin_completed를 1회 기록한다
// (TD-13: 보류 중에는 checkin_held만 기록했고, K-01은 checkin_completed로 센다).
import { ApiFailure } from '@/lib/api-error';
import { track } from '@/lib/track';
import { PROMOTION_MIN_VISITS } from '@/domain/constants';
import { isSavedWithin30d } from '@/domain/visit';
import { prisma } from '@/server/db';
import type { Area, CheckinMethod } from '@/types/api';

export type ReleaseResult = {
  visitId: string;
  userId: string;
  placeId: string;
  visitCount: number;
  lastVisitedAt: string | null;
  promoted: boolean;
};

export async function releaseHeldVisit(visitId: string, opts: { dryRun?: boolean } = {}, db = prisma): Promise<ReleaseResult> {
  return db.$transaction(async (tx) => {
    const visit = await tx.visit.findUnique({ where: { id: visitId }, include: { place: { select: { area: true } } } });
    if (!visit) throw new ApiFailure(404, 'NOT_FOUND', `visit ${visitId} not found`);
    if (visit.status !== 'held') throw new ApiFailure(400, 'VALIDATION_ERROR', `visit ${visitId} is ${visit.status}, not held`);

    const before = await tx.placeStat.findUnique({ where: { userId_placeId: { userId: visit.userId, placeId: visit.placeId } } });
    const counted = await tx.visit.findMany({
      where: { userId: visit.userId, placeId: visit.placeId, status: 'counted' },
      select: { occurredAt: true },
    });
    const times = [...counted.map((v) => v.occurredAt), visit.occurredAt];
    const visitCount = times.length;
    const lastVisitedAt = times.reduce((m, d) => (d > m ? d : m));
    const promoted = (before?.visitCount ?? 0) < PROMOTION_MIN_VISITS && visitCount >= PROMOTION_MIN_VISITS;
    const result: ReleaseResult = {
      visitId,
      userId: visit.userId,
      placeId: visit.placeId,
      visitCount,
      lastVisitedAt: lastVisitedAt.toISOString(),
      promoted,
    };
    if (opts.dryRun) return result;

    await tx.visit.update({ where: { id: visitId }, data: { status: 'counted', heldReason: null } });
    await tx.placeStat.upsert({
      where: { userId_placeId: { userId: visit.userId, placeId: visit.placeId } },
      create: { userId: visit.userId, placeId: visit.placeId, visitCount, lastVisitedAt },
      update: { visitCount, lastVisitedAt },
    });
    const save = await tx.save.findUnique({
      where: { userId_placeId: { userId: visit.userId, placeId: visit.placeId } },
      select: { savedAt: true, removedAt: true },
    });
    await track(
      'checkin_completed',
      {
        user_id: visit.userId,
        place_id: visit.placeId,
        area: visit.place.area as Area,
        method: visit.method as CheckinMethod,
        visit_count: visitCount,
        is_promoted: promoted,
        tap_count: visit.tapCount,
        saved_within_30d: isSavedWithin30d(save, visit.occurredAt),
        was_offline: visit.wasOffline,
      },
      { userId: visit.userId },
      tx,
    );
    return result;
  });
}

/** 보류 목록(운영자 확인용) */
export async function listHeldVisits(db = prisma) {
  return db.visit.findMany({
    where: { status: 'held' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, userId: true, placeId: true, heldReason: true, occurredAt: true, method: true },
  });
}

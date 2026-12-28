// REQ-01 체크인 · REQ-02 재방문 집계·승격 · REQ-10 AC-2~4 예외 가드 · REQ-07 AC-2 saved_within_30d · REQ-12 메모
// 처리 순서는 tech_design 3.3. Visit 쓰기와 PlaceStat 갱신, 이벤트 기록을 한 트랜잭션에서 한다(TD-02).
// 클라이언트가 보낸 횟수는 받지 않는다. 좌표는 받지 않는다(locationProof만, TD-04).
// D-15: 방문 시각은 서버 수신 시각(클라이언트 시각은 참고값). method=search는 미인증(unverified)으로
// 기록하고 보류 판정·PlaceStat 집계·승격에서 뺀다. 그래서 인식 실패 영수증 + 검색으로는 승격할 수 없다.
import { Prisma, type Place } from '@prisma/client';
import { ApiFailure } from '@/lib/api-error';
import { track } from '@/lib/track';
import { HOLD_SAME_USER_WINDOW_MS, PROMOTION_MIN_VISITS } from '@/domain/constants';
import { kstDayRange } from '@/domain/time';
import {
  isSavedWithin30d,
  judgeHold,
  normalizeMemo,
  isVerifiedMethod,
  validateCheckinInput,
} from '@/domain/visit';
import { verifyLocationProof } from '@/server/location-proof';
import { prisma, type Tx } from '@/server/db';
import type { Area, CheckinMethod, CheckinResult, HeldReason, MemoResult, VisitStatus } from '@/types/api';

export type CheckinContext = {
  userId: string;
  /** dg_device 쿠키(TD-08). 없으면 사용자별 가상 기기로 본다 */
  deviceId: string | null;
  anonId?: string | null;
  sessionId?: string | null;
  now?: Date;
};

export type VisitWriteInput = {
  userId: string;
  place: Pick<Place, 'id' | 'name' | 'area'>;
  method: CheckinMethod;
  occurredAt: Date;
  deviceId: string;
  clientCheckinId: string;
  wasOffline: boolean;
  tapCount: number | null;
  receiptId: string | null;
  /** 참고값(D-15-b) */
  clientCapturedAt?: Date | null;
  /** 증거 시각(Q-14 a): location = proof 서명 시각, receipt = 영수증 업로드 시각. search는 없음 */
  evidenceAt?: Date | null;
};

type TrackCtx = { anonId?: string | null; sessionId?: string | null };

/**
 * 판정 → Visit 쓰기 → (counted) PlaceStat 갱신 → 이벤트. 트랜잭션 안에서 부른다.
 * 시드(prisma/seed.ts)도 이 함수로 방문을 넣어 집계 경로를 함께 검증한다.
 */
export async function recordVisitTx(tx: Tx, input: VisitWriteInput, trackCtx: TrackCtx = {}): Promise<CheckinResult> {
  const { userId, place, occurredAt } = input;

  if (!isVerifiedMethod(input.method)) return recordUnverifiedTx(tx, input, trackCtx);

  // 판정 대상은 인증 방문(counted·held)뿐이다. 미인증 방문은 '직전 방문'·기기 계정 수에 넣지 않는다
  const ev = input.evidenceAt ?? null;
  const windowOf = (d: Date) => ({
    gte: new Date(d.getTime() - HOLD_SAME_USER_WINDOW_MS),
    lte: new Date(d.getTime() + HOLD_SAME_USER_WINDOW_MS),
  });
  const sameUser = await tx.visit.findMany({
    where: {
      userId,
      placeId: place.id,
      status: { in: ['counted', 'held'] },
      OR: [{ occurredAt: windowOf(occurredAt) }, ...(ev ? [{ evidenceAt: windowOf(ev) }] : [])],
    },
    select: { occurredAt: true, evidenceAt: true },
  });
  const day = kstDayRange(occurredAt);
  const sameDevice = await tx.visit.findMany({
    where: {
      deviceId: input.deviceId,
      placeId: place.id,
      occurredAt: { gte: day.start, lt: day.end },
      status: { in: ['counted', 'held'] },
    },
    orderBy: [{ occurredAt: 'asc' }, { createdAt: 'asc' }],
    select: { userId: true },
  });
  const judgement = judgeHold({
    userId,
    occurredAt,
    evidenceAt: ev,
    sameUserVisits: sameUser,
    deviceAccountsInOrder: sameDevice.map((v) => v.userId),
  });

  const visit = await tx.visit.create({
    data: {
      userId,
      placeId: place.id,
      method: input.method,
      status: judgement.status,
      heldReason: judgement.reason,
      occurredAt,
      deviceId: input.deviceId,
      clientCheckinId: input.clientCheckinId,
      wasOffline: input.wasOffline,
      tapCount: input.tapCount,
      receiptId: input.receiptId,
      clientCapturedAt: input.clientCapturedAt ?? null,
      evidenceAt: ev,
    },
  });

  if (judgement.status === 'held') {
    const prev = await tx.placeStat.findUnique({ where: { userId_placeId: { userId, placeId: place.id } } });
    // REQ-02 AC-3: 보류는 PlaceStat을 건드리지 않는다. TD-13: checkin_held만 기록
    await track(
      'checkin_held',
      { user_id: userId, place_id: place.id, reason: judgement.reason as HeldReason },
      { userId, ...trackCtx },
      tx,
    );
    return buildResult(visit.id, place, 'held', judgement.reason, prev?.visitCount ?? 0, prev?.lastVisitedAt ?? null, false);
  }

  // 원자적 증가(QA m1-1): 읽은 값으로 덮어쓰지 않고 upsert + increment. Postgres 동시 체크인에서도 한 건도 잃지 않는다.
  // 담은 장소(visitCount 0, pickedAt)도 같은 행을 이어서 쓴다(REQ-08 AC-4)
  const stat = await tx.placeStat.upsert({
    where: { userId_placeId: { userId, placeId: place.id } },
    create: { userId, placeId: place.id, visitCount: 1, lastVisitedAt: occurredAt },
    update: { visitCount: { increment: 1 } },
  });
  // lastVisitedAt = max(기존, occurredAt). 조건부 갱신이라 동시 요청에서도 더 늦은 시각이 남는다
  await tx.placeStat.updateMany({
    where: { id: stat.id, OR: [{ lastVisitedAt: null }, { lastVisitedAt: { lt: occurredAt } }] },
    data: { lastVisitedAt: occurredAt },
  });
  const next = {
    visitCount: stat.visitCount,
    lastVisitedAt: stat.lastVisitedAt && stat.lastVisitedAt > occurredAt ? stat.lastVisitedAt : occurredAt,
    promoted: stat.visitCount === PROMOTION_MIN_VISITS,
  };

  const save = await tx.save.findUnique({
    where: { userId_placeId: { userId, placeId: place.id } },
    select: { savedAt: true, removedAt: true },
  });

  await track(
    'checkin_completed',
    {
      user_id: userId,
      place_id: place.id,
      area: place.area as Area,
      method: input.method,
      visit_count: next.visitCount,
      is_promoted: next.promoted,
      tap_count: input.tapCount,
      saved_within_30d: isSavedWithin30d(save, occurredAt),
      was_offline: input.wasOffline,
    },
    { userId, ...trackCtx },
    tx,
  );

  return buildResult(visit.id, place, 'counted', null, next.visitCount, next.lastVisitedAt, next.promoted);
}

/**
 * 미인증 체크인(D-15-a): Visit만 남기고(내 기록에 보임) PlaceStat·승격·보류 판정은 하지 않는다.
 * 응답 visitCount·lastVisitedAt은 이번 건을 넣지 않은 인증 집계값, promoted는 항상 false.
 * checkin_completed는 method=search, is_promoted=false로 기록한다(api_contract v3.1).
 */
async function recordUnverifiedTx(tx: Tx, input: VisitWriteInput, trackCtx: TrackCtx): Promise<CheckinResult> {
  const { userId, place, occurredAt } = input;
  const visit = await tx.visit.create({
    data: {
      userId,
      placeId: place.id,
      method: input.method,
      status: 'unverified',
      heldReason: null,
      occurredAt,
      deviceId: input.deviceId,
      clientCheckinId: input.clientCheckinId,
      wasOffline: input.wasOffline,
      tapCount: input.tapCount,
      receiptId: input.receiptId,
      clientCapturedAt: input.clientCapturedAt ?? null,
    },
  });
  const stat = await tx.placeStat.findUnique({ where: { userId_placeId: { userId, placeId: place.id } } });
  const save = await tx.save.findUnique({
    where: { userId_placeId: { userId, placeId: place.id } },
    select: { savedAt: true, removedAt: true },
  });
  const visitCount = stat?.visitCount ?? 0;
  await track(
    'checkin_completed',
    {
      user_id: userId,
      place_id: place.id,
      area: place.area as Area,
      method: input.method,
      visit_count: visitCount,
      is_promoted: false,
      tap_count: input.tapCount,
      saved_within_30d: isSavedWithin30d(save, occurredAt),
      was_offline: input.wasOffline,
    },
    { userId, ...trackCtx },
    tx,
  );
  return buildResult(visit.id, place, 'unverified', null, visitCount, stat?.lastVisitedAt ?? null, false);
}

function buildResult(
  visitId: string,
  place: Pick<Place, 'id' | 'name' | 'area'>,
  status: VisitStatus,
  heldReason: HeldReason | null,
  visitCount: number,
  lastVisitedAt: Date | null,
  promoted: boolean,
  replayed = false,
): CheckinResult {
  return {
    visitId,
    placeId: place.id,
    placeName: place.name,
    area: place.area as Area,
    status,
    heldReason,
    visitCount,
    lastVisitedAt: lastVisitedAt ? lastVisitedAt.toISOString() : null,
    promoted,
    replayed,
  };
}

/** 같은 (userId, clientCheckinId)의 처음 결과를 다시 만든다(REQ-10 AC-3). 이벤트는 다시 기록하지 않는다 */
async function findReplay(db: Tx, userId: string, clientCheckinId: string): Promise<CheckinResult | null> {
  const visit = await db.visit.findUnique({
    where: { userId_clientCheckinId: { userId, clientCheckinId } },
    include: { place: { select: { id: true, name: true, area: true } } },
  });
  if (!visit) return null;
  // 그 체크인이 반영된 시점까지의 counted 방문으로 당시 집계를 복원한다
  const countedUpTo = await db.visit.findMany({
    where: {
      userId,
      placeId: visit.placeId,
      status: 'counted',
      createdAt: visit.status === 'counted' ? { lte: visit.createdAt } : { lt: visit.createdAt },
    },
    select: { occurredAt: true },
  });
  const visitCount = countedUpTo.length;
  const last = countedUpTo.reduce<Date | null>((m, v) => (!m || v.occurredAt > m ? v.occurredAt : m), null);
  const status = visit.status as VisitStatus;
  return buildResult(
    visit.id,
    visit.place,
    status,
    (visit.heldReason as HeldReason | null) ?? null,
    visitCount,
    last,
    status === 'counted' && visitCount === PROMOTION_MIN_VISITS,
    true,
  );
}

function isUniqueViolation(err: unknown, field: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return false;
  const target = (err.meta as { target?: unknown } | undefined)?.target;
  const text = Array.isArray(target) ? target.join(',') : String(target ?? '');
  return text.includes(field);
}

/** POST /api/checkins 본체 */
export async function recordCheckin(body: unknown, ctx: CheckinContext): Promise<CheckinResult> {
  const parsed = validateCheckinInput(body);
  if (!parsed.ok) throw new ApiFailure(400, parsed.code, parsed.message);
  const input = parsed.value;
  const now = ctx.now ?? new Date();
  const deviceId = ctx.deviceId ?? `nodevice_${ctx.userId}`;

  try {
    return await prisma.$transaction(async (tx) => {
      const replay = await findReplay(tx, ctx.userId, input.clientCheckinId);
      if (replay) return replay;

      const place = await tx.place.findUnique({ where: { id: input.placeId }, select: { id: true, name: true, area: true } });
      if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

      // D-15-b: 모든 방법의 방문 시각은 서버 수신 시각
      const occurredAt = now;
      let receiptId: string | null = null;
      let evidenceAt: Date | null = null;

      if (input.method === 'location') {
        if (!input.locationProof) throw new ApiFailure(400, 'LOCATION_PROOF_INVALID', 'locationProof is required');
        const proof = verifyLocationProof(input.locationProof, ctx.userId, now);
        if (!proof.ok) throw new ApiFailure(400, 'LOCATION_PROOF_INVALID', 'invalid location proof');
        if (!proof.placeIds.includes(place.id)) throw new ApiFailure(400, 'LOCATION_TOO_FAR', 'place is not near');
        evidenceAt = proof.issuedAt;
      } else {
        const receipt = input.receiptId
          ? await tx.receipt.findUnique({ where: { id: input.receiptId }, include: { visit: { select: { id: true } } } })
          : null;
        const own = receipt && receipt.userId === ctx.userId ? receipt : null;
        if (input.method === 'receipt') {
          if (!own) throw new ApiFailure(400, 'RECEIPT_REQUIRED', 'receipt is required');
          if (own.status !== 'recognized') throw new ApiFailure(400, 'RECEIPT_NOT_RECOGNIZED', 'receipt not recognized');
          if (own.recognizedPlaceId !== place.id) throw new ApiFailure(400, 'RECEIPT_PLACE_MISMATCH', 'receipt place mismatch');
        } else {
          // search: 본인의 unreadable 영수증이 있을 때만(EX-05, D-03)
          if (!own || own.status !== 'unreadable') {
            throw new ApiFailure(403, 'SEARCH_NOT_ALLOWED', 'search requires an unreadable receipt');
          }
        }
        if (own.visit) throw new ApiFailure(409, 'RECEIPT_ALREADY_USED', 'receipt already used');
        receiptId = own.id;
        // 영수증 업로드 시각이 증거 시각이다. search(미인증)는 증거가 없다
        evidenceAt = input.method === 'receipt' ? own.createdAt : null;
      }

      return recordVisitTx(
        tx,
        {
          userId: ctx.userId,
          place,
          method: input.method,
          occurredAt,
          deviceId,
          clientCheckinId: input.clientCheckinId,
          wasOffline: input.wasOffline,
          tapCount: input.tapCount,
          receiptId,
          clientCapturedAt: input.clientCapturedAt,
          evidenceAt,
        },
        { anonId: ctx.anonId, sessionId: ctx.sessionId },
      );
    });
  } catch (err) {
    // 동시에 같은 clientCheckinId가 두 번 온 경우: 먼저 쓴 결과를 replay로 돌려준다
    if (isUniqueViolation(err, 'clientCheckinId')) {
      const replay = await findReplay(prisma, ctx.userId, input.clientCheckinId);
      if (replay) return replay;
    }
    if (isUniqueViolation(err, 'receiptId')) throw new ApiFailure(409, 'RECEIPT_ALREADY_USED', 'receipt already used');
    throw err;
  }
}

/** PATCH /api/visits/{visitId}/memo (REQ-12). 체크인은 이미 끝난 상태다 */
export async function updateVisitMemo(userId: string, visitId: string, body: unknown, db = prisma): Promise<MemoResult> {
  const raw = typeof body === 'object' && body !== null ? (body as { memo?: unknown }).memo : undefined;
  const norm = normalizeMemo(raw);
  if (!norm.ok) {
    throw new ApiFailure(400, norm.code, norm.code === 'MEMO_TOO_LONG' ? 'memo too long' : 'memo must be a string');
  }
  const visit = await db.visit.findUnique({ where: { id: visitId }, select: { userId: true } });
  if (!visit || visit.userId !== userId) throw new ApiFailure(404, 'NOT_FOUND', 'visit not found');
  await db.visit.update({ where: { id: visitId }, data: { memo: norm.memo } });
  return { visitId, memo: norm.memo };
}

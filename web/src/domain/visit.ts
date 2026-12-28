// REQ-01 체크인 입력 · REQ-02 재방문 집계·승격 · REQ-10 AC-4 비정상 체크인 판정 · REQ-12 메모
// 순수 함수만 둔다(DB 접근 없음). 판정 기준 수치는 constants.ts 한 곳에서 가져온다.
import type { CheckinMethod, EntryPoint, ErrorCode, HeldReason, VisitStatus } from '@/types/api';
import {
  CHECKIN_METHODS,
  DAY_MS,
  ENTRY_POINTS,
  HOLD_DEVICE_ACCOUNT_LIMIT,
  HOLD_SAME_USER_WINDOW_MS,
  MEMO_MAX_LENGTH,
  OFFLINE_MAX_AGE_DAYS,
  PROMOTION_MIN_VISITS,
  SAVED_WITHIN_DAYS,
  isOneOf,
} from './constants';

// ───────── 입력 검증 (REQ-01 AC-4, EX-09, C-6) ─────────

export type ValidCheckinInput = {
  clientCheckinId: string;
  placeId: string;
  method: CheckinMethod;
  locationProof: string | null;
  receiptId: string | null;
  tapCount: number | null;
  entryPoint: EntryPoint | null;
  wasOffline: boolean;
  /** 참고값(D-15-b). 형식이 틀리면 null(오류 아님) */
  clientCapturedAt: Date | null;
};

export type CheckinInputError = { code: ErrorCode; message: string };

/** 사용자 좌표는 POST /api/places/nearby에서만 받는다(C-6). 체크인 본문에 오면 거절한다 */
const COORDINATE_KEYS = ['lat', 'lng', 'lon', 'latitude', 'longitude', 'coords', 'coordinates', 'position'];

const CLIENT_CHECKIN_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function validateCheckinInput(body: unknown): { ok: true; value: ValidCheckinInput } | ({ ok: false } & CheckinInputError) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'body must be an object' };
  }
  const b = body as Record<string, unknown>;

  for (const key of COORDINATE_KEYS) {
    if (key in b) return { ok: false, code: 'VALIDATION_ERROR', message: 'coordinates are not accepted here' };
  }

  // EX-09: 필수값은 장소 하나. 다른 검증보다 먼저 본다
  if (typeof b.placeId !== 'string' || b.placeId.trim() === '') {
    return { ok: false, code: 'PLACE_REQUIRED', message: 'placeId is required' };
  }
  if (typeof b.clientCheckinId !== 'string' || !CLIENT_CHECKIN_ID_RE.test(b.clientCheckinId)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'invalid clientCheckinId' };
  }
  if (!isOneOf(CHECKIN_METHODS, b.method)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'invalid method' };
  }
  const optString = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.length <= 4096);
  if (!optString(b.locationProof) || !optString(b.receiptId)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'invalid locationProof or receiptId' };
  }
  if (!(b.tapCount === undefined || b.tapCount === null || (Number.isInteger(b.tapCount) && (b.tapCount as number) >= 0 && (b.tapCount as number) <= 100))) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'invalid tapCount' };
  }
  if (!(b.entryPoint === undefined || b.entryPoint === null || isOneOf(ENTRY_POINTS, b.entryPoint))) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'invalid entryPoint' };
  }
  if (!(b.wasOffline === undefined || typeof b.wasOffline === 'boolean')) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'invalid wasOffline' };
  }

  return {
    ok: true,
    value: {
      clientCheckinId: b.clientCheckinId,
      placeId: b.placeId.trim(),
      method: b.method,
      locationProof: (b.locationProof as string | null | undefined) || null,
      receiptId: (b.receiptId as string | null | undefined) || null,
      tapCount: (b.tapCount as number | null | undefined) ?? null,
      entryPoint: (b.entryPoint as EntryPoint | null | undefined) ?? null,
      wasOffline: (b.wasOffline as boolean | undefined) ?? false,
      clientCapturedAt: parseClientTime(b.capturedAt),
    },
  };
}

// ───────── 방문 시각 (D-15-b, REQ-10 AC-3, EX-03) ─────────
// 모든 체크인의 방문 시각(occurredAt)은 서버 수신 시각이다. 오프라인 재전송도 같다.
// 클라이언트가 보낸 시각은 참고값으로만 저장하고 판정·집계·정렬에 쓰지 않는다.

/** 클라이언트 시각 참고값. ISO 형식이 아니면 null */
export function parseClientTime(v: unknown): Date | null {
  if (typeof v !== 'string' || v === '' || v.length > 40) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t);
}

/** 영수증 촬영 시각 참고값을 [now − 7일, now]로 보정한다. 형식이 틀리면 now */
export function clampCapturedAt(clientValue: unknown, now: Date): Date {
  const t = parseClientTime(clientValue);
  if (!t) return now;
  const min = now.getTime() - OFFLINE_MAX_AGE_DAYS * DAY_MS;
  return new Date(Math.min(now.getTime(), Math.max(min, t.getTime())));
}

/** 인증된 방법(위치·영수증 인식)만 집계 대상이다. search는 미인증(D-15-a) */
export function isVerifiedMethod(method: CheckinMethod): boolean {
  return method !== 'search';
}

// ───────── 비정상 판정 (REQ-10 AC-4, EX-04, D-02, 정오표) ─────────

export type HoldInput = {
  userId: string;
  occurredAt: Date;
  /** 이번 체크인의 증거 시각(Q-14 a): location = proof 서명 시각, receipt = 영수증 업로드 시각 */
  evidenceAt?: Date | null;
  /** 같은 사용자·같은 장소의 기존 인증 Visit(counted·held. 미인증 제외) */
  sameUserVisits: Array<{ occurredAt: Date; evidenceAt?: Date | null }>;
  /** 같은 기기·같은 장소·같은 KST 날짜의 기존 인증 Visit 계정 id, 첫 체크인 순(중복 가능) */
  deviceAccountsInOrder: string[];
};

export type HoldJudgement = { status: VisitStatus; reason: HeldReason | null };

const within4h = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) <= HOLD_SAME_USER_WINDOW_MS;

/** 판정 순서 (가) → (나). 둘 다 해당하면 (가) 사유 */
export function judgeHold(input: HoldInput): HoldJudgement {
  // (가) 직전·직후 인증 방문과 4시간 이내(정각 포함). 방문 시각(서버 수신, D-15-b) 또는 증거 시각(Q-14 a) 중
  // 하나라도 4시간 이내면 보류한다. 같은 proof·같은 자리에서 받은 proof를 4시간 뒤 다시 보내는 우회를 막는다.
  const ev = input.evidenceAt ?? null;
  const hit = input.sameUserVisits.some(
    (v) => within4h(input.occurredAt, v.occurredAt) || (ev !== null && v.evidenceAt ? within4h(ev, v.evidenceAt) : false),
  );
  if (hit) return { status: 'held', reason: 'same_user_within_4h' };
  // (나) 이 계정이 그날 그 기기·장소의 몇 번째 계정인가. 3번째부터 보류, 앞선 계정은 소급하지 않는다
  const distinct: string[] = [];
  for (const id of input.deviceAccountsInOrder) if (!distinct.includes(id)) distinct.push(id);
  const idx = distinct.indexOf(input.userId);
  const rank = idx >= 0 ? idx + 1 : distinct.length + 1;
  if (rank >= HOLD_DEVICE_ACCOUNT_LIMIT) return { status: 'held', reason: 'device_multi_account' };
  return { status: 'counted', reason: null };
}

// ───────── 재방문 집계·승격 (REQ-02 AC-1·AC-2, EX-02) ─────────

export type StatSnapshot = { visitCount: number; lastVisitedAt: Date | null };

/** counted 방문 1건 반영. 2가 되는 순간에만 promoted */
export function applyCountedVisit(prev: StatSnapshot | null, occurredAt: Date): StatSnapshot & { promoted: boolean } {
  const visitCount = (prev?.visitCount ?? 0) + 1;
  const last = prev?.lastVisitedAt && prev.lastVisitedAt > occurredAt ? prev.lastVisitedAt : occurredAt;
  return { visitCount, lastVisitedAt: last, promoted: visitCount === PROMOTION_MIN_VISITS };
}

export function isMyPlace(visitCount: number): boolean {
  return visitCount >= PROMOTION_MIN_VISITS;
}

// ───────── 저장 후 30일 (REQ-07 AC-2, K-02) ─────────

export function isSavedWithin30d(save: { savedAt: Date; removedAt: Date | null } | null, occurredAt: Date): boolean {
  if (!save || save.removedAt) return false;
  const s = save.savedAt.getTime();
  const o = occurredAt.getTime();
  return o - SAVED_WITHIN_DAYS * DAY_MS <= s && s <= o;
}

// ───────── 메모 (REQ-12 AC-1·AC-2, D-12) ─────────

/** 1줄로 만들고(줄바꿈 제거) 앞뒤 공백을 지운다. 빈 값은 null(메모 삭제). 40자(코드포인트) 초과는 오류 */
export function normalizeMemo(input: unknown): { ok: true; memo: string | null } | { ok: false; code: 'MEMO_TOO_LONG' | 'VALIDATION_ERROR' } {
  if (typeof input !== 'string') return { ok: false, code: 'VALIDATION_ERROR' };
  const oneLine = input.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (oneLine === '') return { ok: true, memo: null };
  if ([...oneLine].length > MEMO_MAX_LENGTH) return { ok: false, code: 'MEMO_TOO_LONG' };
  return { ok: true, memo: oneLine };
}

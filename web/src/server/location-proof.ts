// 위치 인증 proof(TD-04). HMAC-SHA256으로 서명한 { u: userId, p: placeIds, t: issuedAt(ms) }.
// 좌표는 담지 않는다(REQ-06 AC-5). 체크인은 좌표 대신 이 proof만 보낸다(오프라인 큐에도 proof만 남는다).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DAY_MS, OFFLINE_MAX_AGE_DAYS } from '@/domain/constants';

type ProofPayload = { u: string; p: string[]; t: number };

/** 서명 시각이 서버 시각보다 이만큼 앞서면 위조로 본다 */
const FUTURE_SKEW_MS = 5 * 60 * 1000;

function secret(): string {
  const s = process.env.LOCATION_PROOF_SECRET || process.env.AUTH_SECRET;
  if (!s) throw new Error('LOCATION_PROOF_SECRET is not set');
  return s;
}

function sign(body: string): string {
  return createHmac('sha256', secret()).update(body).digest('base64url');
}

export function issueLocationProof(userId: string, placeIds: string[], issuedAt: Date): string {
  const payload: ProofPayload = { u: userId, p: placeIds, t: issuedAt.getTime() };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export type ProofVerification =
  | { ok: true; placeIds: string[]; issuedAt: Date }
  | { ok: false; reason: 'malformed' | 'bad_signature' | 'other_user' | 'expired' | 'future' };

/** 서명 불일치·남의 proof·7일 초과는 모두 LOCATION_PROOF_INVALID로 이어진다 */
export function verifyLocationProof(token: string, userId: string, now: Date): ProofVerification {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'malformed' };
  const [body, sig] = parts;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'bad_signature' };
  }
  let payload: ProofPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ProofPayload;
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (typeof payload.u !== 'string' || !Array.isArray(payload.p) || typeof payload.t !== 'number') {
    return { ok: false, reason: 'malformed' };
  }
  if (payload.u !== userId) return { ok: false, reason: 'other_user' };
  if (payload.t > now.getTime() + FUTURE_SKEW_MS) return { ok: false, reason: 'future' };
  if (now.getTime() - payload.t > OFFLINE_MAX_AGE_DAYS * DAY_MS) return { ok: false, reason: 'expired' };
  return { ok: true, placeIds: payload.p.filter((x): x is string => typeof x === 'string'), issuedAt: new Date(payload.t) };
}

// REQ-03 AC-3 연락처 친구 후보(Q-01: Contact Picker 지원 브라우저에서만 호출된다. 미지원·거부는 EX-12 화면).
// 원문 번호는 받지 않는다. 받은 해시는 매칭에만 쓰고 저장하지 않는다.
// 열거 방지(O-M2-1): 요청당 500개, 사용자별 최근 60분 요청 10회, 하루(KST) 누적 해시 1,000개. 넘으면 429 RATE_LIMITED.
import { ApiFailure } from '@/lib/api-error';
import {
  CONTACT_MATCH_DAILY_HASH_LIMIT,
  CONTACT_MATCH_HOURLY_REQUEST_LIMIT,
  CONTACT_MATCH_MAX,
} from '@/domain/constants';
import { kstDayRange } from '@/domain/time';
import { PHONE_HASH_RE } from '@/domain/contacts';
import { compareByName } from '@/domain/friends';
import { prisma } from '@/server/db';
import { friendIdsOf } from './friends';
import type { ContactCandidate, ContactMatchResult, ContactRelation } from '@/types/api';

const HOUR_MS = 60 * 60 * 1000;

/** 제한을 확인하고 이번 요청을 기록한다. 기록은 해시 개수만 남긴다 */
async function consumeMatchQuota(userId: string, hashCount: number, now: Date, db: typeof prisma) {
  await db.$transaction(async (tx) => {
    const recent = await tx.contactMatchLog.count({ where: { userId, createdAt: { gt: new Date(now.getTime() - HOUR_MS) } } });
    if (recent >= CONTACT_MATCH_HOURLY_REQUEST_LIMIT) {
      throw new ApiFailure(429, 'RATE_LIMITED', 'too many contact match requests');
    }
    const day = kstDayRange(now);
    const used = await tx.contactMatchLog.aggregate({
      where: { userId, createdAt: { gte: day.start, lt: day.end } },
      _sum: { hashCount: true },
    });
    if ((used._sum.hashCount ?? 0) + hashCount > CONTACT_MATCH_DAILY_HASH_LIMIT) {
      throw new ApiFailure(429, 'RATE_LIMITED', 'daily contact match limit reached');
    }
    await tx.contactMatchLog.create({ data: { userId, hashCount, createdAt: now } });
  });
}

export async function matchContacts(
  userId: string,
  body: unknown,
  db = prisma,
  now: Date = new Date(),
): Promise<ContactMatchResult> {
  const hashes = (typeof body === 'object' && body !== null ? (body as { phoneHashes?: unknown }).phoneHashes : undefined);
  if (!Array.isArray(hashes)) throw new ApiFailure(400, 'VALIDATION_ERROR', 'phoneHashes must be an array');
  if (hashes.length > CONTACT_MATCH_MAX) throw new ApiFailure(400, 'TOO_MANY_CONTACTS', 'too many contacts');
  const valid = [...new Set(hashes.filter((h): h is string => typeof h === 'string').map((h) => h.toLowerCase()))].filter((h) =>
    PHONE_HASH_RE.test(h),
  );
  // 누적은 보낸 해시 개수(중복 제거 전)로 센다. 형식이 틀린 값으로 제한을 피하지 못하게
  await consumeMatchQuota(userId, hashes.length, now, db);
  if (valid.length === 0) return { candidates: [] };

  const users = await db.user.findMany({
    where: { phoneHash: { in: valid }, NOT: { id: userId } },
    select: { id: true, name: true },
  });
  if (users.length === 0) return { candidates: [] };

  const ids = users.map((u) => u.id);
  const [friendIds, requests] = await Promise.all([
    friendIdsOf(db, userId),
    db.friendRequest.findMany({
      where: {
        status: 'pending',
        OR: [
          { fromUserId: userId, toUserId: { in: ids } },
          { toUserId: userId, fromUserId: { in: ids } },
        ],
      },
      select: { fromUserId: true, toUserId: true },
    }),
  ]);
  const friends = new Set(friendIds);
  const sent = new Set(requests.filter((r) => r.fromUserId === userId).map((r) => r.toUserId));
  const received = new Set(requests.filter((r) => r.toUserId === userId).map((r) => r.fromUserId));

  const relationOf = (id: string): ContactRelation =>
    friends.has(id) ? 'friend' : received.has(id) ? 'incoming_request' : sent.has(id) ? 'requested' : 'none';

  const candidates: ContactCandidate[] = users
    .map((u) => ({ userId: u.id, name: u.name, relation: relationOf(u.id) }))
    .sort(compareByName);
  return { candidates };
}

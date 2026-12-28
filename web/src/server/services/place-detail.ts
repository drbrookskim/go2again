// REQ-04 AC-8 장소 상세의 친구 기록 · REQ-06 AC-3·AC-6 나만 보기 친구는 흔적 없이 제외 · REQ-07 저장 · REQ-10 AC-5 확인 필요 라벨
import { ApiFailure } from '@/lib/api-error';
import { PROMOTION_MIN_VISITS } from '@/domain/constants';
import { compareFriendVisits } from '@/domain/order';
import { needsCheck } from '@/domain/report';
import { isOneOf, MVP_AREAS } from '@/domain/constants';
import { fetchGooglePlaceRating } from '@/server/adapters/google-places';
import { fetchKakaoPlacePhone } from '@/server/adapters/kakao-local';
import { toPlaceSummary } from '@/server/adapters/place-provider';
import { prisma } from '@/server/db';
import { visibleFriendIdsOf } from './friends';
import type { Area, PlaceDetailResult } from '@/types/api';

export async function getPlaceDetail(userId: string, placeId: string, db = prisma): Promise<PlaceDetailResult> {
  const place = await db.place.findUnique({ where: { id: placeId } });
  if (!place) throw new ApiFailure(404, 'PLACE_NOT_FOUND', 'place not found');

  const area: Area = isOneOf(MVP_AREAS, place.area) ? place.area : 'outside';
  const kakaoPlaceId = place.provider === 'kakao' ? place.providerPlaceId : null;
  const friendIds = await visibleFriendIdsOf(db, userId);
  const [friendStats, mine, latestVisit, save, reporters, externalRating, phone] = await Promise.all([
    friendIds.length
      ? db.placeStat.findMany({
          where: { placeId, userId: { in: friendIds }, visitCount: { gte: PROMOTION_MIN_VISITS } },
          include: { user: { select: { id: true, name: true } } },
        })
      : Promise.resolve([]),
    db.placeStat.findUnique({ where: { userId_placeId: { userId, placeId } } }),
    db.visit.findFirst({
      where: { userId, placeId, status: { in: ['counted', 'unverified', 'held'] } },
      orderBy: { occurredAt: 'desc' },
      select: { id: true, memo: true },
    }),
    db.save.findUnique({ where: { userId_placeId: { userId, placeId } }, select: { removedAt: true } }),
    db.report.count({ where: { placeId } }),
    fetchGooglePlaceRating({
      placeId: place.id,
      name: place.name,
      area,
      lat: place.lat,
      lng: place.lng,
      address: place.address,
    }),
    kakaoPlaceId
      ? fetchKakaoPlacePhone(place.name, kakaoPlaceId, place.lat || place.lng ? { lat: place.lat, lng: place.lng } : null)
      : Promise.resolve(null),
  ]);

  const friendRecords = friendStats
    .map((s) => ({ userId: s.user.id, name: s.user.name, visitCount: s.visitCount, lastVisitedAt: s.lastVisitedAt }))
    .sort(compareFriendVisits)
    .map((f) => ({ ...f, lastVisitedAt: f.lastVisitedAt ? f.lastVisitedAt.toISOString() : null }));

  return {
    place: {
      ...toPlaceSummary(place),
      lat: place.lat,
      lng: place.lng,
      address: place.address,
      phone,
      kakaoPlaceId,
    },
    friendRecords,
    myRecord:
      mine && mine.visitCount > 0
        ? { visitCount: mine.visitCount, lastVisitedAt: mine.lastVisitedAt ? mine.lastVisitedAt.toISOString() : null }
        : null,
    myLatestVisit: latestVisit ? { visitId: latestVisit.id, memo: latestVisit.memo } : null,
    saved: !!save && save.removedAt === null,
    needsCheck: needsCheck(reporters), // Report는 (userId, placeId) 유니크라 행 수 = 서로 다른 신고자 수
    externalRating,
  };
}

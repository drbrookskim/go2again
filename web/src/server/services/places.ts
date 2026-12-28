// REQ-01 AC-5 근처 후보 · REQ-01 AC-3/EX-05 장소 검색(예외 경로) · REQ-06 AC-5 좌표 미저장
import { ApiFailure } from '@/lib/api-error';
import { LOCATION_RADIUS_M, NEARBY_CANDIDATE_LIMIT } from '@/domain/constants';
import { isValidCoords } from '@/domain/geo';
import { getPlaceProvider, type PlaceProvider } from '@/server/adapters/place-provider';
import { issueLocationProof } from '@/server/location-proof';
import { prisma } from '@/server/db';
import type { NearbyResult, PlaceSearchResult } from '@/types/api';

const SEARCH_LIMIT = 20;

/**
 * 좌표는 이 함수 안에서 거리 계산에만 쓰고 버린다. 반환값·DB·로그·이벤트 어디에도 넣지 않는다.
 * proof에는 후보 장소 id와 서명 시각만 담는다.
 */
export async function findNearby(
  userId: string,
  lat: unknown,
  lng: unknown,
  opts: { now?: Date; provider?: PlaceProvider } = {},
): Promise<NearbyResult> {
  if (!isValidCoords(lat, lng)) throw new ApiFailure(400, 'INVALID_COORDS', 'invalid coordinates');
  const provider = opts.provider ?? getPlaceProvider();
  const candidates = await provider.nearby(lat as number, lng as number, LOCATION_RADIUS_M, NEARBY_CANDIDATE_LIMIT);
  if (candidates.length === 0) return { candidates: [], locationProof: null };
  const proof = issueLocationProof(
    userId,
    candidates.map((c) => c.placeId),
    opts.now ?? new Date(),
  );
  return { candidates, locationProof: proof };
}

/** 영수증 인식 실패(본인의 unreadable 영수증) 뒤에만 열린다(D-03) */
export async function assertSearchAllowed(userId: string, receiptId: string | null | undefined, db = prisma) {
  if (!receiptId) throw new ApiFailure(403, 'SEARCH_NOT_ALLOWED', 'search requires an unreadable receipt');
  const r = await db.receipt.findUnique({ where: { id: receiptId }, select: { userId: true, status: true } });
  if (!r || r.userId !== userId || r.status !== 'unreadable') {
    throw new ApiFailure(403, 'SEARCH_NOT_ALLOWED', 'search requires an unreadable receipt');
  }
}

export async function searchPlaces(
  userId: string,
  q: string | null,
  receiptId: string | null,
  opts: { provider?: PlaceProvider } = {},
): Promise<PlaceSearchResult> {
  const term = (q ?? '').trim();
  if (!term || term.length > 50) throw new ApiFailure(400, 'VALIDATION_ERROR', 'q is required');
  await assertSearchAllowed(userId, receiptId);
  const provider = opts.provider ?? getPlaceProvider();
  return { items: await provider.search(term, SEARCH_LIMIT) };
}

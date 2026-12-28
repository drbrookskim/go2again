// GET /api/places/search?q=&receiptId= (REQ-01 AC-3, EX-05, D-03) — 영수증 인식 실패 뒤에만 열리는 예외 경로
import { ok, withAuth } from '@/lib/api';
import { searchPlaces } from '@/server/services/places';
import type { PlaceSearchResult } from '@/types/api';

export const GET = withAuth(async ({ req, userId }) => {
  const sp = req.nextUrl.searchParams;
  return ok<PlaceSearchResult>(await searchPlaces(userId, sp.get('q'), sp.get('receiptId')));
});

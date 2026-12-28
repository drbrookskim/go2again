// GET /api/places/{placeId} (REQ-04 AC-8, REQ-06 AC-3·AC-6, REQ-07 AC-3, REQ-10 AC-5)
import { ok, withAuth } from '@/lib/api';
import { getPlaceDetail } from '@/server/services/place-detail';
import type { PlaceDetailResult } from '@/types/api';

export const GET = withAuth<{ placeId: string }>(async ({ userId, params }) =>
  ok<PlaceDetailResult>(await getPlaceDetail(userId, params.placeId)),
);

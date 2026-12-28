// GET /api/areas/{area}/friend-places (REQ-04 AC-1~AC-7, REQ-06 AC-3·AC-6, REQ-08 AC-3, EX-08) — 위치 권한 사용 없음
import { ok, withAuth } from '@/lib/api';
import { getAreaFriendPlaces } from '@/server/services/area-list';
import type { AreaFriendPlacesResult } from '@/types/api';

export const GET = withAuth<{ area: string }>(async ({ userId, params }) =>
  ok<AreaFriendPlacesResult>(await getAreaFriendPlaces(userId, params.area)),
);

// GET /api/seed-places?area= (REQ-08 AC-1) — '가본 곳 고르기' 목록
import { ok, withAuth } from '@/lib/api';
import { listSeedPlaces } from '@/server/services/picks';
import type { SeedPlacesResult } from '@/types/api';

export const GET = withAuth(async ({ req, userId }) =>
  ok<SeedPlacesResult>(await listSeedPlaces(userId, req.nextUrl.searchParams.get('area'))),
);

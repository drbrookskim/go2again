// GET /api/seeder-places?area= (REQ-04 AC-7, EX-08, D-13) — area를 빼면 3개 상권 전체에서 최대 5행
import { ok, withAuth } from '@/lib/api';
import { parseMvpArea } from '@/server/services/area-list';
import { getSeederPlaces } from '@/server/services/seeders';
import type { SeederPlacesResult } from '@/types/api';

export const GET = withAuth(async ({ req, userId }) => {
  const raw = req.nextUrl.searchParams.get('area');
  const area = raw === null || raw === '' ? null : parseMvpArea(raw);
  return ok<SeederPlacesResult>({ items: await getSeederPlaces(userId, area) });
});

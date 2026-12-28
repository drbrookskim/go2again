// POST /api/places/{placeId}/reports (REQ-10 AC-5, EX-07, D-14) — 본문 없음, 같은 사람 반복 = 1건
import { ok, withAuth } from '@/lib/api';
import { reportPlace } from '@/server/services/reports';
import type { ReportResult } from '@/types/api';

export const POST = withAuth<{ placeId: string }>(async ({ userId, params }) =>
  ok<ReportResult>(await reportPlace(userId, params.placeId)),
);

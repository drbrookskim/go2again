// PATCH /api/visits/{visitId}/memo (REQ-12 AC-1·AC-2) — 빈 문자열이면 메모 삭제
import { ok, readJson, withAuth } from '@/lib/api';
import { updateVisitMemo } from '@/server/services/checkin';
import type { MemoResult } from '@/types/api';

export const PATCH = withAuth<{ visitId: string }>(async ({ req, userId, params }) => {
  const body = await readJson(req);
  return ok<MemoResult>(await updateVisitMemo(userId, params.visitId, body));
});

// DELETE /api/me/records/{placeId} — 내 실제방문·방문예정(방문·담기·저장·컬렉션 항목) 삭제
import { ok, withAuth } from '@/lib/api';
import { deleteMyRecord } from '@/server/services/records';
import type { RecordDeleteResult } from '@/types/api';

export const DELETE = withAuth<{ placeId: string }>(async ({ userId, params }) =>
  ok<RecordDeleteResult>(await deleteMyRecord(userId, params.placeId)),
);

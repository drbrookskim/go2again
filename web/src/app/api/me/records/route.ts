// GET /api/me/records (REQ-02 AC-4·AC-5, REQ-07, REQ-08 AC-2, REQ-12, D-15-a) — 본인 전용
import { ok, withAuth } from '@/lib/api';
import { getMyRecords } from '@/server/services/records';
import type { MyRecordsResult } from '@/types/api';

export const GET = withAuth(async ({ userId }) => ok<MyRecordsResult>(await getMyRecords(userId)));

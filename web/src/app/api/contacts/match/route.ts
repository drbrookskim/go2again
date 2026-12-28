// POST /api/contacts/match (REQ-03 AC-3, EX-12) — 해시만 받고 저장하지 않는다
import { ok, readJson, withAuth } from '@/lib/api';
import { matchContacts } from '@/server/services/contacts';
import type { ContactMatchResult } from '@/types/api';

export const POST = withAuth(async ({ req, userId }) => ok<ContactMatchResult>(await matchContacts(userId, await readJson(req))));

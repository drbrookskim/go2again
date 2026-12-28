// M6 계측 계약: 이벤트 12종을 실제 경로로 발생시켜 이름·속성 키가 PRD v3 이벤트 사전과 같은지 확인한다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { prisma, seedDb } from '../helpers/db';
import { newCheckinId, placeById } from '../helpers/fixtures';
import { callRoute } from '../helpers/route';
import { setSessionUser } from '../helpers/session-mock';
import { EVENT_DICTIONARY } from '@/domain/constants';
import type { CheckinResult, NearbyResult } from '@/types/api';

vi.mock('@/server/auth-session', async () => (await import('../helpers/session-mock')).sessionMockModule);
const { POST: eventsPOST } = await import('@/app/api/events/route');
const { POST: nearbyPOST } = await import('@/app/api/places/nearby/route');
const { POST: checkinPOST } = await import('@/app/api/checkins/route');
const { completeOnboarding } = await import('@/server/services/onboarding');
const { savePlace } = await import('@/server/services/saves');
const { acceptInvite } = await import('@/server/services/invites');
const { getPublicMap } = await import('@/server/services/public-map');
const { pickPlaces } = await import('@/server/services/picks');

function prdDictionary(): Record<string, string[]> {
  const md = readFileSync(fileURLToPath(new URL('../../../docs/planning/PRD_v3.md', import.meta.url)), 'utf8');
  const section = md.slice(md.indexOf('### 이벤트 사전'), md.indexOf('## 4. 기능 요구사항'));
  const out: Record<string, string[]> = {};
  for (const line of section.split('\n')) {
    const m = /^\|\s*`([a-z_]+)`\s*\|[^|]*\|([^|]*)\|/.exec(line);
    if (m) out[m[1]] = m[2].replace(/\([^)]*\)/g, '').split(',').map((s) => s.trim()).filter(Boolean);
  }
  return out;
}

async function checkin(userId: string, placeId: string) {
  setSessionUser(userId);
  const p = placeById(placeId);
  const near = await callRoute<NearbyResult>(nearbyPOST, '/api/places/nearby', { body: { lat: p.lat, lng: p.lng } });
  return callRoute<CheckinResult>(checkinPOST, '/api/checkins', {
    body: { clientCheckinId: newCheckinId(), placeId, method: 'location', locationProof: near.json.data!.locationProof, tapCount: 3 },
    cookies: { dg_device: `dev_${userId}` },
  });
}

describe('이벤트 사전 계약(M6)', () => {
  beforeAll(async () => {
    await seedDb();
    await prisma.event.deleteMany();
    await prisma.user.create({ data: { id: 'usr_new', name: '새친구', handle: 'h_newxx' } });

    // 클라이언트 5종
    setSessionUser('usr_me');
    const client = {
      session_started: { platform: 'app', started_at: '2026-11-22T03:00:00.000Z' },
      checkin_started: { entry_point: 'home' },
      list_viewed: { list_type: 'area' },
      area_list_opened: { area: 'seongsu', session_id: 's1', opened_at: '2026-11-22T03:00:00.000Z', item_count: 7 },
      external_map_opened: { place_id: 'pl_sn_01', target_app: 'naver', source: 'place_detail', session_id: 's1' },
    };
    for (const [name, props] of Object.entries(client)) {
      expect((await callRoute(eventsPOST, '/api/events', { body: { name, props } })).status).toBe(200);
    }
    // 서버 7종
    await completeOnboarding({
      userId: 'usr_new',
      refCookie: JSON.stringify({ ref: 'share', handle: 'h_j7e2u', utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_1' }),
      anonId: 'anon_1',
    }); // signup_completed
    await checkin('usr_me', 'pl_ej_03'); // checkin_completed
    await checkin('usr_me', 'pl_ej_03'); // checkin_held(4시간 이내)
    await savePlace('usr_me', { placeId: 'pl_sn_01', source: 'friend_list' }, { sessionId: 's1' }); // place_saved
    await acceptInvite('usr_new', 'iv_k3m9'); // friend_connected
    await getPublicMap('h_j7e2u', { userId: null, anonId: 'anon_1', utm: { utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_1' } }); // share_link_opened
    await pickPlaces('usr_new', { placeIds: ['pl_sn_02'] }); // places_imported
  });

  test('계측: 12종 이벤트가 각각 1개 이상 기록되고 속성 키가 사전과 같다', async () => {
    const prd = prdDictionary();
    expect(Object.keys(prd)).toHaveLength(12);
    const rows = await prisma.event.findMany();
    const names = new Set(rows.map((r) => r.name));
    for (const name of Object.keys(prd)) expect(names.has(name), name).toBe(true);
    // 사전 밖 이벤트 이름이 없다
    for (const n of names) expect(Object.keys(prd)).toContain(n);
    for (const r of rows) {
      const keys = Object.keys(JSON.parse(r.props));
      expect(keys, r.name).toEqual(prd[r.name]);
      expect(keys, r.name).toEqual([...EVENT_DICTIONARY[r.name as keyof typeof EVENT_DICTIONARY]]);
    }
  });

  test('계측: 서버 기록 이벤트는 user_id(또는 link_owner_id)를 서버가 채운다', async () => {
    const rows = await prisma.event.findMany();
    for (const r of rows) {
      const p = JSON.parse(r.props) as Record<string, unknown>;
      if (r.name === 'share_link_opened') expect(p.link_owner_id).toBe('usr_jieun');
      else expect(typeof p.user_id, r.name).toBe('string');
    }
    const held = rows.find((r) => r.name === 'checkin_held');
    expect(JSON.parse(held!.props)).toMatchObject({ reason: 'same_user_within_4h' });
  });
});

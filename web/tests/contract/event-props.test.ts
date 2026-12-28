// 이벤트 사전 계약: src/types/api.ts EventPropsMap ↔ constants EVENT_DICTIONARY ↔ PRD v3 3절 이벤트 사전
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import type { EventName, EventPropsMap } from '@/types/api';
import { CLIENT_EVENT_NAMES, EVENT_DICTIONARY } from '@/domain/constants';
import { CLIENT_EVENT_SCHEMA } from '@/domain/events';
import { pickDictionaryProps } from '@/lib/track';

// 타입 수준 고정: 객체 리터럴의 초과·누락 속성은 컴파일 오류가 되므로 키 목록 = EventPropsMap 키
const SAMPLE: { [K in EventName]: EventPropsMap[K] } = {
  session_started: { user_id: 'u', platform: 'app', started_at: 't' },
  signup_completed: { user_id: 'u', ref: 'share', utm_source: null, utm_medium: null, utm_campaign: null, anon_id: null },
  checkin_started: { user_id: 'u', entry_point: 'home' },
  checkin_completed: {
    user_id: 'u',
    place_id: 'p',
    area: 'seongsu',
    method: 'location',
    visit_count: 1,
    is_promoted: false,
    tap_count: 3,
    saved_within_30d: false,
    was_offline: false,
  },
  checkin_held: { user_id: 'u', place_id: 'p', reason: 'same_user_within_4h' },
  list_viewed: { user_id: 'u', list_type: 'area' },
  area_list_opened: { user_id: 'u', area: 'seongsu', session_id: 's', opened_at: 't', item_count: 0 },
  place_saved: { user_id: 'u', place_id: 'p', source: 'friend_list', session_id: 's', saved_at: 't' },
  external_map_opened: { user_id: 'u', place_id: 'p', target_app: 'naver', source: 'place_detail', session_id: 's' },
  friend_connected: { user_id: 'u', friend_id: 'f', channel: 'invite_link' },
  share_link_opened: {
    link_owner_id: 'o',
    anon_id: null,
    is_member: false,
    utm_source: 'share',
    utm_medium: 'link',
    utm_campaign: 'c',
  },
  places_imported: { user_id: 'u', source: 'seed_pick', imported_count: 1 },
};

function parsePrdDictionary(): Record<string, string[]> {
  const prdPath = fileURLToPath(new URL('../../../docs/planning/PRD_v3.md', import.meta.url));
  const md = readFileSync(prdPath, 'utf8');
  const section = md.slice(md.indexOf('### 이벤트 사전'), md.indexOf('## 4. 기능 요구사항'));
  const out: Record<string, string[]> = {};
  for (const line of section.split('\n')) {
    const m = /^\|\s*`([a-z_]+)`\s*\|[^|]*\|([^|]*)\|/.exec(line);
    if (!m) continue;
    // "platform(app/web)"처럼 괄호 안 허용값을 떼고 속성 이름만 남긴다
    const props = m[2]
      .replace(/\([^)]*\)/g, '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    out[m[1]] = props;
  }
  return out;
}

describe('이벤트 사전 계약', () => {
  test('계측: EventProps 키가 PRD 이벤트 사전 12종 속성과 같다', () => {
    const prd = parsePrdDictionary();
    expect(Object.keys(prd).sort()).toHaveLength(12);
    expect(Object.keys(EVENT_DICTIONARY).sort()).toEqual(Object.keys(prd).sort());
    for (const [name, props] of Object.entries(prd)) {
      expect([...EVENT_DICTIONARY[name as EventName]], name).toEqual(props);
      expect(Object.keys(SAMPLE[name as EventName]), name).toEqual(props);
    }
  });

  test('계측: 클라이언트 허용 속성은 사전 속성에서 user_id만 뺀 것', () => {
    for (const name of CLIENT_EVENT_NAMES) {
      const dict = EVENT_DICTIONARY[name].filter((k) => k !== 'user_id');
      expect(Object.keys(CLIENT_EVENT_SCHEMA[name]).sort(), name).toEqual([...dict].sort());
    }
  });

  test('REQ-06 AC-5: track은 사전에 없는 속성(좌표 등)을 저장하지 않는다', () => {
    const dirty = { ...SAMPLE.checkin_completed, lat: 37.5, lng: 127.0 } as EventPropsMap['checkin_completed'];
    const clean = pickDictionaryProps('checkin_completed', dirty);
    expect(Object.keys(clean)).toEqual([...EVENT_DICTIONARY.checkin_completed]);
    expect(JSON.stringify(clean)).not.toMatch(/lat|lng/);
  });
});

// 클라이언트 계측 이벤트 검증(TD-12). 허용 5종과 api_contract 4절 '클라이언트가 보내는 속성'만 받는다.
import type { ClientEventName, ClientEventPropsMap } from '@/types/api';
import {
  CLIENT_EVENT_NAMES,
  ENTRY_POINTS,
  EXTERNAL_MAP_TARGETS,
  LIST_TYPES,
  MVP_AREAS,
  PLATFORMS,
  isOneOf,
} from './constants';

export type ClientEventValidation =
  | { ok: true; name: ClientEventName; props: ClientEventPropsMap[ClientEventName] }
  | { ok: false; code: 'EVENT_NOT_ALLOWED' | 'VALIDATION_ERROR'; message: string };

type FieldCheck = (v: unknown) => boolean;

const isIso: FieldCheck = (v) =>
  typeof v === 'string' && v.length <= 40 && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const isId: FieldCheck = (v) => typeof v === 'string' && v.length > 0 && v.length <= 128;
const isCount: FieldCheck = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 10_000;
const oneOf =
  (list: readonly string[]): FieldCheck =>
  (v) =>
    isOneOf(list, v);

/** 이벤트별 클라이언트 속성 스키마. 키 목록은 ClientEventPropsMap과 같다 */
export const CLIENT_EVENT_SCHEMA: { [K in ClientEventName]: Record<keyof ClientEventPropsMap[K], FieldCheck> } = {
  session_started: { platform: oneOf(PLATFORMS), started_at: isIso },
  checkin_started: { entry_point: oneOf(ENTRY_POINTS) },
  list_viewed: { list_type: oneOf(LIST_TYPES) },
  area_list_opened: { area: oneOf(MVP_AREAS), session_id: isId, opened_at: isIso, item_count: isCount },
  external_map_opened: {
    place_id: isId,
    target_app: oneOf(EXTERNAL_MAP_TARGETS),
    source: oneOf(['place_detail']),
    session_id: isId,
  },
};

/** 서버가 채우는 속성. 클라이언트가 보내도 무시한다 */
const SERVER_FILLED_KEYS = new Set(['user_id']);

export function validateClientEvent(body: unknown): ClientEventValidation {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'body must be an object' };
  }
  const { name, props } = body as { name?: unknown; props?: unknown };
  if (!isOneOf(CLIENT_EVENT_NAMES, name)) {
    return { ok: false, code: 'EVENT_NOT_ALLOWED', message: 'event not allowed from client' };
  }
  if (typeof props !== 'object' || props === null || Array.isArray(props)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'props must be an object' };
  }
  const schema = CLIENT_EVENT_SCHEMA[name] as Record<string, FieldCheck>;
  const input = props as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  for (const key of Object.keys(input)) {
    if (SERVER_FILLED_KEYS.has(key)) continue;
    if (!(key in schema)) return { ok: false, code: 'VALIDATION_ERROR', message: `unknown prop: ${key}` };
  }
  for (const [key, check] of Object.entries(schema)) {
    if (!check(input[key])) return { ok: false, code: 'VALIDATION_ERROR', message: `invalid prop: ${key}` };
    out[key] = input[key];
  }
  return { ok: true, name, props: out as ClientEventPropsMap[ClientEventName] };
}

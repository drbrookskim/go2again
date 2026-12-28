// 서버 계측 단일 진입점. 이벤트 이름·속성은 PRD v3 이벤트 사전과 글자까지 같다(api_contract 4절).
// 사전에 없는 속성은 저장하지 않는다. 그래서 좌표 같은 값이 섞여도 Event 행에 남지 않는다(REQ-06 AC-5).
import type { EventName, EventPropsMap } from '@/types/api';
import { EVENT_DICTIONARY } from '@/domain/constants';
import { prisma, type Tx } from '@/server/db';

export type TrackContext = {
  userId?: string | null;
  anonId?: string | null;
  sessionId?: string | null;
};

/** 사전 속성만 남긴다(누락 속성은 null) */
export function pickDictionaryProps<K extends EventName>(name: K, props: EventPropsMap[K]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const src = props as Record<string, unknown>;
  for (const key of EVENT_DICTIONARY[name]) out[key] = src[key] ?? null;
  return out;
}

export async function track<K extends EventName>(
  name: K,
  props: EventPropsMap[K],
  ctx: TrackContext = {},
  db: Pick<Tx, 'event'> = prisma,
): Promise<void> {
  const clean = pickDictionaryProps(name, props);
  const userId = ctx.userId ?? (typeof clean.user_id === 'string' ? clean.user_id : null);
  const sessionId = ctx.sessionId ?? (typeof clean.session_id === 'string' ? clean.session_id : null);
  await db.event.create({
    data: {
      name,
      userId,
      anonId: ctx.anonId ?? null,
      sessionId,
      props: JSON.stringify(clean),
    },
  });
}

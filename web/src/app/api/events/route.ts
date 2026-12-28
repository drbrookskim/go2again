// 계측 공통(K-03, K-06). POST /api/events — 클라이언트 이벤트 5종만 받는다(TD-12, api_contract A).
import { ApiFailure, ok, readJson, withApi } from '@/lib/api';
import { track } from '@/lib/track';
import { validateClientEvent } from '@/domain/events';
import type { ClientEventName, ClientEventResult, EventPropsMap } from '@/types/api';

export const POST = withApi(async ({ req, meta, userId }) => {
  const body = await readJson(req);
  const result = validateClientEvent(body);
  if (!result.ok) throw new ApiFailure(400, result.code, result.message);

  // user_id는 클라이언트 값을 무시하고 세션 값으로 채운다
  const props = { ...result.props, user_id: userId } as unknown as EventPropsMap[ClientEventName];
  const sessionId =
    'session_id' in result.props && typeof result.props.session_id === 'string'
      ? result.props.session_id
      : meta.sessionId;
  await track<ClientEventName>(result.name, props, { userId, anonId: meta.anonId, sessionId });

  return ok<ClientEventResult>({ accepted: true });
});

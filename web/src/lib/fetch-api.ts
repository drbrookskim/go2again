// 화면용 API 호출 도우미. 클라이언트 전용(서버 도우미 src/lib/api.ts와 다르다).
// - 응답은 api_contract C-1 `{ data, error }`를 src/types/api.ts 타입으로 읽는다.
// - 모든 요청에 X-Dasigam-Session 헤더를 붙인다(C-4).
// - WF 0-4: 5초 넘게 응답이 없으면 오류 상태로 간다(네트워크 오류 문구).
import { HEADER_SESSION } from '@/domain/constants';
import type { ApiResponse, ErrorCode } from '@/types/api';
import { activeSessionId } from './track-client';

export const API_TIMEOUT_MS = 5000;

/** network: fetch 예외·시간 초과 / server: 5xx·응답 형식 오류 / client: 4xx(code로 화면이 분기) */
export type ApiFailureKind = 'network' | 'server' | 'client';

export type ApiOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; kind: ApiFailureKind; status: number | null; code: ErrorCode | null };

export type ApiFetchInit = Omit<RequestInit, 'body' | 'signal'> & {
  /** 객체면 JSON으로 보낸다. FormData는 그대로 보낸다 */
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
};

export async function apiFetch<T>(path: string, init: ApiFetchInit = {}): Promise<ApiOutcome<T>> {
  const { body, timeoutMs = API_TIMEOUT_MS, signal, headers, ...rest } = init;
  const h = new Headers(headers);
  h.set(HEADER_SESSION, activeSessionId());
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    h.set('content-type', 'application/json');
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  let res: Response;
  try {
    res = await fetch(path, { ...rest, headers: h, body: payload, signal: controller.signal });
  } catch {
    return { ok: false, kind: 'network', status: null, code: null };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    json = null;
  }

  if (res.ok && json && json.error === null && json.data !== null) {
    return { ok: true, data: json.data };
  }
  const code = json?.error?.code ?? null;
  if (res.status >= 400 && res.status < 500) return { ok: false, kind: 'client', status: res.status, code };
  return { ok: false, kind: 'server', status: res.status, code };
}

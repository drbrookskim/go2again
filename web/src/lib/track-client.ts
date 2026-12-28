// 클라이언트 계측 단일 진입점(TD-12, tech_design 7절). 클라이언트 전용.
// POST /api/events로 클라이언트 이벤트 5종만 보낸다. 타입은 src/types/api.ts의 ClientEventPropsMap에서 나온다.
// 서버 확정 이벤트(checkin_completed 등)는 여기서 보낼 수 없다(타입으로 막힘).
import { HEADER_SESSION } from '@/domain/constants';
import type { ClientEventName, ClientEventPropsMap, ClientEventRequest, Platform } from '@/types/api';
import { ensureSession, markSessionAnnounced } from './session';

export const EVENTS_ENDPOINT = '/api/events';

export type TrackOptions = {
  /** 페이지를 떠나는 직전 이벤트(external_map_opened)는 sendBeacon으로 보낸다 */
  beacon?: boolean;
};

// startSession()이 불리기 전에는 session_started를 보내지 않는다.
// (app) 화면은 'app', /m/[handle] 회원 열람은 'web'(TD-17). 비회원 공개 페이지는 부르지 않는다.
let sessionPlatform: Platform | null = null;

function send(body: ClientEventRequest, sessionId: string, opts: TrackOptions = {}): void {
  if (typeof window === 'undefined') return;
  const json = JSON.stringify(body);
  try {
    if (opts.beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      // sendBeacon은 헤더를 붙일 수 없다. 이 경로의 이벤트는 props.session_id를 담는다.
      const queued = navigator.sendBeacon(EVENTS_ENDPOINT, new Blob([json], { type: 'application/json' }));
      if (queued) return;
    }
    void fetch(EVENTS_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [HEADER_SESSION]: sessionId },
      body: json,
      keepalive: true,
    }).catch(() => {
      // 계측 실패가 화면 동작을 막지 않는다
    });
  } catch {
    // 계측 실패가 화면 동작을 막지 않는다
  }
}

function announceIfNeeded(rec: { id: string; announced: boolean }): void {
  if (!sessionPlatform || rec.announced) return;
  markSessionAnnounced(rec.id);
  send(
    { name: 'session_started', props: { platform: sessionPlatform, started_at: new Date().toISOString() } },
    rec.id,
  );
}

/**
 * 지금 세션 id. 30분 무활동이면 새 세션을 만들고, startSession()이 불린 화면이면 session_started를 1회 보낸다.
 * 모든 API 요청의 X-Dasigam-Session 헤더 값으로도 쓴다(api_contract C-4).
 */
export function activeSessionId(): string {
  const rec = ensureSession();
  announceIfNeeded(rec);
  return rec.id;
}

/** 화면 진입 시 1회 호출. 세션이 새로 생겼거나 아직 알리지 않았으면 session_started(platform)를 보낸다 */
export function startSession(platform: Platform): string {
  sessionPlatform = platform;
  return activeSessionId();
}

/** 클라이언트 이벤트 기록. 속성 이름은 PRD 이벤트 사전과 글자까지 같다 */
export function trackClient<N extends Exclude<ClientEventName, 'session_started'>>(
  name: N,
  props: ClientEventPropsMap[N],
  opts: TrackOptions = {},
): void {
  const sessionId = activeSessionId();
  send({ name, props } as ClientEventRequest, sessionId, opts);
}

/** 테스트용: 플랫폼 상태를 비운다 */
export function resetTrackClientForTest(): void {
  sessionPlatform = null;
}

// 계측 세션(tech_design 7절). 클라이언트 전용.
// sessionStorage에 session_id를 두고 SESSION_IDLE_MINUTES(30분) 동안 활동이 없으면 새로 만든다.
// session_started 전송은 track-client.ts가 맡는다(announced 표시로 1회만 보낸다).
import { SESSION_IDLE_MINUTES } from '@/domain/constants';

export const SESSION_STORAGE_KEY = 'dg_session';
export const SESSION_IDLE_MS = SESSION_IDLE_MINUTES * 60 * 1000;

export type SessionRecord = {
  id: string;
  lastActiveAt: number;
  /** 이 세션의 session_started를 보냈는지 */
  announced: boolean;
};

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

// sessionStorage를 못 쓰는 환경(사생활 보호 모드, 차단, SSR)에서는 메모리로 대신한다.
let memoryRecord: SessionRecord | null = null;

function storage(): KeyValueStorage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function read(): SessionRecord | null {
  const s = storage();
  if (!s) return memoryRecord;
  try {
    const raw = s.getItem(SESSION_STORAGE_KEY);
    if (!raw) return memoryRecord;
    const parsed = JSON.parse(raw) as Partial<SessionRecord>;
    if (typeof parsed.id !== 'string' || typeof parsed.lastActiveAt !== 'number') return memoryRecord;
    return { id: parsed.id, lastActiveAt: parsed.lastActiveAt, announced: parsed.announced === true };
  } catch {
    return memoryRecord;
  }
}

function write(rec: SessionRecord): void {
  memoryRecord = rec;
  const s = storage();
  if (!s) return;
  try {
    s.setItem(SESSION_STORAGE_KEY, JSON.stringify(rec));
  } catch {
    // 저장 실패는 무시한다(메모리 값으로 계속 동작)
  }
}

function newSessionId(): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `s_${uuid}`;
}

/** 지금 세션을 돌려준다. 없거나 30분 넘게 활동이 없었으면 새로 만든다. 호출 자체가 활동으로 기록된다 */
export function ensureSession(now: number = Date.now()): SessionRecord & { isNew: boolean } {
  const prev = read();
  if (prev && now - prev.lastActiveAt <= SESSION_IDLE_MS) {
    const rec = { ...prev, lastActiveAt: now };
    write(rec);
    return { ...rec, isNew: false };
  }
  const rec: SessionRecord = { id: newSessionId(), lastActiveAt: now, announced: false };
  write(rec);
  return { ...rec, isNew: true };
}

/** session_started를 보냈다고 표시한다 */
export function markSessionAnnounced(id: string): void {
  const rec = read();
  if (rec && rec.id === id) write({ ...rec, announced: true });
}

/** 테스트용: 저장된 세션을 비운다 */
export function resetSessionForTest(): void {
  memoryRecord = null;
  const s = storage();
  try {
    s?.setItem(SESSION_STORAGE_KEY, '');
  } catch {
    // 무시
  }
}

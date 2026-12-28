// REQ-10 AC-3 / EX-03 오프라인 체크인 임시저장. 클라이언트 전용.
// - 네트워크가 끊겨 체크인을 못 보냈으면 기기(IndexedDB)에 담고, 연결되면 보낸다.
// - 좌표는 담지 않는다(REQ-06 AC-5, TD-04). 위치 체크인은 서버가 서명한 locationProof만 담는다.
// - 영수증 사진은 업로드 전이면 Blob으로 담는다(tech_design 1.1: localStorage 대신 IndexedDB).
// - 같은 방문이 두 번 세지지 않게 clientCheckinId를 그대로 다시 보낸다(TD-07, 서버가 replayed 처리).
// - 반영 결과는 바로 S-03을 띄우지 않고 저장해 두었다가 다음 앱 진입 때 보여 준다(WF S-02 EX-03).
import { CHECKIN_METHODS, isOneOf } from '@/domain/constants';
import type { CheckinRequest, CheckinResult, EntryPoint, ReceiptUploadResult } from '@/types/api';
import { apiFetch } from './fetch-api';

export const RECEIPT_UPLOAD_TIMEOUT_MS = 20000;

/** 서버로 아직 못 보낸 체크인 */
export type QueuedCheckin =
  | {
      kind: 'checkin';
      /** 위치·검색·인식된 영수증 체크인. 좌표 필드 없음 */
      request: CheckinRequest;
      queuedAt: string;
      /** 5xx로 실패한 횟수 */
      attempts?: number;
    }
  | {
      kind: 'receipt';
      /** 업로드 전 영수증. 연결되면 업로드 → 인식되면 체크인 */
      clientCheckinId: string;
      image: Blob;
      fileName: string;
      capturedAt: string;
      tapCount: number | null;
      entryPoint: EntryPoint | null;
      queuedAt: string;
      attempts?: number;
    };

/** 반영 뒤 다음 앱 진입 때 보여 줄 결과 */
export type OfflineOutcome =
  | { kind: 'result'; result: CheckinResult }
  /** 연결 뒤 영수증을 읽지 못함 → S-02 EX-05 상태로 이어 간다 */
  | { kind: 'receipt_unreadable'; receiptId: string; entryPoint: EntryPoint | null }
  /** 서버가 거절해 저장하지 못한 건(예: 7일 지난 locationProof). 기록이 말없이 사라지지 않게 알린다 */
  | { kind: 'dropped' };

export type KeyValueStore = {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
};

const QUEUE_KEY = 'dg_offline_checkins';
const OUTCOME_KEY = 'dg_offline_outcomes';

/** IndexedDB(idb-keyval). 못 쓰면 메모리로 대신한다(사생활 보호 모드 등) */
function defaultStore(): KeyValueStore {
  const memory = new Map<string, unknown>();
  const mem: KeyValueStore = {
    async get<T>(key: string) {
      return memory.get(key) as T | undefined;
    },
    async set(key, value) {
      memory.set(key, value);
    },
  };
  if (typeof indexedDB === 'undefined') return mem;
  return {
    async get<T>(key: string) {
      try {
        const idb = await import('idb-keyval');
        return await idb.get<T>(key);
      } catch {
        return mem.get<T>(key);
      }
    },
    async set(key, value) {
      try {
        const idb = await import('idb-keyval');
        await idb.set(key, value);
      } catch {
        await mem.set(key, value);
      }
    },
  };
}

let store: KeyValueStore | null = null;
function getStore(): KeyValueStore {
  if (!store) store = defaultStore();
  return store;
}

/** 테스트용: 저장소 바꾸기 */
export function setOfflineStoreForTest(next: KeyValueStore | null): void {
  store = next;
}

const listeners = new Set<() => void>();
/** 대기 건수가 바뀌면 알린다(S-05 "연결되면 바로 기록할게요" 줄) */
export function subscribeOfflineQueue(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  for (const fn of listeners) fn();
}

async function readQueue(): Promise<QueuedCheckin[]> {
  return (await getStore().get<QueuedCheckin[]>(QUEUE_KEY)) ?? [];
}
async function writeQueue(items: QueuedCheckin[]): Promise<void> {
  await getStore().set(QUEUE_KEY, items);
  notify();
}

/** 좌표가 섞여 들어가지 않게 허용한 필드만 옮겨 담는다(REQ-06 AC-5) */
function sanitizeRequest(r: CheckinRequest): CheckinRequest {
  return {
    clientCheckinId: r.clientCheckinId,
    placeId: r.placeId,
    method: isOneOf(CHECKIN_METHODS, r.method) ? r.method : 'location',
    locationProof: r.locationProof ?? null,
    receiptId: r.receiptId ?? null,
    tapCount: r.tapCount ?? null,
    entryPoint: r.entryPoint ?? null,
    capturedAt: r.capturedAt ?? null,
    wasOffline: true,
  };
}

export async function enqueueCheckin(request: CheckinRequest): Promise<void> {
  const items = await readQueue();
  if (items.some((i) => i.kind === 'checkin' && i.request.clientCheckinId === request.clientCheckinId)) return;
  items.push({ kind: 'checkin', request: sanitizeRequest(request), queuedAt: new Date().toISOString() });
  await writeQueue(items);
}

export async function enqueueReceipt(input: Omit<Extract<QueuedCheckin, { kind: 'receipt' }>, 'kind' | 'queuedAt'>): Promise<void> {
  const items = await readQueue();
  if (items.some((i) => i.kind === 'receipt' && i.clientCheckinId === input.clientCheckinId)) return;
  items.push({ kind: 'receipt', ...input, queuedAt: new Date().toISOString() });
  await writeQueue(items);
}

export async function pendingCount(): Promise<number> {
  return (await readQueue()).length;
}

/** 5xx가 이 횟수만큼 이어지면 더 보내지 않고 'dropped'로 알린다(무한 재시도 방지) */
export const MAX_SERVER_ATTEMPTS = 5;

type SendResult =
  | OfflineOutcome
  /** network: 연결 없음 → 큐에 남기고 멈춤 / server: 5xx → 시도 횟수를 올려 남기고 멈춤 / dropped: 4xx 거절 */
  | 'network'
  | 'server'
  | 'dropped'
  /** 영수증 업로드는 끝났고 체크인만 남음 → 같은 자리에 체크인 항목으로 바꿔 둔다(영수증을 두 번 올리지 않게) */
  | { kind: 'converted'; next: QueuedCheckin };

function failureOf(kind: 'network' | 'server' | 'client'): 'network' | 'server' | 'dropped' {
  return kind === 'client' ? 'dropped' : kind;
}

async function sendCheckin(request: CheckinRequest, queuedAt: string): Promise<SendResult> {
  // D-15-b: 방문 시각은 서버 수신 시각. capturedAt은 큐에 담은 시각을 참고값으로만 보낸다
  const body: CheckinRequest = { ...request, capturedAt: request.capturedAt ?? queuedAt, wasOffline: true };
  const r = await apiFetch<CheckinResult>('/api/checkins', { method: 'POST', body });
  if (r.ok) return { kind: 'result', result: r.data };
  return failureOf(r.kind);
}

/** 한 건 보내기 */
async function sendOne(item: QueuedCheckin): Promise<SendResult> {
  if (item.kind === 'checkin') return sendCheckin(item.request, item.queuedAt);
  const form = new FormData();
  form.append('image', item.image, item.fileName);
  form.append('capturedAt', item.capturedAt);
  const up = await apiFetch<ReceiptUploadResult>('/api/receipts', {
    method: 'POST',
    body: form,
    timeoutMs: RECEIPT_UPLOAD_TIMEOUT_MS,
  });
  if (!up.ok) return failureOf(up.kind);
  if (up.data.status !== 'recognized' || !up.data.place) {
    return { kind: 'receipt_unreadable', receiptId: up.data.receiptId, entryPoint: item.entryPoint };
  }
  const request: CheckinRequest = {
    clientCheckinId: item.clientCheckinId,
    placeId: up.data.place.placeId,
    method: 'receipt',
    locationProof: null,
    receiptId: up.data.receiptId,
    tapCount: item.tapCount,
    entryPoint: item.entryPoint,
    wasOffline: true,
  };
  const r = await sendCheckin(request, item.queuedAt);
  if (r === 'network' || r === 'server') {
    return { kind: 'converted', next: { kind: 'checkin', request, queuedAt: item.queuedAt, attempts: item.attempts } };
  }
  return r;
}

let flushing: Promise<number> | null = null;

/**
 * 큐를 앞에서부터 보낸다. 네트워크 실패면 남은 건을 그대로 두고 멈춘다.
 * 4xx로 거절된 건(예: 7일 지난 locationProof)은 다시 보내도 같으므로 큐에서 빼고 'dropped'로 남겨 다음 진입 때 알린다.
 * 5xx는 큐에 남기고 멈춘다. MAX_SERVER_ATTEMPTS번 이어지면 'dropped'로 알린다.
 * 반영 결과는 다음 앱 진입 때 takeOfflineOutcomes()로 꺼낸다. 돌려주는 값은 보낸 건수.
 */
export function flushOfflineQueue(): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    try {
      let items = await readQueue();
      while (items.length > 0) {
        const head = items[0];
        const outcome = await sendOne(head);
        if (outcome === 'network') break;
        if (typeof outcome === 'object' && outcome.kind === 'converted') {
          items = [outcome.next, ...items.slice(1)];
          await writeQueue(items);
          break;
        }
        let final: OfflineOutcome;
        if (outcome === 'server') {
          // 5xx는 지우지 않는다. 상한에 닿기 전까지 남겨 두고 이번 전송은 멈춘다(QA M1-FE-1)
          const attempts = (head.attempts ?? 0) + 1;
          if (attempts < MAX_SERVER_ATTEMPTS) {
            items = [{ ...head, attempts }, ...items.slice(1)];
            await writeQueue(items);
            break;
          }
          final = { kind: 'dropped' };
        } else {
          final = outcome === 'dropped' ? { kind: 'dropped' } : outcome;
        }
        const saved = (await getStore().get<OfflineOutcome[]>(OUTCOME_KEY)) ?? [];
        await getStore().set(OUTCOME_KEY, [...saved, final]);
        sent += 1;
        items = items.slice(1);
        await writeQueue(items);
      }
    } finally {
      flushing = null;
    }
    return sent;
  })();
  return flushing;
}

/** 반영된 결과를 꺼내고 비운다(앱 진입 때 S-03을 띄우는 데 쓴다) */
export async function takeOfflineOutcomes(): Promise<OfflineOutcome[]> {
  const saved = (await getStore().get<OfflineOutcome[]>(OUTCOME_KEY)) ?? [];
  if (saved.length > 0) await getStore().set(OUTCOME_KEY, []);
  return saved;
}

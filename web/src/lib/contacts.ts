// REQ-03 AC-3 연락처 친구 후보(Q-01). 클라이언트 전용.
// 웹 Contact Picker API를 지원하는 브라우저에서만 쓴다. 미지원·거부는 화면이 EX-12(초대 링크 안내)로 처리한다.
// 원문 번호는 서버로 보내지 않는다: E.164로 바꾼 뒤 SHA-256(솔트 + E.164) 소문자 hex만 보낸다.
import { CONTACT_MATCH_MAX } from '@/domain/constants';
import { normalizePhoneE164 } from '@/domain/contacts';

type ContactsManager = {
  select: (props: string[], opts?: { multiple?: boolean }) => Promise<Array<{ tel?: string[] }>>;
};

function contactsManager(): ContactsManager | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return nav.contacts && typeof nav.contacts.select === 'function' ? nav.contacts : null;
}

/** Contact Picker 지원 여부(Q-01: 지원 브라우저에서만 `[ 연락처에서 찾기 ]`를 보인다) */
export function isContactPickerSupported(): boolean {
  return contactsManager() !== null;
}

export type PickOutcome =
  | { status: 'ok'; phones: string[] }
  /** unsupported: API 없음 / denied: 권한 거부·오류 / cancelled: 아무것도 고르지 않음 */
  | { status: 'unsupported' | 'denied' | 'cancelled' };

/** 연락처를 고르게 하고 E.164 번호 목록(중복 제거, 최대 500개)을 돌려준다 */
export async function pickContactPhones(): Promise<PickOutcome> {
  const mgr = contactsManager();
  if (!mgr) return { status: 'unsupported' };
  let picked: Array<{ tel?: string[] }>;
  try {
    picked = await mgr.select(['tel'], { multiple: true });
  } catch {
    return { status: 'denied' };
  }
  const phones = new Set<string>();
  for (const c of picked ?? []) {
    for (const t of c.tel ?? []) {
      const e164 = normalizePhoneE164(t);
      if (e164) phones.add(e164);
    }
  }
  if (phones.size === 0) return { status: 'cancelled' };
  return { status: 'ok', phones: Array.from(phones).slice(0, CONTACT_MATCH_MAX) };
}

export function contactHashSalt(): string {
  return process.env.NEXT_PUBLIC_CONTACT_HASH_SALT ?? 'dasigam-dev-salt';
}

/** SHA-256(솔트 + E.164) → 소문자 hex 64자. 서버 src/server/phone-hash.ts와 같은 값 */
export async function hashPhone(e164: string, salt = contactHashSalt()): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}${e164}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPhones(phones: string[]): Promise<string[]> {
  return Promise.all(phones.map((p) => hashPhone(p)));
}

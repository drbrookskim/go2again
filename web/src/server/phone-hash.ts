// REQ-03 AC-3: 연락처 매칭용 해시. SHA-256(솔트 + E.164). 원문 번호는 저장하지 않는다.
// 솔트는 브라우저(src/lib/contacts.ts)와 같은 NEXT_PUBLIC_CONTACT_HASH_SALT를 쓴다.
import { createHash } from 'node:crypto';

export function contactHashSalt(): string {
  return process.env.NEXT_PUBLIC_CONTACT_HASH_SALT ?? process.env.CONTACT_HASH_SALT ?? 'dasigam-dev-salt';
}

export function hashPhone(e164: string, salt = contactHashSalt()): string {
  return createHash('sha256').update(`${salt}${e164}`).digest('hex');
}

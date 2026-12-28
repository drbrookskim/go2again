// REQ-03 AC-3 연락처 매칭 보조(순수 함수, 서버·브라우저 공용).
// 해시는 SHA-256(CONTACT_HASH_SALT + E.164). 브라우저는 WebCrypto로, 서버는 node:crypto로 같은 값을 만든다.

/** 한국 휴대전화 번호를 E.164(+82…)로. 이미 +로 시작하면 숫자만 남긴다. 판단할 수 없으면 null */
export function normalizePhoneE164(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return null;
  if (trimmed.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.startsWith('82') && digits.length >= 11) return `+${digits}`;
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 11) return `+82${digits.slice(1)}`;
  return null;
}

export const PHONE_HASH_RE = /^[0-9a-f]{64}$/;

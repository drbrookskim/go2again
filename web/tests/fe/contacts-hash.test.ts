// REQ-03 AC-3 연락처 해시: 브라우저(WebCrypto)와 서버(node:crypto) 값이 같아야 시드 사용자와 매칭된다
import { afterEach, describe, expect, test, vi } from 'vitest';
import { hashPhone, isContactPickerSupported, pickContactPhones } from '@/lib/contacts';
import { hashPhone as serverHashPhone } from '@/server/phone-hash';
import { normalizePhoneE164 } from '@/domain/contacts';

afterEach(() => vi.unstubAllGlobals());

describe('연락처 해시', () => {
  test('REQ-03 AC-3: 브라우저 해시 = 서버 해시(시드 민수 010-1111-0001)', async () => {
    const e164 = normalizePhoneE164('010-1111-0001')!;
    expect(e164).toBe('+821011110001');
    const h = await hashPhone(e164, 'dasigam-dev-salt');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(serverHashPhone(e164, 'dasigam-dev-salt'));
  });

  test('Q-01: Contact Picker가 없으면 unsupported(EX-12)', async () => {
    vi.stubGlobal('navigator', {});
    expect(isContactPickerSupported()).toBe(false);
    expect(await pickContactPhones()).toEqual({ status: 'unsupported' });
  });

  test('REQ-03 AC-3: 고른 번호는 E.164로 바꾸고 중복을 뺀다, 거부는 denied', async () => {
    const select = vi.fn(async () => [{ tel: ['010-1111-0001', '+82 10-1111-0001'] }, { tel: ['01011110002'] }, {}]);
    vi.stubGlobal('navigator', { contacts: { select } });
    expect(await pickContactPhones()).toEqual({ status: 'ok', phones: ['+821011110001', '+821011110002'] });
    expect(select).toHaveBeenCalledWith(['tel'], { multiple: true });
    vi.stubGlobal('navigator', { contacts: { select: vi.fn(() => Promise.reject(new Error('denied'))) } });
    expect(await pickContactPhones()).toEqual({ status: 'denied' });
  });
});

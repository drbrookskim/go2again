// dg_ref 쿠키(TD-10): 미들웨어가 /invite/{code}·/m/{handle} 진입 때 기록하는 값
import { describe, expect, test } from 'vitest';
import { parseRefCookie, refFromUrl } from '@/lib/ref-cookie';
import { normalizePhoneE164 } from '@/domain/contacts';

describe('dg_ref 쿠키', () => {
  test('REQ-05 AC-3: 공유 링크 진입은 ref=share와 utm을 그대로 담는다', () => {
    const sp = new URLSearchParams('utm_source=share&utm_medium=link&utm_campaign=sl_7d2p&ref=h_j7e2u');
    const v = refFromUrl('/m/h_j7e2u', sp);
    expect(v).toEqual({ ref: 'share', handle: 'h_j7e2u', utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_7d2p' });
    expect(parseRefCookie(JSON.stringify(v))).toEqual(v);
  });

  test('REQ-03 AC-1: 초대 링크 진입은 ref=invite와 코드', () => {
    expect(refFromUrl('/invite/iv_k3m9', new URLSearchParams())).toEqual({
      ref: 'invite',
      code: 'iv_k3m9',
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
    });
  });

  test('M2: 그 밖의 경로·잘못된 값은 무시', () => {
    for (const p of ['/', '/m', '/m/a/b', '/invite/', '/invite/<script>', '/welcome']) {
      expect(refFromUrl(p, new URLSearchParams())).toBeNull();
    }
    for (const raw of [null, '', 'x', '{"ref":"organic"}', '{"ref":"share","handle":"a b"}', '{"ref":"invite"}']) {
      expect(parseRefCookie(raw)).toBeNull();
    }
  });

  test('REQ-03 AC-3: 한국 휴대전화 번호를 E.164로', () => {
    expect(normalizePhoneE164('010-1111-0001')).toBe('+821011110001');
    expect(normalizePhoneE164('+82 10-1111-0001')).toBe('+821011110001');
    expect(normalizePhoneE164('821011110001')).toBe('+821011110001');
    expect(normalizePhoneE164('abc')).toBeNull();
  });
});

describe('dg_ref 귀속 규칙(O-M2-2)', () => {
  const invite = { ref: 'invite' as const, code: 'iv_k3m9', utm_source: null, utm_medium: null, utm_campaign: null };
  const share = { ref: 'share' as const, handle: 'h_j7e2u', utm_source: 'share', utm_medium: 'link', utm_campaign: 'sl_1' };
  const share2 = { ...share, handle: 'h_d5y3n' };
  const invite2 = { ...invite, code: 'iv_me001' };

  test('REQ-05 AC-3 O-M2-2: invite dg_ref는 이후 share 진입으로 덮이지 않는다', async () => {
    const { shouldWriteRef } = await import('@/lib/ref-cookie');
    expect(shouldWriteRef(invite, share)).toBe(false);
  });

  test('O-M2-2: share는 share로, invite는 새 invite로 덮는다. 없으면 쓴다', async () => {
    const { shouldWriteRef } = await import('@/lib/ref-cookie');
    expect(shouldWriteRef(share, share2)).toBe(true);
    expect(shouldWriteRef(share, invite)).toBe(true);
    expect(shouldWriteRef(invite, invite2)).toBe(true);
    expect(shouldWriteRef(null, share)).toBe(true);
  });
});

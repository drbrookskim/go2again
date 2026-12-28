// @vitest-environment jsdom
// 링크 보내기(리더 기본값 3): 공유 시트 → 클립보드 복사 → 화면에 링크 표시
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  buildSocialShareUrl,
  LINK_COPIED_TOAST,
  shareOrCopy,
  shareToKakao,
} from '@/lib/share';

afterEach(() => vi.unstubAllGlobals());

const URL_ = 'http://localhost:3000/invite/iv_me001';

describe('shareOrCopy', () => {
  test('REQ-03 AC-1: 공유 시트가 있으면 그걸로 보낸다', async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { share });
    expect(await shareOrCopy(URL_)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ url: URL_ });
  });

  test('REQ-03: 사용자가 시트를 닫으면 cancelled(복사하지 않음)', async () => {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', {
      share: vi.fn(() => Promise.reject(new DOMException('x', 'AbortError'))),
      clipboard: { writeText },
    });
    expect(await shareOrCopy(URL_)).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  test('REQ-03: 공유 시트가 없으면 클립보드 복사, 토스트 문구는 "링크를 복사했어요"', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await shareOrCopy(URL_)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(URL_);
    expect(LINK_COPIED_TOAST).toBe('링크를 복사했어요');
  });

  test('REQ-03: 복사도 실패하면 manual(화면이 링크 입력칸을 보여 준다)', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(() => Promise.reject(new Error('denied'))) } });
    expect(await shareOrCopy(URL_)).toBe('manual');
  });
});

describe('SNS 초대 공유 (카톡 · 스레드 · X)', () => {
  test('스레드·X 공유 인텐트 URL을 올바르게 생성한다', () => {
    const xUrl = buildSocialShareUrl('x', URL_, '같이 맛집 공유해요');
    expect(xUrl).toContain('https://twitter.com/intent/tweet?');
    expect(xUrl).toContain(encodeURIComponent(URL_));

    const threadsUrl = buildSocialShareUrl('threads', URL_, '같이 맛집 공유해요');
    expect(threadsUrl).toContain('https://www.threads.net/intent/post?');
    expect(threadsUrl).toContain(encodeURIComponent(URL_));
  });

  test('카카오톡 공유는 공유 시트가 없으면 문구+링크를 클립보드에 복사한다', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await shareToKakao(URL_, '같이 맛집 공유해요')).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(`같이 맛집 공유해요\n${URL_}`);
  });
});

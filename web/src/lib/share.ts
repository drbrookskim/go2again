// 링크 보내기 공통(REQ-03 초대 링크, REQ-05 내 맛집 지도 링크). 클라이언트 전용.
// OS 공유 시트(navigator.share)를 먼저 쓰고, 없으면 클립보드 복사(토스트 "링크를 복사했어요"),
// 복사도 실패하면 화면이 링크를 선택 가능한 입력칸으로 보여 준다(리더 기본값 3, 2026-11-22).

export const LINK_COPIED_TOAST = '링크를 복사했어요';
export const KAKAO_COPIED_TOAST = '초대 문구와 링크를 복사했어요. 카카오톡에 붙여넣기해 주세요';
export const DEFAULT_INVITE_MESSAGE = '우리끼리 진짜 맛있었던 맛집만 모아 공유해요 · Go2Again';

export type SocialShareTarget = 'kakao' | 'threads' | 'x';

/** shared: 공유 시트로 보냄 / cancelled: 사용자가 시트를 닫음 / copied: 클립보드 복사 / manual: 화면에 링크를 보여 줘야 함 */
export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'manual';

export function buildSocialShareUrl(
  target: Exclude<SocialShareTarget, 'kakao'>,
  url: string,
  text = DEFAULT_INVITE_MESSAGE,
): string {
  if (target === 'x') {
    return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  }
  return `https://www.threads.net/intent/post?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

/** 카카오톡 공유: 모바일 OS 공유 시트 우선, 미지원 환경(PC 등)에서는 문구+링크 복사 */
export async function shareToKakao(
  url: string,
  text = DEFAULT_INVITE_MESSAGE,
): Promise<ShareOutcome> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const payload = `${text}\n${url}`;
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share({ title: 'Go2Again 초대', text, url });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(payload);
      return 'copied';
    } catch {
      // 복사 실패 → manual
    }
  }
  return 'manual';
}

export async function shareOrCopy(url: string, title?: string): Promise<ShareOutcome> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.share === 'function') {
    try {
      await nav.share(title ? { url, title } : { url });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // 그 밖의 실패(권한·미지원 데이터)는 복사로 넘어간다
    }
  }
  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(url);
      return 'copied';
    } catch {
      // 복사 실패 → manual
    }
  }
  return 'manual';
}

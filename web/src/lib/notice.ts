// 서버 리디렉트가 남기는 알림 코드(?notice=). 서버·클라이언트 공용 순수 모듈('use client' 없음, QA M2-FE-2).
export const NOTICE_PARAM = 'notice';

/** 알림 코드 → 문구(리더 결정 2026-11-22) */
export const NOTICES = {
  invite_not_found: '초대 링크를 찾을 수 없어요',
} as const;
export type NoticeCode = keyof typeof NOTICES;

export function noticeHref(path: string, code: NoticeCode): string {
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}${NOTICE_PARAM}=${code}`;
}

export function noticeMessage(code: string | null): string | null {
  return code && Object.prototype.hasOwnProperty.call(NOTICES, code) ? NOTICES[code as NoticeCode] : null;
}

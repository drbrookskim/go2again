'use client';
// 서버 리디렉트가 남긴 알림(?notice=코드)을 한 번 토스트로 보여 주고 주소에서 지운다.
// 서버 컴포넌트는 토스트를 띄울 수 없어서 쓴다. 루트 레이아웃(ToastProvider 안)에 있어 어느 화면에서나 동작한다.
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { NOTICE_PARAM, noticeMessage } from '@/lib/notice';
import { useToast } from './ToastProvider';

export function NoticeToast() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const code = params.get(NOTICE_PARAM);

  useEffect(() => {
    const message = noticeMessage(code);
    if (!message) return;
    showToast(message);
    const rest = new URLSearchParams(params.toString());
    rest.delete(NOTICE_PARAM);
    const q = rest.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [code, params, pathname, router, showToast]);

  return null;
}

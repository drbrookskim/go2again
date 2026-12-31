'use client';
// (app) 화면 공통 틀(모바일 전용 · IBM Carbon $spacing-01~$spacing-13 토큰 & sm 4컬럼 2x Grid).
// 하단 탭(WF 0-1), 공통 CTA(WF 0-2), 체크인 시트 상태, session_started(platform=app) 1회(TD-17).
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { CheckinCta } from '@/components/CheckinCta';
import { CheckinProvider, useCheckin } from '@/components/checkin/CheckinProvider';
import { BottomTabs } from '@/components/layout/BottomTabs';
import { activeTabFor, ctaEntryPointFor, showTabsFor } from '@/lib/app-chrome';
import { startSession } from '@/lib/track-client';

export function AppShell({ children, showCta = true }: { children: React.ReactNode; showCta?: boolean }) {
  const pathname = usePathname() ?? '/';
  const tabs = showTabsFor(pathname);
  const entryPoint = tabs && showCta ? ctaEntryPointFor(pathname) : null;

  useEffect(() => {
    startSession('app');
  }, []);

  // 하단 고정 요소(탭 $spacing-10=64px, CTA $spacing-09=48px + 하단 여백 $spacing-05=16px) 확보
  const bottomPad = entryPoint
    ? 'pb-[calc(var(--spacing-13)+var(--bottom-safe))]'
    : tabs
      ? 'pb-[calc(var(--spacing-11)+var(--bottom-safe))]'
      : 'pb-[max(var(--spacing-05),var(--bottom-safe))]';
  const active = activeTabFor(pathname);

  return (
    <CheckinProvider>
      <CloseCheckinOnNavigate pathname={pathname} />
      <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-canvas text-ink sm:border-x sm:border-line/50">
        <main
          className={`min-w-0 flex-1 ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] ${bottomPad}`}
        >
          {children}
        </main>
        {entryPoint ? <CheckinCta entryPoint={entryPoint} /> : null}
        {tabs ? <BottomTabs active={active} /> : null}
      </div>
    </CheckinProvider>
  );
}

/** 화면을 옮기면 열려 있던 체크인 시트를 닫는다(QA m-5: 열림 상태가 레이아웃에 남지 않게) */
function CloseCheckinOnNavigate({ pathname }: { pathname: string }) {
  const { closeCheckin } = useCheckin();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    closeCheckin();
  }, [pathname, closeCheckin]);
  return null;
}

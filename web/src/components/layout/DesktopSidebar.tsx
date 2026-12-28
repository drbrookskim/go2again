'use client';
// 데스크탑(md 이상) 좌측 사이드바 배경, 브랜드 로고, 테마 토글.
// 실제 내비게이션(BottomTabs)과 CTA(CheckinCta)는 단일 DOM 노드로 유지한 채 CSS로 이 영역 위에 배치된다.
import Link from 'next/link';
import { BrandMark } from '@/components/ui/BrandMark';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function DesktopBrandHeader() {
  return (
    <aside className="hidden border-e border-line bg-surface lg:fixed lg:inset-y-0 lg:start-0 lg:z-20 lg:flex lg:w-60 lg:flex-col lg:justify-between lg:px-4 lg:py-6">
      <p className="px-2">
        <Link
          href="/"
          aria-label="Go2Again 메인으로 이동"
          className="inline-flex rounded-lg transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        >
          <BrandMark compact />
        </Link>
      </p>
      <div className="px-2 pb-16">
        <ThemeToggle />
      </div>
    </aside>
  );
}

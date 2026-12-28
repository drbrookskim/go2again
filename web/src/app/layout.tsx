import type { Metadata, Viewport } from 'next';
import { Noto_Sans_KR } from 'next/font/google';
import { Suspense } from 'react';
import { NoticeToast } from '@/components/feedback/NoticeToast';
import { ToastProvider } from '@/components/feedback/ToastProvider';
import './globals.css';

// 영문 폰트(Instrument Sans) 및 모노스페이스(JetBrains Mono). 한글은 Paperlogy(@font-face).
const DISPLAY_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap';

const notoSansKr = Noto_Sans_KR({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-sans-kr',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Go2Again 고고맛집',
  description: 'Go once. Love it. Go again. 별 다섯 개보다, 친구가 세 번 간 집.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('g2a_theme');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);}}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={notoSansKr.variable} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={DISPLAY_FONTS_HREF} />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased bg-canvas text-ink font-sans">
        {/* 토스트는 루트에 둔다: 온보딩 → (app) 화면처럼 레이아웃이 바뀌어도 토스트가 이어진다 */}
        <ToastProvider>
          <div className="mx-auto min-h-dvh w-full">{children}</div>
          <Suspense fallback={null}>
            <NoticeToast />
          </Suspense>
        </ToastProvider>
      </body>
    </html>
  );
}

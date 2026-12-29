// S-10
// REQ-05 서비스 소개(앱 첫 실행, 온보딩 첫 화면, S-07 `[ 다시감 시작하기 ]`, 초대 링크 비회원 진입). 하단 탭 없음.
// 가입 단계에서 위치·연락처 권한을 요청하지 않는다(REQ-06 AC-4). [ 시작하기 ] → dev 로그인 또는 온보딩 다음 단계.
// 모바일 단독(max-w-[480px]) · IBM Carbon 토큰($spacing-01~$spacing-13) & 반경 토큰 통일.
import Link from 'next/link';
import { LinkButton } from '@/components/ui/Button';
import { BrandMark } from '@/components/ui/BrandMark';
import { SketchCamera, SketchRepeat, SketchShare } from '@/components/ui/SketchIcons';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { UserAccountBadge } from '@/components/ui/UserAccountBadge';
import { HowItWorksInteractive } from './HowItWorksInteractive';
import * as T from '@/components/friends/copy';

export function safeWelcomeNext(raw: unknown): string | null {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;
}

const FEATURES = [
  { icon: SketchCamera, label: '리뷰 0자', body: '3초 영수증·위치 체크인' },
  { icon: SketchRepeat, label: '단골 자동 승격', body: '2번 이상 간 곳만 공유한 내 맛집' },
  { icon: SketchShare, label: '링크 공유', body: '앱 없는 친구에게도 바로' },
];

export function WelcomeScreen({
  next = null,
  isLoggedIn = false,
  userName = null,
  userImage = null,
  ctaHref,
  ctaLabel = T.START,
}: {
  next?: string | null;
  isLoggedIn?: boolean;
  userName?: string | null;
  userImage?: string | null;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  const defaultHref = isLoggedIn ? (next ?? '/home') : next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  const href = ctaHref ?? defaultHref;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col overflow-x-clip bg-canvas text-ink sm:border-x sm:border-line/50">
      <div aria-hidden="true" className="diner-glow pointer-events-none absolute inset-0 opacity-70" />

      <header className="sticky top-0 z-20 w-full border-b border-line/60 bg-canvas/90 pt-[env(safe-area-inset-top)] ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] backdrop-blur-md">
        <div className="flex w-full items-center justify-between gap-[var(--spacing-03)] px-[var(--spacing-05)] py-[var(--spacing-04)]">
          <Link
            href="/"
            aria-label="Go2Again 메인으로 이동"
            className="inline-flex shrink-0 cursor-pointer rounded-[var(--radius-control)] transition hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          >
            <BrandMark compact />
          </Link>
          <nav aria-label="서비스 소개 메뉴" className="flex shrink-0 items-center gap-[var(--spacing-03)]">
            <a
              href="#how"
              aria-label="어떻게 쓰나요"
              title="어떻게 쓰나요"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink-muted transition hover:border-brand/60 hover:bg-surface-2 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.6 9.3a2.5 2.5 0 0 1 4.9.8c0 1.7-2.5 2.1-2.5 3.6" />
                <path d="M12 17.2h.01" />
              </svg>
            </a>
            <ThemeToggle compact />
            {isLoggedIn ? (
              <UserAccountBadge name={userName} image={userImage} />
            ) : (
              <Link
                href={href}
                aria-label="로그인"
                title="로그인"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-brand/60 hover:bg-surface-2 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M10.5 4.4H6.6c-.9 0-1.6.7-1.6 1.6v12c0 .9.7 1.6 1.6 1.6h3.9" />
                  <path d="M14.5 12H5.5" />
                  <path d="M11.6 8.6 15 12l-3.4 3.4" />
                </svg>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <section className="relative z-10 flex flex-1 flex-col gap-[var(--spacing-05)] px-[var(--spacing-05)] pb-[var(--spacing-06)] pt-[var(--spacing-04)]">
        <div className="flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)]">
          <p className="flex items-center gap-[var(--spacing-03)] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            <span aria-hidden="true" className="amber-dot inline-block h-[var(--spacing-03)] w-[var(--spacing-03)] shrink-0 rounded-full bg-brand" />
            <span className="truncate">SHARED FOOD NETWORK</span>
          </p>
          <h1 className="text-[1.75rem] font-bold leading-[1.25] tracking-[-0.02em] text-ink">
            <span className="block">내 맛집이 친구와 만나</span>
            <span className="block">
              <em className="font-serif italic text-brand">공동 맛집</em>이 되는 곳.
            </span>
          </h1>
          <p className="text-sm font-medium leading-[1.5] text-ink-muted">
            맛있으면 태깅 한 번, 지인에게 공유 한 번. 친구도 태깅하면 우리 네트워크의 공동 맛집으로 승화돼요.
          </p>
          <div className="flex flex-col gap-[var(--spacing-03)] pt-[var(--spacing-02)]">
            <LinkButton href={href} variant="primary" className="min-h-[var(--spacing-09)] w-full text-base font-bold leading-[1.25]">
              {ctaLabel}
            </LinkButton>
            <a
              href="#how"
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2/70 px-[var(--spacing-05)] text-sm font-semibold leading-[1.25] text-ink transition hover:border-brand/50 hover:bg-surface-2 hover:text-brand active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              직접 체험해 보기 ↓
            </a>
          </div>
          <p className="text-[12px] font-medium leading-[1.4] text-ink-muted">
            위치·길찾기는 네이버·카카오·구글 지도 앱을 그대로 연결해 씁니다.
          </p>
        </div>

        {/* 주요 특징 (Carbon 행 기준선 정렬 + 내부 구분선) */}
        <ul className="divide-y divide-line/60 rounded-[var(--radius-panel)] border border-line bg-surface px-[var(--spacing-05)] py-[var(--spacing-02)]">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <li key={f.label} className="flex items-center gap-[var(--spacing-04)] py-[var(--spacing-03)]">
                <span className="flex h-[var(--spacing-07)] w-[var(--spacing-07)] shrink-0 items-center justify-center rounded-[var(--radius-nested)] bg-surface-2 text-brand">
                  <Icon size={16} />
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold leading-[1.3] text-ink">{f.label}</span>
                  <span className="mt-[var(--spacing-01)] block text-[12px] font-medium leading-[1.35] text-ink-muted">
                    {f.body}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        {/* 공동 맛집 승화 프리뷰 (단일 초점 유지: 강조 배지 톤 완화) */}
        <div aria-hidden="true" className="rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)]">
          <div className="flex items-center justify-between gap-[var(--spacing-03)] border-b border-line/60 pb-[var(--spacing-04)]">
            <div className="flex min-w-0 items-center gap-[var(--spacing-03)]">
              <span className="amber-dot inline-block h-[var(--spacing-03)] w-[var(--spacing-03)] shrink-0 rounded-full bg-brand" />
              <span className="truncate font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
                LIVE NETWORK
              </span>
            </div>
            <span className="shrink-0 rounded-[var(--radius-nested)] border border-line bg-surface-2 px-[var(--spacing-03)] py-[var(--spacing-01)] text-[11px] font-semibold text-ink-muted">
              공동 허브 승격
            </span>
          </div>

          <div className="mt-[var(--spacing-04)] space-y-[var(--spacing-03)]">
            <div className="flex items-center justify-between gap-[var(--spacing-03)] rounded-[var(--radius-nested)] border border-line bg-surface-2/50 px-[var(--spacing-04)] py-[var(--spacing-03)]">
              <div className="min-w-0">
                <p className="text-sm font-bold leading-[1.3] text-ink">성수 골목국수</p>
                <p className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.35] text-ink-muted">
                  나 · 민수 · 지은 <b className="font-bold text-brand">3명 인정</b> · #해장
                </p>
              </div>
              <span className="shrink-0 rounded-[var(--radius-nested)] bg-brand-soft px-[var(--spacing-03)] py-[var(--spacing-01)] text-[11px] font-bold text-brand">
                공동 허브
              </span>
            </div>

            <div className="flex items-center justify-between gap-[var(--spacing-03)] rounded-[var(--radius-nested)] border border-line bg-surface-2/50 px-[var(--spacing-04)] py-[var(--spacing-03)]">
              <div className="min-w-0">
                <p className="text-sm font-bold leading-[1.3] text-ink">수원 진미갈비</p>
                <p className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.35] text-ink-muted">
                  나 · 태호 <b className="font-bold text-accent">2명 인정</b> · #회식
                </p>
              </div>
              <span className="shrink-0 rounded-[var(--radius-nested)] bg-accent/15 px-[var(--spacing-03)] py-[var(--spacing-01)] text-[11px] font-bold text-accent">
                공동 맛집
              </span>
            </div>
          </div>
        </div>
      </section>

      <section
        id="how"
        className="relative z-10 px-[var(--spacing-05)] pb-[calc(var(--spacing-08)+env(safe-area-inset-bottom))]"
      >
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-04)]">
          <HowItWorksInteractive ctaHref={href} />
        </div>
      </section>
    </div>
  );
}

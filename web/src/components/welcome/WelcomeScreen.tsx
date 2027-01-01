// 홈(/) · 서비스 소개(/welcome, /onboarding) 화면.
// 현재 앱의 5탭 구조(홈 · MY · 북마크 · 친구 · 설정)와 실제 기능(장소별 공유 범위 · 한줄 메모 · 공개 맛집 골라보기 · 외부 지도 앱 연동)에 맞춰 구성한다.
// 모바일 단독(max-w-[480px]) · IBM Carbon 토큰($spacing-01~$spacing-13) & 반경 토큰 통일.
import Link from 'next/link';
import { BottomTabs } from '@/components/layout/BottomTabs';
import { Avatar } from '@/components/ui/Avatar';
import { LinkButton } from '@/components/ui/Button';
import { BrandMark } from '@/components/ui/BrandMark';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import {
  SketchArrowRight,
  SketchBookmark,
  SketchFriends,
  SketchLog,
  SketchLogin,
  SketchPin,
  SketchUser,
} from '@/components/ui/SketchIcons';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { UserAccountBadge } from '@/components/ui/UserAccountBadge';
import * as T from '@/components/friends/copy';
import type { HomeOverviewData } from '@/server/services/home-overview';
import type { Visibility } from '@/types/api';
import { HomeDemoDisclosure } from './HomeDemoDisclosure';

export function safeWelcomeNext(raw: unknown): string | null {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') ? raw : null;
}

const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: '나만 보기',
  friends: '친구 공개',
  link: '전체공개',
};

const MENU_SHORTCUTS = [
  {
    href: '/home',
    title: 'MY',
    desc: '내 등록 맛집 · 리스트/박스',
    icon: SketchBookmark,
    accent: true,
  },
  {
    href: '/records',
    title: '북마크',
    desc: '다녀왔어요 · 방문예정 · 컬렉션',
    icon: SketchLog,
    accent: false,
  },
  {
    href: '/friends',
    title: '친구',
    desc: '맞팔 친구 맛집 · 초대 링크',
    icon: SketchFriends,
    accent: false,
  },
  {
    href: '/me',
    title: '설정',
    desc: '지도 앱 · 맛집 지도 링크',
    icon: SketchUser,
    accent: false,
  },
] as const;

const WORKFLOW_STEPS = [
  {
    no: '01',
    title: '북마크에서 다녀왔어요 · 방문예정',
    body: '카카오 장소 검색으로 다녀온 곳을 기록하고, 공개 맛집에서 골라보기로 가고 싶은 곳을 방문예정에 담아요.',
  },
  {
    no: '02',
    title: 'MY에서 개별 공유 범위와 한눈에 정리',
    body: '리스트·박스 뷰로 내 맛집을 모아 보고, 장소마다 나만 보기·친구 공개·전체공개를 자유롭게 설정해요.',
  },
  {
    no: '03',
    title: '친구와 한줄 메모 · 지도 앱 바로 길찾기',
    body: '맞팔 친구가 공유한 맛집에 한줄 메모를 더하고, 네이버·카카오·구글 지도 앱으로 바로 이동해요.',
  },
] as const;

function shortPlaceTitle(name: string): string {
  const stripped = name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return stripped || name.trim();
}

export function WelcomeScreen({
  next = null,
  isLoggedIn = false,
  userName = null,
  userImage = null,
  overview = null,
  ctaHref,
  ctaLabel = T.START,
  showBottomNav = true,
}: {
  next?: string | null;
  isLoggedIn?: boolean;
  userName?: string | null;
  userImage?: string | null;
  overview?: HomeOverviewData | null;
  ctaHref?: string;
  ctaLabel?: string;
  showBottomNav?: boolean;
}) {
  const defaultHref = isLoggedIn ? (next ?? '/home') : next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  const href = ctaHref ?? defaultHref;
  const trimmedName = userName?.trim() || null;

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
          <nav aria-label="홈 상단 메뉴" className="flex shrink-0 items-center gap-[var(--spacing-03)]">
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
                <SketchLogin size={18} />
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main
        className={`relative z-10 flex flex-1 flex-col gap-[var(--spacing-05)] px-[var(--spacing-05)] pt-[var(--spacing-04)] ${
          showBottomNav
            ? 'pb-[calc(var(--spacing-10)+var(--spacing-06)+var(--bottom-safe))]'
            : 'pb-[calc(var(--spacing-08)+var(--bottom-safe))]'
        }`}
      >
        {/* 1. 상단 히어로 카드 */}
        <section className="soft-card relative overflow-hidden rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
          <div
            aria-hidden="true"
            className="diner-glow pointer-events-none absolute inset-0 opacity-60"
          />
          <div className="relative flex flex-col gap-[var(--spacing-04)]">
            <p className="flex items-center gap-[var(--spacing-03)] font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
              <span aria-hidden="true" className="amber-dot inline-block h-[var(--spacing-03)] w-[var(--spacing-03)] shrink-0 rounded-full bg-brand" />
              <span className="truncate">GO2AGAIN · 고고맛집</span>
            </p>

            {isLoggedIn && showBottomNav ? (
              <>
                <div className="space-y-[var(--spacing-02)]">
                  <h1 className="text-[1.5rem] font-bold leading-[1.25] tracking-[-0.02em] text-ink">
                    {trimmedName ? (
                      <>
                        <span className="text-brand">{trimmedName}</span>님의 맛집 홈
                      </>
                    ) : (
                      '내 맛집 홈'
                    )}
                  </h1>
                  <p className="text-[13px] font-medium leading-[1.5] text-ink-muted">
                    다녀온 곳을 MY에 정리하고, 맞팔 친구와 한줄 메모·공유 범위를 자유롭게 나눠 보세요.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-[var(--spacing-03)] pt-[var(--spacing-01)]">
                  <LinkButton href="/home" variant="primary" className="min-h-11 w-full px-3 text-sm font-bold">
                    MY 맛집 보기
                  </LinkButton>
                  <LinkButton href="/pick" variant="secondary" className="min-h-11 w-full px-3 text-sm font-bold">
                    공개 맛집 골라보기
                  </LinkButton>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-[var(--spacing-02)]">
                  <h1 className="text-[1.65rem] font-bold leading-[1.25] tracking-[-0.02em] text-ink">
                    <span className="block">내 맛집이 친구와 만나</span>
                    <span className="block">
                      <em className="font-serif italic text-brand">진짜 추천</em>이 되는 곳.
                    </span>
                  </h1>
                  <p className="text-sm font-medium leading-[1.5] text-ink-muted">
                    광고 없는 내 맛집을 MY에 모으고, 장소별 공유 범위와 한줄 메모를 친구와 함께 나눠요.
                  </p>
                </div>
                <div className="flex flex-col gap-[var(--spacing-03)] pt-[var(--spacing-01)]">
                  <LinkButton href={href} variant="primary" className="min-h-[var(--spacing-09)] w-full text-base font-bold">
                    {ctaLabel}
                  </LinkButton>
                  <a
                    href="#guide"
                    className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2/70 px-[var(--spacing-05)] text-sm font-semibold text-ink transition hover:border-brand/50 hover:bg-surface-2 hover:text-brand active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    어떻게 쓰나요? ↓
                  </a>
                </div>
                <p className="text-[12px] font-medium leading-[1.4] text-ink-muted">
                  길찾기는 네이버·카카오·구글 지도 앱을 그대로 연결해 씁니다.
                </p>
              </>
            )}
          </div>
        </section>

        {/* 2. 4개 핵심 메뉴 빠른 이동 허브 (실제 하단 탭 구조와 1:1 매핑) */}
        {showBottomNav ? (
          <section aria-label="메뉴 바로가기" className="space-y-[var(--spacing-03)]">
            <div className="flex items-center justify-between px-[var(--spacing-01)]">
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-ink-muted">
                바로가기
              </h2>
              <span className="text-[11px] font-medium text-ink-muted">
                MY · 북마크 · 친구 · 설정
              </span>
            </div>
            <div className="grid grid-cols-2 gap-[var(--spacing-03)]">
              {MENU_SHORTCUTS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="soft-card group flex min-h-[84px] flex-col justify-between gap-[var(--spacing-03)] rounded-[var(--radius-panel)] p-[var(--spacing-04)] transition hover:border-brand/50 hover:bg-surface-2/70 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-nested)] ${
                          item.accent
                            ? 'bg-brand-soft text-brand'
                            : 'bg-surface-2 text-ink-muted group-hover:text-brand'
                        }`}
                      >
                        <Icon size={17} />
                      </span>
                      <SketchArrowRight
                        size={15}
                        className="shrink-0 text-ink-muted/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-[1.25] text-ink">{item.title}</p>
                      <p className="mt-[var(--spacing-01)] truncate text-[11px] font-medium leading-[1.35] text-ink-muted">
                        {item.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* 3. 로그인 사용자: 실제 최근 MY 맛집 & 친구 공유 맛집 프리뷰 */}
        {isLoggedIn && showBottomNav && overview ? (
          <>
            <section aria-label="최근 MY 맛집" className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
              <div className="flex items-center justify-between gap-[var(--spacing-03)] border-b border-line/60 px-[var(--spacing-05)] py-[var(--spacing-04)]">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold leading-[1.3] text-ink">최근 MY 맛집</h2>
                  <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                    내가 방문했거나 MY에 등록한 곳
                  </p>
                </div>
                <Link
                  href="/home"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand hover:underline"
                >
                  전체 보기
                  <SketchArrowRight size={13} />
                </Link>
              </div>

              {overview.recentMyPlaces.length > 0 ? (
                <ul className="divide-y divide-line/60">
                  {overview.recentMyPlaces.map((place) => {
                    const meta = [
                      place.category && place.category !== '기타' ? place.category : null,
                      place.region,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li key={place.placeId}>
                        <Link
                          href={`/places/${encodeURIComponent(place.placeId)}`}
                          className="group flex items-center gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-03)] transition hover:bg-surface-2/60 active:bg-surface-2"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface-2/70 text-brand">
                            <SketchCategoryIcon category={place.category} size={22} />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-bold leading-[1.3] text-ink">
                                {shortPlaceTitle(place.name)}
                              </span>
                              <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                                {VISIBILITY_LABELS[place.visibility]}
                              </span>
                            </span>
                            {meta ? (
                              <span className="truncate text-[11px] font-medium text-ink-muted">
                                {meta}
                              </span>
                            ) : null}
                            {place.memo ? (
                              <span className="truncate text-[12px] font-medium text-ink/85">
                                “{place.memo}”
                              </span>
                            ) : null}
                          </span>
                          <SketchArrowRight
                            size={15}
                            className="shrink-0 text-ink-muted/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col items-start gap-[var(--spacing-03)] px-[var(--spacing-05)] py-[var(--spacing-05)]">
                  <p className="text-xs font-medium leading-[1.45] text-ink-muted">
                    아직 MY에 등록된 맛집이 없어요. 북마크에서 다녀온 곳을 남기거나 공개 맛집을 둘러보세요.
                  </p>
                  <LinkButton href="/records" variant="secondary" className="min-h-9 px-4 text-xs font-bold">
                    북마크에서 다녀왔어요 남기기
                  </LinkButton>
                </div>
              )}
            </section>

            <section aria-label="친구가 공유한 맛집" className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
              <div className="flex items-center justify-between gap-[var(--spacing-03)] border-b border-line/60 px-[var(--spacing-05)] py-[var(--spacing-04)]">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold leading-[1.3] text-ink">친구가 공유한 맛집</h2>
                  <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                    맞팔 친구의 최근 기록 · 상세에서 내 한줄 메모 추가
                  </p>
                </div>
                <Link
                  href="/friends"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand hover:underline"
                >
                  친구 탭
                  <SketchArrowRight size={13} />
                </Link>
              </div>

              {overview.recentFriendPlaces.length > 0 ? (
                <ul className="divide-y divide-line/60">
                  {overview.recentFriendPlaces.map((item) => {
                    const meta = [
                      item.category && item.category !== '기타' ? item.category : null,
                      item.region,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li key={item.placeId}>
                        <Link
                          href={`/places/${encodeURIComponent(item.placeId)}`}
                          className="group flex items-center gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-03)] transition hover:bg-surface-2/60 active:bg-surface-2"
                        >
                          <Avatar name={item.friendName} image={item.friendImage} />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[14px] font-bold leading-[1.3] text-ink">
                                {shortPlaceTitle(item.name)}
                              </span>
                              <span className="shrink-0 text-[11px] font-semibold text-brand">
                                {item.friendName}
                              </span>
                            </span>
                            {meta ? (
                              <span className="truncate text-[11px] font-medium text-ink-muted">
                                {meta}
                              </span>
                            ) : null}
                            {item.memo ? (
                              <span className="truncate text-[12px] font-medium text-ink/85">
                                “{item.memo}”
                              </span>
                            ) : null}
                          </span>
                          <SketchArrowRight
                            size={15}
                            className="shrink-0 text-ink-muted/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex items-center justify-between gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)]">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">
                      {overview.hasFriends
                        ? '아직 친구가 공유한 맛집이 없어요'
                        : '친구를 초대해 맛집을 연결해 보세요'}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                      맞팔 친구의 맛집은 친구 탭에서 바로 확인할 수 있어요.
                    </p>
                  </div>
                  <LinkButton href="/friends" variant="secondary" className="min-h-9 shrink-0 px-3.5 text-xs font-bold">
                    친구 초대
                  </LinkButton>
                </div>
              )}
            </section>
          </>
        ) : (
          /* 3-b. 비로그인 / 온보딩: 현재 앱 구조 기반 3단계 이용 흐름 */
          <section id="guide" aria-label="이용 방법" className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
            <div className="flex items-center gap-[var(--spacing-03)] border-b border-line/60 px-[var(--spacing-05)] py-[var(--spacing-04)]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-nested)] bg-brand-soft text-brand">
                <SketchPin size={15} />
              </span>
              <h2 className="text-sm font-bold leading-[1.3] text-ink">고고맛집 이렇게 써요</h2>
            </div>
            <ol className="divide-y divide-line/60 px-[var(--spacing-05)]">
              {WORKFLOW_STEPS.map((s) => (
                <li key={s.no} className="flex items-start gap-[var(--spacing-04)] py-[var(--spacing-04)]">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-[11px] font-bold text-brand">
                    {s.no}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-[1.3] text-ink">{s.title}</p>
                    <p className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.45] text-ink-muted">
                      {s.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* 4. 인터랙티브 데모 (지연 로드 + 접기/펼치기) */}
        <HomeDemoDisclosure ctaHref={href} defaultOpen={false} />
      </main>

      {showBottomNav ? <BottomTabs active="welcome" /> : null}
    </div>
  );
}

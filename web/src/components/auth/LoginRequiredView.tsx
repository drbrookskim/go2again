'use client';
// 미로그인 상태에서 (app) 각 메뉴 페이지 진입 시 표시하는 로그인 안내 화면.
// 하단 내비게이션은 AppShell이 그대로 유지하므로 탭을 자유롭게 둘러보며 로그인으로 이동할 수 있다.
import { usePathname } from 'next/navigation';
import { PageHero } from '@/components/layout/PageHero';
import { LinkButton } from '@/components/ui/Button';
import { SketchLogin } from '@/components/ui/SketchIcons';

type MenuMeta = {
  eyebrow: string;
  title: string;
  description: string;
  body: string;
};

function metaForPath(pathname: string): MenuMeta {
  if (pathname === '/home' || pathname.startsWith('/home/')) {
    return {
      eyebrow: 'MY · PLACES',
      title: 'MY 맛집',
      description: '내가 기록한 맛집과 카테고리별 컬렉션',
      body: '로그인하면 내가 기록한 맛집 리스트와 카테고리·컬렉션을 한눈에 볼 수 있어요.',
    };
  }
  if (pathname === '/records' || pathname.startsWith('/records/')) {
    return {
      eyebrow: 'MY · BOOKMARKS',
      title: '북마크',
      description: '다녀온 곳 · 방문예정 · 나만의 컬렉션',
      body: '로그인하면 방문 인증 기록과 나만의 맛집 컬렉션을 관리할 수 있어요.',
    };
  }
  if (pathname === '/friends' || pathname.startsWith('/friends/')) {
    return {
      eyebrow: 'MY · FRIENDS',
      title: '친구',
      description: '초대 링크 · 맞팔 연결 · 친구 맛집 지도',
      body: '로그인하면 친구를 초대하고 서로의 진짜 맛집을 연결해 볼 수 있어요.',
    };
  }
  if (pathname === '/me' || pathname.startsWith('/me/')) {
    return {
      eyebrow: 'SETTINGS · PRIVACY',
      title: '공개 범위 및 계정',
      description: '지도 공개 범위 · 자주 쓰는 지도 앱 · 계정',
      body: '로그인하면 공개 범위와 자주 사용하는 지도 앱 등 계정 설정을 변경할 수 있어요.',
    };
  }
  if (pathname === '/pick' || pathname.startsWith('/pick/')) {
    return {
      eyebrow: 'PICK · PLACES',
      title: '공개 맛집에서 골라보기',
      description: '공유된 장소에서 가본 곳 담아 두기',
      body: '로그인하면 공유된 맛집을 골라 내 방문예정 목록에 바로 담을 수 있어요.',
    };
  }
  return {
    eyebrow: 'GO2AGAIN · PLACE',
    title: '장소 정보',
    description: '친구 기록과 외부 지도 바로가기',
    body: '로그인하면 이 페이지의 상세 정보와 내 방문 기록을 확인할 수 있어요.',
  };
}

export function LoginRequiredView() {
  const pathname = usePathname() || '/home';
  const meta = metaForPath(pathname);
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;

  return (
    <section className="space-y-[var(--spacing-05)]">
      <PageHero eyebrow={meta.eyebrow} title={meta.title} description={meta.description} />

      <div className="px-[var(--spacing-05)]">
        <div className="soft-card flex flex-col items-center gap-[var(--spacing-04)] rounded-[var(--radius-panel)] px-[var(--spacing-05)] py-[var(--spacing-07)] text-center">
          <span
            aria-hidden="true"
            className="place-medallion relative flex h-14 w-14 items-center justify-center rounded-full"
          >
            <span className="place-medallion-ring pointer-events-none absolute inset-[3px] rounded-full" />
            <SketchLogin size={24} className="place-medallion-icon relative" />
          </span>

          <div className="flex flex-col gap-[var(--spacing-02)]">
            <h2 className="text-base font-bold leading-[1.3] text-ink">로그인이 필요해요</h2>
            <p className="max-w-[280px] break-keep text-xs font-medium leading-[1.5] text-ink-muted">
              {meta.body}
            </p>
          </div>

          <div className="flex w-full max-w-[240px] flex-col gap-[var(--spacing-02)] pt-[var(--spacing-02)]">
            <LinkButton href={loginHref} variant="primary" className="min-h-11 w-full text-sm">
              로그인하기
            </LinkButton>
            <LinkButton href="/" variant="secondary" className="min-h-10 w-full text-xs">
              홈으로 돌아가기
            </LinkButton>
          </div>
        </div>
      </div>
    </section>
  );
}

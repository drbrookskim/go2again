// S-07
// REQ-05(AC-1·2·4) 비회원 웹 랜딩 '내 맛집 지도', REQ-06 AC-3·AC-6, EX-10. 앱 탭바 없음, 로그인 없이 열린다.
// 데이터는 서버에서 getPublicMap을 렌더당 1번만 부른다(TD-18). share_link_opened는 그 함수가 기록한다.
// 위치·연락처 권한을 요청하지 않고, 저장·파일 내보내기 버튼이 없다(REQ-05 AC-5, REQ-07 AC-1).
import Link from 'next/link';
import { cookies } from 'next/headers';
import { SessionStart } from '@/components/layout/SessionStart';
import { LinkButton } from '@/components/ui/Button';
import * as T from '@/components/share/copy';
import { COOKIE_ANON } from '@/domain/constants';
import { formatVisitLine } from '@/domain/format';
import { getSessionUserId } from '@/server/auth-session';
import { getPublicMap, utmFromSearchParams } from '@/server/services/public-map';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ handle: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PublicMapPage({ params, searchParams }: Props) {
  const { handle } = await params;
  const userId = await getSessionUserId();
  const view = await getPublicMap(handle, {
    userId,
    anonId: (await cookies()).get(COOKIE_ANON)?.value ?? null,
    utm: utmFromSearchParams(await searchParams),
  });
  const member = view.viewerIsMember;
  const startButton = member ? null : (
    <LinkButton href="/welcome" variant="primary" className="w-full">
      {T.START_CTA}
    </LinkButton>
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-canvas text-ink sm:border-x sm:border-line/50">
      {/* 웹 세션: 회원이 열었을 때만 session_started(platform=web). 비회원은 share_link_opened가 먼저(서버) */}
      {member ? <SessionStart platform="web" /> : null}

      <header className="px-[var(--spacing-05)] pb-[var(--spacing-02)] pt-[var(--spacing-05)]">
        <p className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
          <span className="amber-dot inline-block h-[var(--spacing-03)] w-[var(--spacing-03)] rounded-full bg-brand" aria-hidden="true" />
          <span>{T.BRAND}</span>
        </p>
      </header>

      {view.state === 'closed' ? (
        <section className="px-[var(--spacing-05)] py-[var(--spacing-05)]">
          <div className="soft-card flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] p-[var(--spacing-06)] text-center">
            <h1 className="text-lg font-bold text-ink">{T.MAP_CLOSED}</h1>
            {startButton}
          </div>
        </section>
      ) : (
        <div className="flex flex-col gap-[var(--spacing-04)] px-[var(--spacing-05)] pb-[var(--spacing-06)] pt-[var(--spacing-02)]">
          {/* 주인 프로필 */}
          {view.owner ? (
            <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
              <span className="inline-block rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                공유 맛집 지도
              </span>
              <h1 className="mt-[var(--spacing-03)] text-xl font-bold leading-[1.25] tracking-[-0.02em] text-ink">
                {T.ownerTitle(view.owner.name)}
              </h1>
              <p className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.4] text-ink-muted">
                {T.LANDING_SUB}
              </p>
            </div>
          ) : null}

          {/* 장소 목록 */}
          {view.items.length === 0 ? (
            <div className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-06)] text-center">
              <p className="text-sm font-semibold text-ink-muted">{T.MAP_EMPTY}</p>
            </div>
          ) : (
            <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
              <ul className="divide-y divide-line/60">
                {view.items.map((i) => {
                  const text = `${i.place.name} · ${formatVisitLine(i.visitCount, i.lastVisitedAt)}`;
                  const content = (
                    <span className="flex w-full min-w-0 items-center justify-between gap-[var(--spacing-03)]">
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{text}</span>
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                        {i.visitCount}회 방문
                      </span>
                    </span>
                  );
                  return (
                    <li key={i.place.placeId}>
                      {member ? (
                        <Link
                          href={`/places/${encodeURIComponent(i.place.placeId)}`}
                          className="flex min-h-14 cursor-pointer items-center px-[var(--spacing-05)] py-[var(--spacing-03)] transition hover:bg-surface-2/50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                        >
                          {content}
                        </Link>
                      ) : (
                        <p className="flex min-h-14 items-center px-[var(--spacing-05)] py-[var(--spacing-03)]">
                          {content}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* 비회원 시작하기 CTA */}
          {member ? null : (
            <section className="soft-card flex flex-col gap-[var(--spacing-03)] rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
              <p className="text-sm font-bold text-ink">{T.TAGLINE}</p>
              {startButton}
            </section>
          )}
        </div>
      )}
    </main>
  );
}

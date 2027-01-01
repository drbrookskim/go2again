'use client';
// S-09 가본 곳 고르기 / 콜드 스타트 빈 화면 — REQ-08(AC-1·2·5), REQ-04 AC-7(초기 기록자), REQ-03(친구 초대 이동)
// 시드 장소를 탭으로만 고른다(키보드 없음). 담은 곳은 방문 0회로 들어가고 체크인이 아니다. 지도 앱 연동은 Phase 2(D-07).
// 담기에 성공하면 /records로 간다(리더 기본값 2). 위치·연락처 권한을 요청하지 않는다.
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AreaChips } from '@/components/home/AreaChips';
import { SeederList } from '@/components/home/SeederList';
import { PageHero } from '@/components/layout/PageHero';
import { ErrorState, RETRY_LABEL } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { Button, LinkButton } from '@/components/ui/Button';
import { SketchArrowLeft, SketchArrowRight, SketchFriends, SketchPin } from '@/components/ui/SketchIcons';
import { isOneOf, MVP_AREAS } from '@/domain/constants';
import { formatPlaceRegion } from '@/domain/format';
import { apiFetch } from '@/lib/fetch-api';
import { markDataMutated } from '@/lib/mutation-sync';
import { useApiQuery } from '@/lib/use-api-query';
import type { Area, MvpArea, PickRequest, PickResult, SeedPlacesResult, SeederPlacesResult } from '@/types/api';
import * as T from './copy';

type PickArea = MvpArea | 'all';

type RegionOption = {
  city: string;
  district: string;
  full: string;
};

function regionPartsOf(area: Area, address?: string | null): RegionOption {
  const full = formatPlaceRegion(area, address) ?? '기타 지역';
  const idx = full.indexOf(' ');
  if (idx > 0) {
    return { city: full.slice(0, idx), district: full.slice(idx + 1).trim(), full };
  }
  if (full === '수원역') return { city: '수원', district: '수원역', full };
  return { city: full, district: full, full };
}

function placeSubtitle(area: Area, category: string, address?: string | null): string {
  const region = formatPlaceRegion(area, address);
  return region ? `${region} · ${category}` : category;
}

export const AFTER_PICK = '/records';

const ACTION_CARD =
  'group flex min-h-20 w-full cursor-pointer items-center justify-between gap-[var(--spacing-04)] rounded-[var(--radius-panel)] border border-line bg-surface px-[var(--spacing-05)] py-[var(--spacing-04)] text-left text-ink transition ' +
  'hover:border-brand/40 hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      aria-label="뒤로"
      title="뒤로"
      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2/80 text-ink transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <SketchArrowLeft size={16} />
    </button>
  );
}

function ColdStart({ onChoose }: { onChoose: () => void }) {
  const seeders = useApiQuery<SeederPlacesResult>('/api/seeder-places');
  const hasSeeders = seeders.status === 'success' && seeders.data.items.length > 0;
  return (
    <>
      <div className="mt-[var(--spacing-04)] grid grid-cols-1 gap-[var(--spacing-03)] px-[var(--spacing-05)]">
        <button type="button" onClick={onChoose} aria-label={T.PICK_TITLE} className={ACTION_CARD}>
          <div className="flex min-w-0 items-center gap-[var(--spacing-04)]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-brand/30 bg-brand-soft text-brand">
              <SketchPin size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-ink">{T.PICK_TITLE}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                공유된 전체 장소를 보고 체크해 방문예정으로 담아요
              </p>
            </div>
          </div>
          <SketchArrowRight
            size={18}
            className="shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
          />
        </button>

        <Link href="/friends" aria-label={T.INVITE_FRIENDS} className={ACTION_CARD}>
          <div className="flex min-w-0 items-center gap-[var(--spacing-04)]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface-2 text-ink-muted transition group-hover:border-brand/30 group-hover:text-brand">
              <SketchFriends size={20} />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-ink">{T.INVITE_FRIENDS}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                친구가 다시 간 곳을 내 지도에서 함께 봐요
              </p>
            </div>
          </div>
          <SketchArrowRight
            size={18}
            className="shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
          />
        </Link>
      </div>

      {hasSeeders ? (
        <div className="mt-[var(--spacing-04)] px-[var(--spacing-05)]">
          <div className="rounded-[var(--radius-panel)] border border-line bg-surface px-[var(--spacing-05)] py-[var(--spacing-04)]">
            <SeederList items={seeders.data.items} bare />
          </div>
        </div>
      ) : null}
    </>
  );
}

function Choose({ area, onArea }: { area: PickArea; onArea: (a: PickArea) => void }) {
  const router = useRouter();
  const q = useApiQuery<SeedPlacesResult>(`/api/seed-places?area=${area}`);
  const [regionFilter, setRegionFilter] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');

  const dynamicRegions: RegionOption[] = (() => {
    if (area !== 'all' || q.status !== 'success') return [];
    const seen = new Map<string, RegionOption>();
    for (const item of q.data.items) {
      const r = regionPartsOf(item.place.area, item.place.address);
      if (!seen.has(r.full)) seen.set(r.full, r);
    }
    return Array.from(seen.values());
  })();

  const dynamicCities: string[] = (() => {
    const seen = new Set<string>();
    for (const r of dynamicRegions) seen.add(r.city);
    return Array.from(seen);
  })();

  const activeRegion = regionFilter ? dynamicRegions.find((r) => r.full === regionFilter) ?? null : null;
  const activeCity = activeRegion?.city ?? dynamicCities[0] ?? null;
  const districtsInCity = activeCity ? dynamicRegions.filter((r) => r.city === activeCity) : [];

  const visibleItems =
    q.status === 'success'
      ? area === 'all' && activeRegion
        ? q.data.items.filter((item) => regionPartsOf(item.place.area, item.place.address).full === activeRegion.full)
        : q.data.items
      : [];

  // 상권을 바꿔도 고른 장소는 유지한다
  useEffect(() => {
    setStatus('idle');
    if (area !== 'all') setRegionFilter(null);
  }, [area]);

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit() {
    if (picked.size === 0 || status === 'saving') return;
    setStatus('saving');
    const r = await apiFetch<PickResult>('/api/picks', {
      method: 'POST',
      body: { placeIds: Array.from(picked) } satisfies PickRequest,
    });
    if (r.ok) {
      markDataMutated();
      router.push(AFTER_PICK);
      return;
    }
    setStatus('failed');
  }

  let list: React.ReactNode;
  if (q.status === 'loading') list = <Skeleton />;
  else if (q.status === 'error') list = <ErrorState kind={q.kind} onRetry={q.retry} />;
  else if (visibleItems.length === 0)
    list = (
      <div className="soft-card flex flex-col items-start gap-[var(--spacing-03)] rounded-[var(--radius-panel)] px-[var(--spacing-05)] py-[var(--spacing-06)]">
        <p className="text-sm font-bold text-ink">{T.NO_SEED_PLACES}</p>
        <p className="text-xs font-medium leading-[1.45] text-ink-muted">
          처음으로 등록한 맛집의 동네가 자동으로 추가돼요. 먼저 다녀온 맛집을 기록하거나 친구를 초대해 보세요.
        </p>
        <div className="flex flex-wrap gap-[var(--spacing-02)] pt-1">
          <LinkButton href="/home" variant="primary" className="min-h-10 px-4 text-xs">
            MY로 가기
          </LinkButton>
          <LinkButton href="/friends" variant="secondary" className="min-h-10 px-4 text-xs">
            {T.INVITE_FRIENDS}
          </LinkButton>
        </div>
      </div>
    );
  else
    list = (
      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
        <ul className="divide-y divide-line/60">
          {visibleItems.map(({ place, alreadyMine }) => {
            const checked = alreadyMine || picked.has(place.placeId);
            return (
              <li key={place.placeId}>
                <label
                  className={`flex min-h-[60px] cursor-pointer items-center gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-03)] transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-[-2px] focus-within:outline-brand ${
                    alreadyMine
                      ? 'cursor-default bg-surface-2/45 opacity-75'
                      : checked
                        ? 'bg-brand-soft/45'
                        : 'hover:bg-surface-2/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label={place.name}
                    className="h-5 w-5 shrink-0 accent-[var(--brand)]"
                    checked={checked}
                    disabled={alreadyMine || status === 'saving'}
                    onChange={() => toggle(place.placeId)}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[14px] font-bold leading-[1.3] text-ink">{place.name}</span>
                    <span className="truncate text-[12px] font-medium leading-[1.35] text-ink-muted">
                      {placeSubtitle(place.area, place.category, place.address)}
                    </span>
                  </span>
                  {alreadyMine ? (
                    <span className="shrink-0 whitespace-nowrap rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                      기록됨
                    </span>
                  ) : null}
                </label>
              </li>
            );
          })}
        </ul>
      </div>
    );

  const isAllMode = area === 'all' && activeRegion === null;

  return (
    <div className="mt-[var(--spacing-04)] flex flex-col gap-[var(--spacing-04)] px-[var(--spacing-05)]">
      <div className="flex flex-col gap-[var(--spacing-03)]">
        <div className="flex items-center justify-between gap-[var(--spacing-03)]">
          <div className="flex items-center gap-[var(--spacing-03)]">
            <button
              type="button"
              aria-pressed={isAllMode}
              onClick={() => {
                setRegionFilter(null);
                if (area !== 'all') onArea('all');
              }}
              className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full px-4 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                isAllMode
                  ? 'soft-seg-active font-bold'
                  : 'border border-line bg-surface-2/70 font-semibold text-ink-muted hover:text-ink'
              }`}
            >
              전체
            </button>
            {q.status === 'success' ? (
              <span className="text-xs font-medium text-ink-muted">공유된 장소 {visibleItems.length}곳</span>
            ) : null}
          </div>
          {isAllMode && dynamicRegions.length > 0 ? (
            <button
              type="button"
              onClick={() => setRegionFilter(dynamicRegions[0].full)}
              className="shrink-0 cursor-pointer whitespace-nowrap text-xs font-semibold text-ink-muted underline underline-offset-2 hover:text-brand"
            >
              지역별로 보기
            </button>
          ) : null}
        </div>
        {area === 'all' && activeRegion ? (
          <div className="flex flex-col gap-[var(--spacing-02)]">
            <div role="group" aria-label="도시" className="flex flex-wrap gap-1.5">
              {dynamicCities.map((city) => {
                const on = city === activeCity;
                const tone = on
                  ? 'border-brand bg-brand-soft font-bold text-brand'
                  : 'border-line bg-surface text-ink-muted hover:border-brand/50 hover:text-ink';
                return (
                  <button
                    key={city}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      if (city === activeCity) return;
                      const first = dynamicRegions.find((r) => r.city === city);
                      if (first) setRegionFilter(first.full);
                    }}
                    className={`min-h-8 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${tone}`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
            <div role="group" aria-label="지역 선택" className="flex flex-wrap gap-1.5">
              {districtsInCity.map((r) => {
                const on = r.full === activeRegion.full;
                return (
                  <button
                    key={r.full}
                    type="button"
                    aria-pressed={on}
                    aria-label={r.full}
                    onClick={() => setRegionFilter(r.full)}
                    className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-xs transition active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      on
                        ? 'soft-seg-active font-bold'
                        : 'border border-line bg-surface-2/80 font-medium text-ink-muted hover:border-brand/40 hover:text-ink'
                    }`}
                  >
                    {r.district}
                  </button>
                );
              })}
            </div>
          </div>
        ) : area !== 'all' ? (
          <AreaChips value={area} onChange={(a) => onArea(a)} />
        ) : null}
      </div>
      {list}
      <div className="flex flex-col gap-[var(--spacing-04)] rounded-[var(--radius-panel)] border border-line bg-surface p-[var(--spacing-05)]">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium leading-[1.45] text-ink-muted">
            {T.PICK_NOTICE_1}
            <br />
            {T.PICK_NOTICE_2}
          </p>
          {status === 'failed' ? (
            <div role="alert" className="mt-1 flex flex-col items-start gap-2">
              <p className="text-sm text-ink">{T.PICK_FAILED}</p>
              <Button variant="secondary" onClick={() => void submit()}>
                {RETRY_LABEL}
              </Button>
            </div>
          ) : null}
        </div>
        <Button
          className="w-full"
          onClick={() => void submit()}
          disabled={picked.size === 0 || status === 'saving'}
          aria-busy={status === 'saving' || undefined}
        >
          {status === 'saving' ? T.PICKING : T.pickButton(picked.size)}
        </Button>
      </div>
    </div>
  );
}

export function PickScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const step = params.get('step') === 'start' ? 'start' : 'choose';
  const rawArea = params.get('area');
  const area: PickArea = isOneOf(MVP_AREAS, rawArea) ? rawArea : 'all';

  const go = (next: { step?: string; area?: PickArea }) => {
    const p = new URLSearchParams();
    p.set('step', next.step ?? 'choose');
    p.set('area', next.area ?? area);
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };

  return (
    <section>
      <PageHero
        eyebrow="PICK · QUICK START"
        title={T.PICK_TITLE}
        description={
          step === 'start'
            ? T.PICK_EMPTY_LINE
            : '공유된 전체 장소를 확인하고 체크해 방문예정으로 담아 두세요.'
        }
        leading={<BackButton onBack={() => router.back()} />}
      />
      {step === 'start' ? (
        <ColdStart onChoose={() => go({ step: 'choose', area: 'all' })} />
      ) : (
        <Choose area={area} onArea={(a) => go({ area: a })} />
      )}
    </section>
  );
}

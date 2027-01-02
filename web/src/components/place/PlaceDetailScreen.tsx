'use client';
// S-04 장소 상세 — REQ-04 AC-8, REQ-06 AC-3·AC-6, REQ-07(AC-1·3·4), REQ-10 AC-5(EX-07)
// 친구 행은 서버가 걸러 준 그대로(인증 방문 2회 이상 맞팔 친구, '나만 보기' 친구는 흔적 없이 제외).
// 빈자리를 다른 수치로 채우지 않는다. 공통 CTA는 장소를 미리 채우지 않는다(AppShell, entry_point=place_detail).
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCheckin } from '@/components/checkin/CheckinProvider';
import { useToast } from '@/components/feedback/ToastProvider';
import { ErrorState, queryErrorMessage } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/states/Skeleton';
import { Avatar } from '@/components/ui/Avatar';
import { SketchCategoryIcon } from '@/components/ui/SketchCategoryIcon';
import {
  SketchArrowLeft,
  SketchFlag,
  SketchFriends,
  SketchNavBookmark,
  SketchPin,
  SketchShield,
  SketchVisibilityFriends,
  SketchVisibilityPrivate,
  SketchVisibilityPublic,
} from '@/components/ui/SketchIcons';
import { SpringTabPill } from '@/components/ui/SpringTabPill';
import { formatFriendVisitLine, formatPlaceRegion, formatVisitLine } from '@/domain/format';
import { apiFetch } from '@/lib/fetch-api';
import { markDataMutated } from '@/lib/mutation-sync';
import { useApiQuery } from '@/lib/use-api-query';
import type {
  MemoResult,
  PlaceDetail,
  PlaceDetailResult,
  PlaceVisibilityResult,
  ReportResult,
  Visibility,
} from '@/types/api';
import * as T from '@/components/home/copy';
import { ExternalMapButtons } from './ExternalMapButtons';
import { SaveButton } from './SaveButton';

const PLACE_VISIBILITY_OPTIONS: ReadonlyArray<{
  value: Visibility;
  label: string;
  toast: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { value: 'private', label: '나만 보기', toast: '이 장소는 나만 볼 수 있어요', Icon: SketchVisibilityPrivate },
  { value: 'friends', label: '친구 공개', toast: '이 장소를 맞팔 친구에게 공개해요', Icon: SketchVisibilityFriends },
  { value: 'link', label: '전체공개', toast: '이 장소를 전체공개로 설정했어요', Icon: SketchVisibilityPublic },
];

function subtitle(p: PlaceDetail): string {
  const region = formatPlaceRegion(p.area, p.address);
  return region ? `${region} · ${p.category}` : p.category;
}

export function PlaceDetailScreen({ placeId }: { placeId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { recordedVersion } = useCheckin();
  const q = useApiQuery<PlaceDetailResult>(`/api/places/${encodeURIComponent(placeId)}`);
  const { retry } = q;
  const [memoDraft, setMemoDraft] = useState('');
  const [savingMemo, setSavingMemo] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [togglingVisited, setTogglingVisited] = useState(false);

  const serverMemo = q.status === 'success' ? (q.data.myLatestVisit?.memo ?? '') : '';
  useEffect(() => {
    setMemoDraft(serverMemo);
  }, [serverMemo]);

  async function toggleVisited() {
    if (q.status !== 'success' || togglingVisited) return;
    const currentlyVisited = Boolean(q.data.myRecord && q.data.myRecord.visitCount > 0);
    const nextVisited = !currentlyVisited;
    const prevRecord = q.data.myRecord;
    setTogglingVisited(true);
    q.setData((d) => ({
      ...d,
      myRecord: nextVisited
        ? {
            visitCount: Math.max(1, d.myRecord?.visitCount ?? 0),
            lastVisitedAt: new Date().toISOString(),
            isMyPlace: (d.myRecord?.visitCount ?? 0) >= 2,
          }
        : null,
    }));
    const r = await apiFetch<{
      placeId: string;
      visitCount: number;
      lastVisitedAt: string | null;
      isMyPlace: boolean;
    }>(`/api/places/${encodeURIComponent(placeId)}/visited`, {
      method: 'PATCH',
      body: { visited: nextVisited },
    });
    setTogglingVisited(false);
    if (!r.ok) {
      q.setData((d) => ({ ...d, myRecord: prevRecord }));
      showToast(queryErrorMessage(r.kind));
      return;
    }
    q.setData((d) => ({
      ...d,
      myRecord:
        r.data.visitCount > 0
          ? {
              visitCount: r.data.visitCount,
              lastVisitedAt: r.data.lastVisitedAt,
              isMyPlace: r.data.isMyPlace,
            }
          : null,
    }));
    markDataMutated();
    window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
    showToast(nextVisited ? '실제 방문으로 표시했어요' : '방문예정으로 변경했어요');
  }

  async function changeVisibility(next: Visibility) {
    if (q.status !== 'success' || savingVisibility) return;
    const prev = q.data.myVisibility ?? 'friends';
    if (prev === next) return;
    setSavingVisibility(true);
    q.setData((d) => ({ ...d, myVisibility: next }));
    const r = await apiFetch<PlaceVisibilityResult>(`/api/places/${encodeURIComponent(placeId)}/visibility`, {
      method: 'PATCH',
      body: { visibility: next },
    });
    setSavingVisibility(false);
    if (!r.ok) {
      q.setData((d) => ({ ...d, myVisibility: prev }));
      showToast(queryErrorMessage(r.kind));
      return;
    }
    q.setData((d) => ({ ...d, myVisibility: r.data.visibility }));
    markDataMutated();
    const opt = PLACE_VISIBILITY_OPTIONS.find((o) => o.value === r.data.visibility);
    if (opt) showToast(opt.toast);
  }

  async function saveMemo() {
    if (q.status !== 'success' || savingMemo) return;
    const trimmed = memoDraft.trim();
    if (!q.data.myLatestVisit && !trimmed) return;
    setSavingMemo(true);
    const r = q.data.myLatestVisit
      ? await apiFetch<MemoResult>(
          `/api/visits/${encodeURIComponent(q.data.myLatestVisit.visitId)}/memo`,
          { method: 'PATCH', body: { memo: trimmed } },
        )
      : await apiFetch<MemoResult>(`/api/places/${encodeURIComponent(placeId)}/memo`, {
          method: 'POST',
          body: { memo: trimmed },
        });
    setSavingMemo(false);
    if (!r.ok) {
      showToast(queryErrorMessage(r.kind));
      return;
    }
    q.setData((d) => ({
      ...d,
      myLatestVisit: { visitId: r.data.visitId, memo: r.data.memo },
      saved: true,
    }));
    markDataMutated();
    window.dispatchEvent(new CustomEvent('dg:checkin-recorded'));
    showToast(r.data.memo ? '한줄 메모를 저장했어요' : '한줄 메모를 지웠어요');
  }

  async function copyAddress(addr: string) {
    try {
      await navigator.clipboard.writeText(addr);
      showToast('도로명 주소를 복사했어요');
    } catch {
      showToast('주소를 길게 눌러 복사해 주세요');
    }
  }

  // 이 화면에서 체크인하면 '내 기록' 줄을 다시 읽는다
  const firstVersion = useRef(recordedVersion);
  useEffect(() => {
    if (recordedVersion !== firstVersion.current) retry();
  }, [recordedVersion, retry]);

  async function report() {
    const r = await apiFetch<ReportResult>(`/api/places/${encodeURIComponent(placeId)}/reports`, {
      method: 'POST',
      body: {},
    });
    // 같은 사람이 반복 신고해도 같은 토스트(D-14)
    showToast(r.ok ? T.REPORT_THANKS : queryErrorMessage(r.kind));
  }

  const header = (title: string | null, rightAction?: React.ReactNode) => (
    <header className="flex min-h-14 items-center gap-[var(--spacing-03)] px-[var(--spacing-04)] py-[var(--spacing-03)]">
      <button
        type="button"
        onClick={() => router.back()}
        aria-label={T.BACK}
        title={T.BACK}
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2/80 text-ink transition hover:border-brand/50 hover:bg-brand-soft hover:text-brand active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <SketchArrowLeft size={16} />
      </button>
      {title ? (
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold leading-[1.25] tracking-[-0.02em] text-ink">
          {title}
        </h1>
      ) : null}
      {rightAction ? <div className="shrink-0">{rightAction}</div> : null}
    </header>
  );

  if (q.status === 'loading') {
    return (
      <section className="px-[var(--spacing-05)] pt-[var(--spacing-04)]">
        <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
          {header(null)}
          <div className="px-[var(--spacing-05)] pb-[var(--spacing-05)]">
            <Skeleton />
          </div>
        </div>
      </section>
    );
  }
  if (q.status === 'error') {
    return (
      <section className="px-[var(--spacing-05)] pt-[var(--spacing-04)]">
        <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
          {header(null)}
          <div className="px-[var(--spacing-05)] pb-[var(--spacing-05)]">
            <ErrorState kind={q.kind} onRetry={q.retry} />
          </div>
        </div>
      </section>
    );
  }

  const { place, friendRecords, myRecord, myLatestVisit, myVisibility = 'friends', saved, needsCheck, externalRating } = q.data;
  const hasPlaceInfo = Boolean(place.address || place.phone);
  const hasActualVisit = Boolean(myRecord && myRecord.visitCount > 0);
  return (
    <section className="px-[var(--spacing-05)] pt-[var(--spacing-04)]">
      <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
      {header(
        place.name,
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={hasActualVisit}
            aria-label={hasActualVisit ? `${place.name} 실제 방문함 (탭하여 방문예정으로 변경)` : `${place.name} 방문예정 (탭하여 실제방문으로 변경)`}
            title={hasActualVisit ? `실제 방문함 (${myRecord?.visitCount ?? 1}회 · 탭하여 방문예정으로 변경)` : '방문예정 (탭하여 실제방문으로 변경)'}
            disabled={togglingVisited}
            onClick={() => void toggleVisited()}
            className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition active:scale-[0.95] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50 ${
              hasActualVisit
                ? 'border-[#34d17a]/55 bg-[#34d17a]/15 text-[#34d17a] shadow-sm hover:bg-[#34d17a]/25'
                : 'border-line bg-surface-2/80 text-ink-muted hover:border-[#34d17a]/50 hover:text-[#34d17a]'
            }`}
          >
            <SketchNavBookmark size={18} />
          </button>
          <SaveButton
            placeId={place.placeId}
            placeName={place.name}
            saved={saved}
            source="place_detail"
            iconOnly
            onChange={(next, visited) =>
              q.setData((d) => ({
                ...d,
                saved: next,
                myRecord:
                  next && visited
                    ? {
                        visitCount: Math.max(1, d.myRecord?.visitCount ?? 0),
                        lastVisitedAt: new Date().toISOString(),
                        isMyPlace: (d.myRecord?.visitCount ?? 0) >= 2,
                      }
                    : d.myRecord,
              }))
            }
          />
        </div>,
      )}
      <div className="flex items-center gap-[var(--spacing-04)] px-[var(--spacing-05)] pb-[var(--spacing-04)]">
        <span className="place-medallion relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
          <span aria-hidden="true" className="place-medallion-ring pointer-events-none absolute inset-[3px] rounded-full" />
          <SketchCategoryIcon category={place.category} size={20} strokeWidth={1.55} className="place-medallion-icon relative" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-muted">{subtitle(place)}</p>
          {needsCheck ? (
            <p className="mt-1 inline-block rounded-[var(--radius-nested)] bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">{T.NEEDS_CHECK}</p>
          ) : null}
        </div>
      </div>

      {hasPlaceInfo ? (
        <div className="flex flex-col gap-[var(--spacing-03)] border-t border-line/60 px-[var(--spacing-05)] py-[var(--spacing-04)]">
          {place.address ? (
            <div className="flex items-center justify-between gap-[var(--spacing-03)]">
              <p className="flex min-w-0 items-start gap-[var(--spacing-02)] text-[13px] font-medium leading-[1.4] text-ink">
                <SketchPin size={15} className="mt-0.5 shrink-0 text-brand" />
                <span className="break-keep">{place.address}</span>
              </p>
              <button
                type="button"
                onClick={() => void copyAddress(place.address!)}
                className="inline-flex min-h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-line bg-surface-2/70 px-3 text-[11px] font-semibold text-ink transition hover:border-brand/50 hover:text-brand active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              >
                주소 복사
              </button>
            </div>
          ) : null}
          {place.phone ? (
            <div className="flex items-center justify-between gap-[var(--spacing-03)]">
              <p className="flex min-w-0 items-center gap-[var(--spacing-02)] text-[13px] font-medium text-ink tabular-nums">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-brand">
                  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
                </svg>
                <span>{place.phone}</span>
              </p>
              <a
                href={`tel:${place.phone.replace(/[^0-9+]/g, '')}`}
                className="inline-flex min-h-8 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border border-line bg-surface-2/70 px-3 text-[11px] font-semibold text-ink transition hover:border-brand/50 hover:text-brand active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
              >
                전화하기
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="border-t border-warm-border py-2">
        <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink-muted">
            <SketchFriends size={15} className="text-brand" />
            {T.FRIEND_RECORDS_TITLE}
          </h2>
          {friendRecords.length > 0 ? (
            <div
              aria-hidden="true"
              className="soft-card inline-flex shrink-0 items-center rounded-full px-2 py-1"
            >
              <span className="flex items-center -space-x-2">
                {friendRecords.slice(0, 3).map((f) => (
                  <span
                    key={f.userId}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface-2 text-[11px] font-bold text-ink ring-2 ring-surface"
                  >
                    {Array.from(f.name.trim())[0] ?? '·'}
                  </span>
                ))}
              </span>
              {friendRecords.length > 3 ? (
                <span className="ml-1.5 pr-0.5 font-mono text-[11px] font-bold tabular-nums text-ink-muted">
                  +{friendRecords.length - 3}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        {friendRecords.length === 0 ? (
          <p className="px-4 py-2 text-sm text-ink-muted">{T.NO_FRIEND_RECORDS}</p>
        ) : (
          <ul>
            {friendRecords.map((f) => (
              <li key={f.userId} className="flex min-h-12 items-center gap-3 px-4 py-1">
                <Avatar name={f.name} />
                <span className="text-base text-ink">{formatFriendVisitLine(f.name, f.visitCount, f.lastVisitedAt)}</span>
              </li>
            ))}
          </ul>
        )}
        {myRecord && myRecord.visitCount > 0 ? (
          <p className="px-4 pt-2 text-sm text-ink">
            {T.myRecordLine(formatVisitLine(myRecord.visitCount, myRecord.lastVisitedAt))}
          </p>
        ) : null}
      </div>

      <div className="border-t border-warm-border px-[var(--spacing-05)] py-[var(--spacing-04)]">
        <div className="flex flex-col gap-[var(--spacing-02)]">
          <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <SketchShield size={15} className="text-brand" />
            공유 범위
          </span>
          <SpringTabPill
            ariaLabel="이 장소 공유 범위"
            role="group"
            size="sm"
            fullWidth
            value={myVisibility}
            disabled={savingVisibility}
            onChange={(next) => void changeVisibility(next)}
            options={PLACE_VISIBILITY_OPTIONS.map(({ value, label, Icon }) => ({
              value,
              ariaLabel: label,
              title: label,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <Icon size={14} />
                  <span>{label}</span>
                </span>
              ),
            }))}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-warm-border px-4 py-4">
        {externalRating ? (
          <p data-testid="google-rating-ref" className="text-sm text-ink-muted">
            {T.googleRatingLine(externalRating.rating, externalRating.userRatingCount)}
          </p>
        ) : null}
        <ExternalMapButtons placeId={place.placeId} place={place} />
        <button
          type="button"
          onClick={() => void report()}
          className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-ink-muted underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        >
          <SketchFlag size={14} />
          {T.REPORT}
        </button>
      </div>
      </div>

      <div className="soft-card mt-[var(--spacing-04)] rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
        <div className="flex items-center justify-between gap-[var(--spacing-02)]">
          <label htmlFor="place-detail-memo" className="text-sm font-bold text-ink">
            내 한줄 메모
          </label>
          <span className="font-mono text-[11px] font-medium tabular-nums text-ink-muted">
            {memoDraft.length} / 40
          </span>
        </div>
        <p className="mt-1 text-[12px] font-medium text-ink-muted">
          대표 메뉴·좌석 팁 등 한 줄 메모를 남기면 친구들과 함께 볼 수 있어요.
        </p>
        <div className="mt-[var(--spacing-03)] flex items-center gap-[var(--spacing-02)]">
          <input
            id="place-detail-memo"
            type="text"
            maxLength={40}
            value={memoDraft}
            onChange={(e) => setMemoDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void saveMemo();
              }
            }}
            placeholder="예: 국물 진함, 24시간이라 해장 최고"
            className="min-h-10 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface-2/50 px-3 text-xs font-medium text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          <button
            type="button"
            disabled={
              savingMemo ||
              memoDraft.trim() === (myLatestVisit?.memo ?? '') ||
              (!myLatestVisit && !memoDraft.trim())
            }
            onClick={() => void saveMemo()}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full bg-brand px-4 text-xs font-bold text-brand-ink transition hover:bg-brand-strong active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {savingMemo ? '저장 중…' : myLatestVisit?.memo ? '수정' : '등록'}
          </button>
        </div>
      </div>
    </section>
  );
}

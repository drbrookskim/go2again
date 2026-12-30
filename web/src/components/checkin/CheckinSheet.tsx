'use client';
// S-02 체크인 시트 — REQ-01(AC-1~6), REQ-06(AC-1·4·5), REQ-10(AC-1·3), EX-01·03·05·06·09·11
// 영수증 또는 현재 위치 중 하나로 텍스트 입력 없이 방문 1회를 남긴다. 완료 버튼은 없고 3번째 탭에서 저장한다.
//   위치: CTA(1) → [ 📍 현재 위치 ](2) → 후보 [ 선택 ](3)
//   영수증: CTA(1) → [ 🧾 영수증 ](2) → [ 촬영 ](3) → 인식되면 바로 저장
// 위치는 `현재 위치`를 누른 순간 getCurrentPosition 1회만 쓰고, 좌표는 state·큐 어디에도 두지 않는다.
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button, buttonClass } from '@/components/ui/Button';
import { SketchLog, SketchPin, SketchReceipt } from '@/components/ui/SketchIcons';
import { AREA_LABELS, isOneOf, MVP_AREAS, VISIBLE_MVP_AREAS } from '@/domain/constants';
import { useToast } from '@/components/feedback/ToastProvider';
import { NETWORK_ERROR_MESSAGE, RETRY_LABEL, queryErrorMessage } from '@/components/states/ErrorState';
import { ReceiptCamera, RECEIPT_GUIDE, type CapturedReceipt } from './ReceiptCamera';
import { MiniMapPicker } from './MiniMapPicker';
import * as T from './copy';
import { apiFetch, type ApiFailureKind } from '@/lib/fetch-api';
import { getPositionOnce } from '@/lib/geolocation';
import { RECEIPT_UPLOAD_TIMEOUT_MS, enqueueCheckin, enqueueReceipt } from '@/lib/offline-queue';
import type {
  Area,
  CheckinRequest,
  CheckinResult,
  EntryPoint,
  NearbyResult,
  PlaceSearchResult,
  PlaceSummary,
  ReceiptUploadResult,
} from '@/types/api';

export type SheetStep =
  | { name: 'choose' }
  | { name: 'locating' }
  | { name: 'nearby_error'; kind: ApiFailureKind }
  | { name: 'candidates'; candidates: PlaceSummary[]; proof: string | null }
  | { name: 'camera'; locationDenied: boolean }
  | { name: 'reading' }
  | { name: 'receipt_failed'; receiptId: string }
  | { name: 'search'; receiptId: string }
  | { name: 'manual' }
  | { name: 'save_error' };

type Props = {
  entryPoint: EntryPoint;
  /** 오프라인 반영 뒤 영수증을 못 읽은 경우처럼 중간 단계에서 이어 갈 때 */
  initialStep?: SheetStep;
  onClose: () => void;
  onRecorded: (result: CheckinResult) => void;
};

function newClientCheckinId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

export function CheckinSheet({ entryPoint, initialStep, onClose, onRecorded }: Props) {
  const { showToast } = useToast();
  const [step, setStep] = useState<SheetStep>(initialStep ?? { name: 'choose' });
  const [saving, setSaving] = useState(false);
  // CTA 탭이 1탭이다(WF S-02 탭 수 계산)
  const taps = useRef(1);
  // 저장 실패 후 [ 다시 시도 ]는 같은 요청(같은 clientCheckinId)을 다시 보낸다
  const lastRequest = useRef<{ request: CheckinRequest; back: SheetStep } | null>(null);
  const lastReceipt = useRef<CapturedReceipt | null>(null);

  const tap = () => {
    taps.current += 1;
  };

  // ── 저장 ──
  async function save(request: CheckinRequest, back: SheetStep) {
    lastRequest.current = { request, back };
    setSaving(true);
    const r = await apiFetch<CheckinResult>('/api/checkins', { method: 'POST', body: request });
    setSaving(false);
    if (r.ok) {
      onRecorded(r.data);
      return;
    }
    if (r.kind === 'network') {
      // EX-03: 기기에 담고 시트를 닫는다. S-03은 다음 앱 진입 때
      await enqueueCheckin(request);
      showToast(T.OFFLINE_TOAST);
      onClose();
      return;
    }
    switch (r.code) {
      case 'PLACE_REQUIRED':
        setStep(back); // EX-09 안내는 후보·검색 단계 하단에 늘 보인다
        return;
      case 'LOCATION_TOO_FAR':
      case 'LOCATION_PROOF_INVALID':
        setStep({ name: 'candidates', candidates: [], proof: null }); // EX-06
        return;
      case 'RECEIPT_NOT_RECOGNIZED':
        if (request.receiptId) {
          setStep({ name: 'receipt_failed', receiptId: request.receiptId });
          return;
        }
        break;
    }
    setStep({ name: 'save_error' });
  }

  function placeRequest(placeId: string, extra: Pick<CheckinRequest, 'method' | 'locationProof' | 'receiptId'>): CheckinRequest {
    return {
      clientCheckinId: newClientCheckinId(),
      placeId,
      method: extra.method,
      locationProof: extra.locationProof ?? null,
      receiptId: extra.receiptId ?? null,
      tapCount: taps.current,
      entryPoint,
      wasOffline: false,
    };
  }

  // ── 위치 ──
  async function startLocation() {
    tap();
    setStep({ name: 'locating' });
    const pos = await getPositionOnce();
    if (!pos.ok) {
      // EX-01: 위치 단계를 멈추고 촬영 화면으로 바로 전환. 다른 기본 지역으로 대신하지 않는다
      setStep({ name: 'camera', locationDenied: true });
      return;
    }
    // 좌표는 이 요청 본문으로만 보내고 버린다(TD-04·05, C-6)
    const r = await apiFetch<NearbyResult>('/api/places/nearby', {
      method: 'POST',
      body: { lat: pos.lat, lng: pos.lng },
    });
    if (!r.ok) {
      setStep({ name: 'nearby_error', kind: r.kind });
      return;
    }
    setStep({ name: 'candidates', candidates: r.data.candidates, proof: r.data.locationProof });
  }

  function chooseCandidate(place: PlaceSummary, proof: string | null, back: SheetStep) {
    if (saving || !proof) return;
    tap();
    void save(placeRequest(place.placeId, { method: 'location', locationProof: proof }), back);
  }

  // ── 영수증 ──
  function openCamera() {
    tap();
    setStep({ name: 'camera', locationDenied: false });
  }

  async function uploadReceipt(captured: CapturedReceipt) {
    lastReceipt.current = captured;
    setStep({ name: 'reading' });
    const form = new FormData();
    form.append('image', captured.image, captured.fileName);
    form.append('capturedAt', captured.capturedAt);
    const up = await apiFetch<ReceiptUploadResult>('/api/receipts', {
      method: 'POST',
      body: form,
      timeoutMs: RECEIPT_UPLOAD_TIMEOUT_MS,
    });
    if (!up.ok) {
      if (up.kind === 'network') {
        await enqueueReceipt({
          clientCheckinId: newClientCheckinId(),
          image: captured.image,
          fileName: captured.fileName,
          capturedAt: captured.capturedAt,
          tapCount: taps.current,
          entryPoint,
        });
        showToast(T.OFFLINE_TOAST);
        onClose();
        return;
      }
      lastRequest.current = null;
      setStep({ name: 'save_error' });
      return;
    }
    if (up.data.status !== 'recognized' || !up.data.place) {
      setStep({ name: 'receipt_failed', receiptId: up.data.receiptId }); // EX-05
      return;
    }
    // 인식 성공: 추가 탭 없이 바로 저장(촬영 = 3번째 탭)
    await save(
      placeRequest(up.data.place.placeId, { method: 'receipt', receiptId: up.data.receiptId }),
      { name: 'camera', locationDenied: false },
    );
  }

  function onCapture(captured: CapturedReceipt) {
    if (saving) return;
    tap();
    void uploadReceipt(captured);
  }

  function retrySave() {
    tap();
    if (lastRequest.current) {
      void save(lastRequest.current.request, lastRequest.current.back);
    } else if (lastReceipt.current) {
      void uploadReceipt(lastReceipt.current);
    }
  }

  // ── 화면 ──
  const closeButton = (
    <Button variant="ghost" className="self-end" onClick={onClose} disabled={saving}>
      {T.CLOSE_LABEL}
    </Button>
  );
  const pickHint = <p className="text-sm text-ink-muted">{T.PICK_PLACE_HINT}</p>;

  let title: React.ReactNode;
  let lead: React.ReactNode = null;
  let body: React.ReactNode;

  switch (step.name) {
    case 'choose':
      title = T.CHOOSE_TITLE;
      body = (
        <div className="grid grid-cols-3 gap-2.5" data-testid="checkin-method-panes">
          <button
            type="button"
            onClick={openCamera}
            className="flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface-2 px-2 py-3 text-center transition hover:border-brand hover:bg-brand-soft/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-brand">
              <SketchReceipt size={20} />
            </span>
            <span className="text-sm font-bold text-ink">{T.METHOD_RECEIPT}</span>
            <span className="text-[11px] leading-tight text-ink-muted">{T.METHOD_RECEIPT_SUB}</span>
          </button>
          <button
            type="button"
            onClick={() => void startLocation()}
            className="flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface-2 px-2 py-3 text-center transition hover:border-brand hover:bg-brand-soft/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-brand">
              <SketchPin size={20} />
            </span>
            <span className="text-sm font-bold text-ink">{T.METHOD_LOCATION}</span>
            <span className="text-[11px] leading-tight text-ink-muted">{T.METHOD_LOCATION_SUB}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              tap();
              setStep({ name: 'manual' });
            }}
            className="flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface-2 px-2 py-3 text-center transition hover:border-brand hover:bg-brand-soft/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-brand">
              <SketchLog size={20} />
            </span>
            <span className="text-sm font-bold text-ink">{T.METHOD_MANUAL}</span>
            <span className="text-[11px] leading-tight text-ink-muted">{T.METHOD_MANUAL_SUB}</span>
          </button>
        </div>
      );
      break;
    case 'locating':
    case 'reading':
      title = step.name === 'locating' ? T.LOCATING : T.READING_RECEIPT;
      body = <Spinner />;
      break;
    case 'nearby_error':
      title = queryErrorMessage(step.kind);
      body = (
        <Button variant="secondary" onClick={() => void startLocation()}>
          {RETRY_LABEL}
        </Button>
      );
      break;
    case 'candidates': {
      const current = step;
      if (current.candidates.length === 0) {
        title = T.NO_CANDIDATES; // EX-06
        body = (
          <Button variant="secondary" onClick={openCamera}>
            {T.RECORD_WITH_RECEIPT}
          </Button>
        );
        break;
      }
      title = T.CANDIDATES_TITLE;
      body = (
        <>
          <PlaceList
            places={current.candidates}
            numbered
            disabled={saving}
            onSelect={(p) => chooseCandidate(p, current.proof, current)}
          />
          <p className="text-base text-ink">{T.NOT_HERE}</p>
          <Button variant="secondary" onClick={openCamera} disabled={saving}>
            {T.RECORD_WITH_RECEIPT}
          </Button>
          {pickHint}
        </>
      );
      break;
    }
    case 'camera':
      title = RECEIPT_GUIDE;
      if (step.locationDenied) lead = T.LOCATION_DENIED_NOTICE;
      body = <ReceiptCamera onCapture={onCapture} disabled={saving} />;
      break;
    case 'receipt_failed': {
      const receiptId = step.receiptId;
      title = T.RECEIPT_UNREADABLE; // EX-05(정오표 C-04)
      body = (
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={openCamera}>
            {T.RETAKE}
          </Button>
          <Button variant="secondary" onClick={() => void startLocation()}>
            {T.RECORD_WITH_LOCATION}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              tap();
              setStep({ name: 'search', receiptId });
            }}
          >
            {T.SEARCH_PLACE}
          </Button>
        </div>
      );
      break;
    }
    case 'search': {
      const current = step;
      title = T.SEARCH_TITLE;
      body = (
        <>
          <PlaceSearch
            receiptId={current.receiptId}
            disabled={saving}
            onSelect={(p) => {
              if (saving) return;
              tap();
              void save(placeRequest(p.placeId, { method: 'search', receiptId: current.receiptId }), current);
            }}
          />
          {pickHint}
        </>
      );
      break;
    }
    case 'manual': {
      title = T.SEARCH_TITLE;
      body = (
        <ManualCheckin
          entryPoint={entryPoint}
          tapCount={taps.current}
          disabled={saving}
          onSaving={setSaving}
          onRecorded={onRecorded}
          onError={() => setStep({ name: 'save_error' })}
        />
      );
      break;
    }
    case 'save_error':
      title = T.SAVE_FAILED;
      body = (
        <Button variant="secondary" onClick={retrySave} disabled={saving}>
          {RETRY_LABEL}
        </Button>
      );
      break;
  }

  return (
    <Dialog
      title={title}
      lead={lead}
      onClose={saving ? undefined : onClose}
      busy={saving || step.name === 'locating' || step.name === 'reading'}
      focusKey={step.name}
      testId="checkin-sheet"
    >
      {body}
      {saving ? <Spinner /> : null}
      {closeButton}
    </Dialog>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-4" aria-hidden="true">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-warm-border border-t-brand" />
    </div>
  );
}

function PlaceList({
  places,
  numbered,
  disabled,
  onSelect,
}: {
  places: PlaceSummary[];
  numbered?: boolean;
  disabled?: boolean;
  onSelect: (p: PlaceSummary) => void;
}) {
  return (
    <ul className="flex flex-col divide-y divide-warm-border">
      {places.map((p, i) => (
        <li key={p.placeId} className="flex items-center justify-between gap-3 py-2">
          <span className="text-base text-ink">
            {numbered ? `${i + 1}. ` : ''}
            {p.name}
          </span>
          <button
            type="button"
            className={buttonClass('secondary', 'shrink-0')}
            disabled={disabled}
            aria-label={`${p.name} ${T.SELECT_LABEL}`}
            onClick={() => onSelect(p)}
          >
            {T.SELECT_LABEL}
          </button>
        </li>
      ))}
    </ul>
  );
}

const SEARCH_DEBOUNCE_MS = 300;

/** S-02 B-3. EX-05 예외 경로에서만 열린다(텍스트 입력이 허용되는 유일한 체크인 경로) */
function PlaceSearch({
  receiptId,
  disabled,
  onSelect,
}: {
  receiptId: string;
  disabled?: boolean;
  onSelect: (p: PlaceSummary) => void;
}) {
  const [q, setQ] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<
    { status: 'idle' } | { status: 'loading' } | { status: 'done'; items: PlaceSummary[] } | { status: 'error'; kind: ApiFailureKind }
  >({ status: 'idle' });

  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setState({ status: 'idle' });
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setState({ status: 'loading' });
      const params = new URLSearchParams({ q: query, receiptId });
      const r = await apiFetch<PlaceSearchResult>(`/api/places/search?${params.toString()}`);
      if (!alive) return;
      setState(r.ok ? { status: 'done', items: r.data.items } : { status: 'error', kind: r.kind });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, receiptId, attempt]);

  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={T.SEARCH_PLACEHOLDER}
        aria-label={T.SEARCH_PLACEHOLDER}
        className="min-h-11 rounded-xl border border-line px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
      />
      {state.status === 'loading' ? <Spinner /> : null}
      {state.status === 'done' && state.items.length === 0 ? (
        <p className="text-base text-ink">{T.SEARCH_EMPTY}</p>
      ) : null}
      {state.status === 'done' && state.items.length > 0 ? (
        <PlaceList places={state.items} disabled={disabled} onSelect={onSelect} />
      ) : null}
      {state.status === 'error' ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-base text-ink">
            {state.kind === 'network' ? NETWORK_ERROR_MESSAGE : queryErrorMessage(state.kind)}
          </p>
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            {RETRY_LABEL}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const MANUAL_CATEGORIES = ['한식', '카페', '고기', '베이커리', '일식', '양식', '중식', '주점', '기타'] as const;

type ExternalPlaceCandidate = {
  osmId: string;
  name: string;
  area: Area;
  category: string;
  lat: number;
  lng: number;
  address: string;
  provider?: 'kakao';
  providerPlaceId?: string;
};

type ManualSearchScope = 'all' | 'area' | 'nearby';

type ManualSearchResponse = PlaceSearchResult & {
  external?: ExternalPlaceCandidate[];
  hasMore?: boolean;
  source?: 'kakao' | 'fallback';
  effectiveQuery?: string;
};

const INITIAL_VISIBLE_EXTERNAL = 8;

function readInitialManualArea(): Area {
  try {
    const v = window.localStorage.getItem('dg_last_area');
    return isOneOf(VISIBLE_MVP_AREAS, v) ? v : 'suwon';
  } catch {
    return 'suwon';
  }
}

function ManualCheckin({
  entryPoint,
  tapCount,
  disabled,
  onSaving,
  onRecorded,
  onError,
}: {
  entryPoint: EntryPoint;
  tapCount: number;
  disabled: boolean;
  onSaving: (v: boolean) => void;
  onRecorded: (r: CheckinResult) => void;
  onError: () => void;
}) {
  const [name, setName] = useState('');
  const [area, setArea] = useState<Area>('suwon');
  const [scope, setScope] = useState<ManualSearchScope>('all');
  const [nearbyCoords, setNearbyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('한식');
  const [matches, setMatches] = useState<PlaceSummary[]>([]);
  const [externalMatches, setExternalMatches] = useState<ExternalPlaceCandidate[]>([]);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_EXTERNAL);
  const [page, setPage] = useState(1);
  const [hasMoreRemote, setHasMoreRemote] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchSource, setSearchSource] = useState<'kakao' | 'fallback'>('kakao');
  const [searchError, setSearchError] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const searchSeq = useRef(0);

  useEffect(() => {
    setArea(readInitialManualArea());
  }, []);

  async function runSearch(
    rawTerm: string,
    targetArea: Area,
    targetScope: ManualSearchScope,
    targetCoords: { lat: number; lng: number } | null,
    targetPage = 1,
    append = false,
  ) {
    const term = rawTerm.trim();
    if (!term) {
      setMatches([]);
      setExternalMatches([]);
      setHasMoreRemote(false);
      setSearchError(false);
      setSearchedOnce(false);
      return;
    }
    const seq = (searchSeq.current += 1);
    if (append) {
      setLoadingMore(true);
    } else {
      setSearching(true);
      setSearchError(false);
      setVisibleCount(INITIAL_VISIBLE_EXTERNAL);
      setPage(1);
    }
    const params = new URLSearchParams({ q: term, scope: targetScope, page: String(targetPage) });
    if (targetScope === 'area' && isOneOf(MVP_AREAS, targetArea)) params.set('area', targetArea);
    if (targetScope === 'nearby' && targetCoords) {
      params.set('lat', String(targetCoords.lat));
      params.set('lng', String(targetCoords.lng));
    }
    const r = await apiFetch<ManualSearchResponse>(`/api/places/manual?${params.toString()}`);
    if (seq !== searchSeq.current) return;
    setSearching(false);
    setLoadingMore(false);
    setSearchedOnce(true);
    if (!r.ok) {
      setSearchError(true);
      if (!append) {
        setMatches([]);
        setExternalMatches([]);
        setHasMoreRemote(false);
      }
      return;
    }
    setSearchError(false);
    setSearchSource(r.data.source ?? 'kakao');
    setHasMoreRemote(Boolean(r.data.hasMore));
    setPage(targetPage);
    if (append) {
      const incoming = r.data.external ?? [];
      setExternalMatches((prev) => {
        const seen = new Set(prev.map((x) => x.osmId));
        const merged = [...prev, ...incoming.filter((x) => !seen.has(x.osmId))];
        setVisibleCount(merged.length);
        return merged;
      });
    } else {
      setMatches(r.data.items);
      setExternalMatches(r.data.external ?? []);
    }
  }

  function handleScopeSelect(nextScope: ManualSearchScope) {
    setLocationError(null);
    if (nextScope !== 'nearby') {
      setScope(nextScope);
      return;
    }
    if (nearbyCoords) {
      setScope('nearby');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('이 기기에서는 위치 정보를 사용할 수 없어요.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setLocating(false);
        setNearbyCoords(coords);
        setScope('nearby');
      },
      () => {
        setLocating(false);
        setLocationError('위치를 가져오지 못했어요. 전국 검색으로 계속 찾아보세요.');
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60_000 },
    );
  }

  function handleShowMore() {
    if (visibleCount < externalMatches.length) {
      setVisibleCount(externalMatches.length);
      return;
    }
    if (hasMoreRemote && !loadingMore) {
      void runSearch(name, area, scope, nearbyCoords, page + 1, true);
    }
  }

  useEffect(() => {
    const term = name.trim();
    if (!term) {
      setMatches([]);
      setExternalMatches([]);
      setHasMoreRemote(false);
      setSearchError(false);
      setSearchedOnce(false);
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(term, area, scope, nearbyCoords, 1, false);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, area, scope, nearbyCoords]);

  async function submitExisting(p: PlaceSummary) {
    if (disabled) return;
    onSaving(true);
    const r = await apiFetch<CheckinResult>('/api/checkins/manual', {
      method: 'POST',
      body: { placeId: p.placeId, tapCount: tapCount + 1, entryPoint },
    });
    onSaving(false);
    if (r.ok) onRecorded(r.data);
    else onError();
  }

  async function submitExternal(e: ExternalPlaceCandidate) {
    if (disabled) return;
    onSaving(true);
    const r = await apiFetch<CheckinResult>('/api/checkins/manual', {
      method: 'POST',
      body: {
        name: e.name,
        area: e.area,
        category: e.category,
        lat: e.lat,
        lng: e.lng,
        ...(e.address ? { address: e.address } : {}),
        ...(e.provider && e.providerPlaceId
          ? { provider: e.provider, providerPlaceId: e.providerPlaceId }
          : {}),
        tapCount: tapCount + 1,
        entryPoint,
      },
    });
    onSaving(false);
    if (r.ok) onRecorded(r.data);
    else onError();
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || disabled) return;
    onSaving(true);
    const r = await apiFetch<CheckinResult>('/api/checkins/manual', {
      method: 'POST',
      body: {
        name: trimmed,
        area,
        category,
        ...(pickedCoords ? { lat: pickedCoords.lat, lng: pickedCoords.lng } : {}),
        tapCount: tapCount + 1,
        entryPoint,
      },
    });
    onSaving(false);
    if (r.ok) onRecorded(r.data);
    else onError();
  }

  return (
    <form onSubmit={submitNew} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="manual-place-name" className="text-xs font-semibold text-ink-muted">
          가게 검색 또는 직접 입력
        </label>
        <div className="flex gap-2">
          <input
            id="manual-place-name"
            type="search"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            placeholder="가게 이름 검색 (예: 한신포차, 골목국수)"
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 text-base text-ink placeholder:text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          />
          <Button
            type="button"
            variant="secondary"
            className="shrink-0 px-3.5"
            disabled={disabled || !name.trim() || searching}
            onClick={() => void runSearch(name, area, scope, nearbyCoords, 1, false)}
          >
            검색
          </Button>
        </div>
        <div role="group" aria-label="검색 범위" className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {(
            [
              { key: 'all', label: '전국 검색' },
              { key: 'area', label: isOneOf(MVP_AREAS, area) ? AREA_LABELS[area] : '선택 지역' },
              { key: 'nearby', label: locating ? '위치 확인 중…' : '내 주변' },
            ] as const
          ).map((opt) => {
            const active = scope === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                disabled={disabled || locating}
                onClick={() => handleScopeSelect(opt.key)}
                className={`min-h-8 cursor-pointer rounded-full border px-3 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-line bg-surface-2 text-ink-muted hover:border-brand/50 hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {locationError ? <p className="text-xs text-ink-muted">{locationError}</p> : null}
      </div>

      {searching ? <Spinner /> : null}
      {!searching && searchError ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <p className="text-xs text-ink-muted">검색에 실패했어요. 잠시 후 다시 시도해 주세요.</p>
          <Button
            type="button"
            variant="secondary"
            className="min-h-8 shrink-0 px-2.5 text-xs"
            disabled={disabled || !name.trim()}
            onClick={() => void runSearch(name, area, scope, nearbyCoords, 1, false)}
          >
            다시 시도
          </Button>
        </div>
      ) : null}
      {matches.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold text-ink-muted">등록된 장소</p>
          <PlaceList places={matches.slice(0, 8)} disabled={disabled} onSelect={(p) => void submitExisting(p)} />
        </div>
      ) : null}

      {externalMatches.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ink-muted">지도에서 찾은 가게</p>
            {searchSource === 'fallback' ? (
              <span className="text-[11px] text-ink-muted">기본 목록으로 검색됨</span>
            ) : null}
          </div>
          <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
            {externalMatches.slice(0, visibleCount).map((item) => (
              <li
                key={item.osmId}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    {item.category} · {item.address || (item.area === 'outside' ? '그 외 지역' : AREA_LABELS[item.area])}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-9 shrink-0 px-3 text-xs"
                  disabled={disabled}
                  onClick={() => void submitExternal(item)}
                >
                  {T.SELECT_LABEL}
                </Button>
              </li>
            ))}
          </ul>
          {visibleCount < externalMatches.length || hasMoreRemote ? (
            <button
              type="button"
              disabled={disabled || loadingMore}
              onClick={handleShowMore}
              className="min-h-9 w-full cursor-pointer rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-muted transition hover:border-brand/50 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loadingMore ? '불러오는 중…' : '결과 더 보기'}
            </button>
          ) : null}
        </div>
      ) : null}

      {!searching && !searchError && searchedOnce && name.trim() && matches.length === 0 && externalMatches.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <p className="text-xs text-ink-muted">
            검색 결과가 없어요. 아래에서 지역·분류를 고르고 직접 등록할 수 있어요.
          </p>
          {scope !== 'all' ? (
            <button
              type="button"
              onClick={() => setScope('all')}
              className="cursor-pointer text-xs font-semibold text-brand underline underline-offset-2"
            >
              전국으로 다시 찾기
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="manual-area" className="text-xs font-semibold text-ink-muted">
            지역
          </label>
          <select
            id="manual-area"
            value={area}
            onChange={(e) => {
              setArea(e.target.value as Area);
              setPickedCoords(null);
            }}
            className="min-h-10 rounded-xl border border-line bg-canvas px-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          >
            {VISIBLE_MVP_AREAS.filter((a) => a !== 'suwon_all').map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
            <option value="outside">그 외 지역</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="manual-category" className="text-xs font-semibold text-ink-muted">
            분류
          </label>
          <select
            id="manual-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-10 rounded-xl border border-line bg-canvas px-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
          >
            {MANUAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isOneOf(MVP_AREAS, area) ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              className="text-xs font-semibold text-brand underline underline-offset-2"
              onClick={() => setShowMapPicker((v) => !v)}
            >
              {showMapPicker
                ? '지도 접기'
                : pickedCoords
                  ? '지도 위치 다시 찍기'
                  : '지도에서 위치 직접 찍기 (선택)'}
            </button>
            {pickedCoords && !showMapPicker ? (
              <span className="text-[11px] text-ink-muted">
                위치 지정됨 ({pickedCoords.lat.toFixed(4)}, {pickedCoords.lng.toFixed(4)})
              </span>
            ) : null}
          </div>
          {showMapPicker ? (
            <MiniMapPicker area={area} value={pickedCoords} onChange={setPickedCoords} />
          ) : null}
        </div>
      ) : null}

      <Button type="submit" disabled={disabled || !name.trim()}>
        직접 입력으로 기록하기
      </Button>
      <p className="text-xs text-ink-muted">
        수동 입력은 지도에 내 기록 핀으로 표시되며, 영수증·위치 인증 시 공유한 내 맛집 횟수에 합산됩니다.
      </p>
    </form>
  );
}

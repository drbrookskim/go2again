'use client';
// S-03 체크인 완료 / 재방문 승격 모달 — REQ-02(AC-2·3·6), REQ-10(EX-02·EX-03·EX-04), REQ-12
// 상태는 POST /api/checkins 응답의 status·promoted·visitCount로 고른다(tech_design 3.4).
// 계측 없음(checkin_completed·checkin_held는 서버가 이미 기록했다).
import { Component, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { formatVisitLine } from '@/domain/format';
import type { CheckinResult } from '@/types/api';
import { MemoInput } from './MemoInput';
import * as T from './copy';

export type ResultView = { title: string; subtitle: string | null; body: string; canMemo: boolean };

/** 응답 → 화면 문구(tech_design 3.4, D-15-c) */
export function resultView(r: CheckinResult): ResultView {
  if (r.status === 'unverified') {
    // D-15-c 미인증(method=search): 승격 모달 대신 안내. 나만 보기용 '나만의 맛집'에는 즉시 표시된다
    return { title: T.RESULT_UNVERIFIED, subtitle: T.RESULT_PERSONAL_SUB, body: r.placeName, canMemo: true };
  }
  if (r.status === 'held') {
    // EX-04: 횟수와 최근 방문일은 표시하지 않는다
    return { title: T.RESULT_HELD_TITLE, subtitle: null, body: T.RESULT_HELD_BODY, canMemo: false };
  }
  const body = `${r.placeName} · ${formatVisitLine(r.visitCount, r.lastVisitedAt)}`;
  if (r.promoted) return { title: T.RESULT_PROMOTED_TITLE, subtitle: T.RESULT_PROMOTED_SUB, body, canMemo: true };
  if (r.visitCount <= 1) return { title: T.RESULT_FIRST_TITLE, subtitle: T.RESULT_PERSONAL_FIRST_SUB, body, canMemo: true };
  return { title: T.resultNthTitle(r.visitCount), subtitle: null, body, canMemo: true };
}

type Props = { result: CheckinResult; offline: boolean; onClose: () => void };

export function CheckinResultModal({ result, offline, onClose }: Props) {
  const [memoOpen, setMemoOpen] = useState(false);
  const view = resultView(result);

  return (
    <Dialog
      variant="center"
      title={
        <>
          {offline ? <span className="block text-sm font-normal text-ink-muted">{T.RESULT_OFFLINE_PREFIX}</span> : null}
          <span className="block">{view.title}</span>
          {view.subtitle ? <span className="block">{view.subtitle}</span> : null}
        </>
      }
      onClose={onClose}
      focusKey={memoOpen ? 'memo' : 'result'}
      testId="checkin-result"
    >
      <p className="text-base text-ink">{view.body}</p>
      {view.canMemo && memoOpen ? <MemoInput visitId={result.visitId} onSaved={onClose} /> : null}
      {view.canMemo && !memoOpen ? (
        <Button variant="secondary" onClick={() => setMemoOpen(true)}>
          {T.MEMO_OPEN}
        </Button>
      ) : null}
      <Button onClick={onClose}>{T.CONFIRM}</Button>
    </Dialog>
  );
}

/** 모달 렌더 실패 시 토스트 "기록했어요"로 대체한다(WF S-03 로딩·오류) */
export class ResultModalBoundary extends Component<
  { children: React.ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

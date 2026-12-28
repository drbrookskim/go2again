// 기록 행 문구 고르기. 기록 탭과 컬렉션 넣기 후보가 같은 표기를 쓴다(QA m4fe-1).
import type { RecordItem, ZeroRecordItem } from '@/types/api';
import * as T from './copy';

/** '방문 0회인 곳' 행 문구. 우선순위 held > unverified > picked > saved(Q-12·Q-15) */
export function zeroRowText(r: ZeroRecordItem): string {
  if (r.origin === 'held') return T.heldLine(r.place.name);
  if (r.origin === 'unverified' && r.unverifiedCount > 0) return T.unverifiedLine(r.place.name, r.unverifiedCount);
  return T.placeVisitLine(r.place.name, 0, null);
}

/** 내 기록 한 행(묶음 무관) */
export function recordRowText(r: RecordItem | ZeroRecordItem): string {
  return 'origin' in r ? zeroRowText(r) : T.placeVisitLine(r.place.name, r.visitCount, r.lastVisitedAt);
}

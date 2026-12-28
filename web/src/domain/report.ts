// REQ-10 AC-5, EX-07, D-14: 서로 다른 신고자 3명 이상이면 "확인 필요". 같은 사람 반복 신고는 1건(Report 유니크)
import { REPORT_LABEL_THRESHOLD } from './constants';

export function needsCheck(distinctReporterCount: number): boolean {
  return distinctReporterCount >= REPORT_LABEL_THRESHOLD;
}

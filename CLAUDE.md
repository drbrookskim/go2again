## 하네스: 다시감 (재방문 기반 2030 맛집 공유 서비스)

**목표:** 원본 PITL 기획서(`docs/source/PITL_기획서_v1.md`)의 QA FAIL을 보정해 PRD·와이어프레임을 재감사 통과시키고, 그 명세로 Next.js MVP를 구현·검증한다.

**호출 조건:** 다시감의 기획 보정, 기술 설계, 구현, QA, 검증과 그 후속 수정(부분 재실행·재감사·모듈 재작업 등)을 요청받으면 `dasigam-orchestrator` 스킬을 사용한다. 단순 질문에는 직접 답해도 된다. 제품 판단이 필요하면 `dasigam-product-principles`를 기준으로 삼는다.

**변경 이력:**
| 날짜 | 변경 내용 | 대상 | 사유 |
| --- | --- | --- | --- |
| 2026-11-22 | Harness v2로 처음 구성 (에이전트 7, 스킬 7, 혼합 실행 모드) | 전체 | 원본 기획서 QA FAIL(정합성 25%) 보정과 MVP 개발 |
| 2026-11-22 | 공개 범위 기본값을 '비공개'에서 '친구 공개(외부 비공개)'로 동기화 | dasigam-product-principles, req-baseline, nextjs-mvp-build, integration-qa | 사용자 결정 D-01. qa가 스킬과 설계의 불일치를 보고 |
| 2026-11-22 | 외부 지도 딥링크에 구글 지도 형식 추가 | nextjs-mvp-build/references/deeplinks.md | 사용자 결정 D-08, architect가 공식 문서로 확인 |
| 2026-12-17 | 장소 상세(`/places/[placeId]`)에 한해 구글 지도 참고 평점 표기 허용 (안 A) | dasigam-product-principles, place-detail | 사용자 결정 D-09. 내부 별점 입력·목록 카드 노출은 계속 금지 |

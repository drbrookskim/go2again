# 02 architect 요약 — 기술 설계 v3

- 산출물: `docs/design/tech_design.md`, `docs/design/api_contract.md`
- 입력: PRD_v3, wireframes_v3, errata_v3(우선 적용), decisions.md (동결본, 수정하지 않음)
- 스택: Next.js App Router + TS strict, Prisma(SQLite→Postgres), Tailwind, Auth.js(dev 로그인), Vitest/Playwright. 기본 스택 그대로이고, 바꾼 결정은 TD-01~TD-20에 기록

## 모듈 목록

| 모듈 | 포함 REQ | 담당 | 핵심 산출 | 의존 |
|---|---|---|---|---|
| M0 기반 | REQ-06 AC-2(기본값), 계측 기반 | BE+FE | 스키마 전체, 시드(성수·연남·을지로 각 10 + 상권 밖 3, 친구·초기 기록자·나만 보기 사용자), Auth.js dev 로그인, 미들웨어(dg_anon·dg_device), `types/api.ts`, `constants.ts`, `track`, `POST /api/events`, 어댑터 스텁 | - |
| M1 체크인·재방문 집계·예외 가드 | REQ-01, 02, 06(위치·영수증), 10(AC-1~4), 12 | BE+FE | nearby(서명 proof)·receipts·search·checkins·memo API, `domain/visit.ts`(승격·4h·기기 3계정), S-02·S-03, 오프라인 큐, 영수증 30일 퍼지 | M0 |
| M2 친구 연결·가입 | REQ-03, 05 AC-3 | BE+FE | friends·friend-requests·invites·contacts·onboarding API, S-06·S-10·/invite | M0 |
| M3 홈·장소 상세·저장·외부 지도·신고 | REQ-04, 06(목록·상세 필터), 07, 10 AC-5 | BE+FE | 지역 목록(D-05 정렬·5곳)·초기 기록자·장소 상세·저장·신고 API, `privacy.ts`·`order.ts`, `deeplink.ts`, S-01·S-04 | M1, M2 |
| M4 기록·컬렉션·가본 곳 고르기 | REQ-02(AC-4·5), 08, 09, 12(표시) | BE+FE | me/records·collections·seed-places·picks API, S-05·S-09 | M1, M3 |
| M5 공개 범위·공유 링크·비회원 랜딩·친구 지도 | REQ-05, 06(설정·링크), 14 | BE+FE | me·visibility·share-links·friends/{id}/places API, `/m/[handle]` SSR, S-07·S-08·6-b | M2, M3 |
| M6 통합 스모크·계측 정합·운영 스크립트 | Must 전체 흐름, 이벤트 12종 | QA 주도 | E2E 3개, 이벤트 사전 계약 테스트, 보류 해제 스크립트, README | M0~M5 |

순서: M0 → M1 → M2 → M3 → M4 → M5 → M6. M1∥M2, M4∥M5 병렬 가능. 모듈별 완료 조건(REQ-ID·AC가 들어간 테스트 이름)은 tech_design 5.2.

## [결정 필요]

**구현 착수를 막는 항목: 없음.**

M2 인수 판정 전에 결정이 필요한 항목:
- **Q-01 연락처 친구 후보(REQ-03 AC-3, Must)**: 웹 Contact Picker는 iOS Safari 미지원이고, 사용자 전화번호를 받는 화면이 WF에 없다. 기본값은 지원 브라우저에서만 후보를 보이고 나머지는 EX-12(초대 링크 안내)로 처리하는 것이다. 대안: (a) 기본값 + 지원 범위 명시 (b) 네이티브 래퍼 (c) 온보딩에 번호 입력 추가(PRD·WF 변경 필요). 인수 기준은 임의로 낮추지 않았다.

막지 않는 항목(기본값으로 진행):
- Q-02 보류 체크인 해제 절차 → 운영자 스크립트(M6)
- Q-03 "앱" 정의와 `platform` 값 → `(app)` 화면 = app, `/m` = web
- Q-04 실제 로그인 공급자 → dev 로그인, Account 모델 준비
- Q-05 영수증 OCR 공급자·인식 기준 → 스텁(파일 이름 기준)
- Q-06 네이버 지도 URL: 공식 문서가 없고 HTTP 200만 확인. 카카오(공식 가이드)·구글(공식 Maps URLs)은 확인 완료
- Q-07(planner 확인) 보류 시 `checkin_held`만 기록하고 `checkin_completed`는 기록하지 않음
- Q-08(planner 확인) 홈 첫 진입의 기본 상권에서도 `area_list_opened` 기록
- Q-09 기술 상수(근처 후보 5곳, 오프라인 7일, 세션 30분, 컬렉션 이름 20자, KST 하루, 초기 기록자 5행)
- Q-10 맞팔 요청 `[ 나중에 ]`는 서버 상태를 바꾸지 않음
- Q-11 기존 회원이 초대 링크를 열어도 1탭 맞팔

## 검증 결과

- `req_trace.py --prd docs/planning/PRD_v3.md --targets docs/design`: Must 7/7 등장, 이벤트 12/12 등장, 문제 0, exit 0
- `forbidden_scan.py docs/design`: 검사 2개 파일, 위반 0건
- 이벤트 속성 대조(PRD 사전 ↔ api_contract 4절, 스크립트): 12종 모두 일치

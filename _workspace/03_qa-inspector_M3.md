# QA M3 홈 지역 목록·장소 상세·저장·신고 — 통과

- 일시: 2026-11-22 23:05~23:20 KST
- 대상: `_workspace/03_backend-dev_M3.md`(M3-BE, O-M2-1·O-M2-2 반영분 포함). FE M3 완료 알림은 아직 받지 않았다.
- 실서버 스모크 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m3_smoke.sh`
- 실서버 환경: 격리 사본 `next start -p 3108`. 마이그레이션은 init, d15, contact_match_log까지 적용했다.

## 1. 기계 검사

| 명령 | 결과 |
|---|---|
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 2. 원인은 `.next/types/app/(app)/onboarding/page.ts`가 옮겨진 파일(`(app)/onboarding` → `(onboarding)` 그룹)을 가리키는 낡은 생성 타입이다. frontend가 M2-B1을 고치던 중이라 생긴 일시적 상태로 판단했다. 격리 사본의 `next build`(타입 검사 포함)는 성공했다. M2 재검사 때 다시 확인한다 |
| `npm test` | `26 passed`, `224 passed` |
| `forbidden_scan.py web/src web/prisma web/scripts` | 134파일 위반 0건 |
| tech_design M3 완료 조건 테스트 이름 | 14개 중 13개가 같은 이름으로 있다. `REQ-04 D-15-a: …초기 기록자 횟수에 들어가지 않는다`는 이름이 `D-15-a: 미인증 체크인은 지역 목록·장소 상세 집계에 들어가지 않는다`(`tests/api/home.test.ts:136`)로 다르고, 초기 기록자 쪽 단언은 없다(m3-1) |

## 2. 실서버 스모크 (usr_me)

| # | 시나리오 | 결과 |
|---|---|---|
| A1 | 성수 지역 목록 | `initialLimit 5`, items 7. 순서 sn_01(민수4·지은3) → sn_03(2+2) → sn_04(3, 11-16) → sn_02(3, 11-10) → sn_07(2, 11-18) → sn_08(2, 11-14) → sn_05(2, 10-15). D-05(합계 ↓, 동률이면 최근 ↓)와 일치. 카드 안 친구는 횟수 ↓ → 최근 ↓. 1회 방문 sn_06, 도윤(친구 아님) sn_10, 유나(나만 보기) sn_09는 빠진다 — **REQ-04 AC-2·AC-3·AC-4 통과** |
| A5 | 응답 안 숫자 필드 전수 | `initialLimit`, `friends[].visitCount`뿐이다. 합계·저장 수·친구 수가 없다 — **REQ-04 AC-5, C-5 통과** |
| A2·A3 | 연남 / 을지로(콜드 스타트) | items 2 / items 0, seeders는 서연 2행(동의한 사람만, 준호 제외) — **REQ-04 AC-7 통과** |
| A4 | outside / gangnam / 미로그인 | 400 INVALID_AREA ×2 / 401 |
| P1 | 상세 sn_09(유나 나만 보기 3회) / sn_01 / 없는 장소 | `friendRecords: []`(유나 흔적 없음) / 민수·지은 2명, `myRecord: null` / 404 PLACE_NOT_FOUND — **REQ-04 AC-8, REQ-06 AC-6 통과** |
| PRIV | 유나를 friends로 바꾼 뒤 목록 | items 8(sn_09 추가) → 다시 private로 돌리면 사라진다 — **REQ-06 AC-3 통과** |
| UNV | 민수가 sn_06에 미인증(search) 체크인 3회 | 응답 3건 모두 `unverified`. 내 성수 목록·sn_06 상세에 민수가 없다(인증 1회만 있음) — **D-15-a 통과** |
| SD | seeder-places 전체 / 을지로 / outside | 5행(서연·도현, 동의자만) / 2행 / 400 |
| SV | 저장 → 다시 저장 → 해제 → 재저장(place_detail) → 잘못된 source → 없는 장소 | 200·200·200·200 / 400 / 404. `place_saved`는 처음 저장(friend_list)과 재저장(place_detail) 2건뿐이고, 이미 저장된 상태의 재요청에는 없다. `session_id`는 헤더 값 `s_m3`. 목록의 `saved: true`도 반영된다 — **REQ-07 AC-1 통과** |
| RP | me·민수·지은이 각각 2번씩 sn_02 신고 | 모두 `{received:true}`, 응답에 신고 수 없음, 상세 `needsCheck: true` — **REQ-10 AC-5 통과** |
| RATE | contacts/match 11회 연속 | 1~10회 200, 11회째 429 `RATE_LIMITED` — **O-M2-1 시간당 한도 통과**(하루 1,000개 한도는 테스트로만 확인) |
| REF | 같은 브라우저로 `/invite/iv_k3m9` → `/m/h_j7e2u` | `dg_ref`가 `{"ref":"invite",…}`로 남는다 — **O-M2-2 통과** |

## 3. 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| m3-1 | backend | `web/tests/api/home.test.ts:136` | tech_design M3 완료 조건 이름 `REQ-04 D-15-a: 미인증 체크인은 지역 목록·장소 상세 친구 기록·초기 기록자 횟수에 들어가지 않는다`와 테스트 이름이 다르다. 초기 기록자(seeders) 쪽 단언도 없다 | 테스트 이름을 완료 조건과 같게 바꾼다. 초기 기록자 사용자의 미인증 체크인이 `seeders`·`/api/seeder-places`의 visitCount에 들어가지 않는다는 단언을 추가한다 | Minor |

## 4. 관찰

- 상세 응답의 `place.lat/lng`는 장소의 공개 좌표다(계약 D절, 딥링크용). 사용자 좌표가 아니므로 C-6 위반이 아니다.
- 연락처 429 화면 문구는 계약에 `[결정 필요]`로 남아 있다. FE M2 재검사 때 화면 처리를 확인한다.

## 5. 판정

- **M3-BE: 통과**(Minor 1)
- M3 전체: FE 완료 뒤 S-01·S-04 연결 지점(`area_list_opened.item_count = items.length`, 외부 지도 이벤트, 5곳·더 보기)을 검사한다.


---

## 6. M3-FE·연결 지점 (2026-11-22 23:45~23:55, `_workspace/03_frontend-dev_M3.md` 기준)

환경: 격리 사본 `next start -p 3110`, headless Chrome 390×844.
스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m3fe.mjs`

| 항목 | 결과 |
|---|---|
| S-01 성수 | 카드 5개 + `더 보기` → 7개(네트워크 호출 없음). 순서와 "민수 4회 · 지은 3회 다시 감"이 API 응답과 같다. 본문에 보이는 숫자는 방문 횟수뿐(4,3,2,2,3,3,2,2,2) — **REQ-04 AC-3·AC-4·AC-5 통과** |
| 저장 | 첫 카드 `저장` → `저장됨`, `POST /api/saves {source:friend_list}`, `place_saved.session_id` = 헤더 세션 — **REQ-07 AC-1 연결 일치** |
| 을지로(EX-08) | "아직 이 동네에 친구 기록이 없어요…" + `가본 곳 고르기`·`친구 초대하기` + "서연 · 을지로 노가리골목 3회 · 최근 11.06"(정오표 C-05) — **REQ-04 AC-7 통과** |
| 마지막으로 본 상권 | 새로 고침하면 을지로가 열린다 |
| 계측 | `area_list_opened{area, session_id, opened_at, item_count}`: 성수 7, 을지로 0(= 응답 `items.length`). 첫 진입·칩 탭·새로 고침 진입 때마다 1회. `list_viewed(area)`는 페이지 진입당 1회 — **REQ-04 AC-1 통과** |
| S-04 sn_01 | "성수 · 한식", 친구 행 "민수 4회 · 최근 11.05"·"지은 3회 · 최근 10.28", `저장됨` 유지, 외부 지도 3개, `정보가 달라요`, CTA 있음 — **REQ-04 AC-8 통과** |
| 외부 지도 URL | naver `map.naver.com/p/search/{장소명 성수}`, kakao `map.kakao.com/link/map/{장소명},37.5446,127.0559`, google `google.com/maps/search/?api=1&query=…`. `target=_blank rel=noopener noreferrer`. tech_design 6.1과 일치 |
| 외부 지도 계측 | 카카오맵 클릭 → sendBeacon(헤더 없음) → DB `external_map_opened{target_app:kakao, source:place_detail, session_id}`. session_id가 같은 세션의 `area_list_opened`·`place_saved`와 같아 K-06 시작·종료를 이을 수 있다 — **REQ-07 AC-3 통과** |
| 신고 | 토스트 "알려 주셔서 고마워요" — **REQ-10 AC-5 화면 통과** |
| 친구 기록 없음 | "친구가 다시 간 기록은 아직 없어요" |
| 404 장소 | "잠시 후 다시 시도해 주세요" + `다시 시도`(FE 메모 5-3, WF에 상태 없음) |

관찰: 없는 장소에서 `다시 시도`를 눌러도 결과가 같다. FE가 리더 확인 항목으로 올렸으므로 별도 수정 요청은 하지 않는다. 실기기에서 외부 지도 앱으로 넘어가는지는 미검증(Q-06)이다.

**판정: M3 통과**(BE Minor m3-1은 backend가 23:50 처리했다고 알려 왔고, 재확인은 다음 회차 기계 검사에서 한다).

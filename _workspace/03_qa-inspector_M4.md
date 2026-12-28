# QA M4 기록 탭·컬렉션·가본 곳 고르기 — 통과 (Minor 1)

- 일시: 2026-11-22 23:15~23:30 KST
- 대상: `_workspace/03_backend-dev_M4.md`(M4-BE)
- 실서버 스모크 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m4_smoke.sh`
- 실서버 환경: 격리 사본 `next start -p 3109`(스냅숏 생성은 `qa-scripts/snap.sh web-m4`)

## 1. 기계 검사

| 명령 | 결과 |
|---|---|
| `npm run typecheck` / `npm run lint` | exit 0 / exit 0 |
| `npm test` | M3 검사 때 `26 passed`, `224 passed`. BE 메모의 FE 5건 일시 실패는 동시 수정 시점 문제로 본다(재실행 통과) |
| 격리 사본 `next build` | 성공 |
| tech_design M4 완료 조건 테스트 이름 12개 | 12개 모두 같은 이름으로 있다(D-15-a 2개 포함) |

## 2. 실서버 스모크 (usr_me)

| # | 시나리오 | 결과 |
|---|---|---|
| R0 | 시드 기록 | myPlaces `yn_06(2)`, oncePlaces `sn_06(1)`·`out_03(1)`, zeroPlaces 없음. 장소당 1행 — **REQ-02 AC-4·AC-5 통과** |
| SP | 성수 seed-places / outside | 10곳, 방문한 sn_06만 `alreadyMine: true` / 400 INVALID_AREA — **REQ-08 AC-1** |
| PK | sn_02·sn_06 담기 → sn_02 다시 담기 → 빈 배열 → 없는 장소 → 상권 밖 장소 | `importedCount 1`(sn_06은 건너뜀) → 0 → 400 → 404 → 404. `places_imported{source:seed_pick, imported_count:1}` 1건, sn_02 Visit 0건 — **REQ-08 AC-2·AC-5 통과** |
| PK2 | 친구 민수 쪽 성수 목록 | 내가 담은 sn_02가 me 기록으로 나오지 않는다 — **REQ-08 AC-3(지역 목록 부분)** |
| PK3 | 담은 sn_02에 영수증 체크인 + 메모 | `counted, visitCount 1` → oncePlaces에 `memo: "QA 메모"` — **REQ-08 AC-4, REQ-12 AC-1 통과** |
| UNV·SAVE | ej_08 미인증 체크인 / ej_10 저장만 | zeroPlaces `ej_10 origin saved, unverifiedCount 0`, `ej_08 origin unverified, unverifiedCount 1` — **D-15-a 통과** |
| PK4 | 미인증만 있는 ej_08 담기 | `importedCount 0`, seed-places에서 ej_08 `alreadyMine: true`(화면 체크 표시와 건너뜀이 일치) |
| CL | 만들기 / 빈 이름 / 21자 / sn_02 넣기 2번 / 기록 밖 yn_09 / 미인증 ej_08 / 상세 / 목록 / 빼기 2번 | 200 / 400·400 COLLECTION_NAME_INVALID / added true→false / 400 PLACE_NOT_IN_RECORDS / added true / 항목에 visitCount·lastVisitedAt("N회 방문" 형식) / `placeCount 2` / removed true→false — **REQ-09 AC-1 통과** |
| CL-X | 민수가 내 컬렉션 조회·넣기 / 없는 id | 404 NOT_FOUND ×3(존재를 드러내지 않음) — **REQ-09 AC-3 통과** |
| X | 미로그인 records | 401 |

## 3. 수정 요청

없음.

## 4. 관찰

- 보류(held)만 있는 장소는 기록 탭 어느 묶음에도 나오지 않는다(BE 해석). 사용자 입장에서는 "방문 기록을 확인하고 있어요"를 본 장소가 기록 탭에서 사라지는 셈이다. 화면에 보류 상태를 보일지는 WF에 규칙이 없으므로 리더 확인이 필요하다.
- REQ-08 AC-3의 친구 지도·공개 지도 부분은 M5에서 확인한다.

## 5. 판정

- **M4-BE: 통과**
- M4 전체: FE(S-05·S-09) 완료 뒤 연결 지점을 검사한다.

---

## 6. Q-15 변경 확인 (2026-11-23 00:00~00:10, 계약 v3.3) — **통과**

같은 격리 사본(`next start -p 3111`, `q14_smoke.sh` R·LEAK 단계)에서 확인했다.

| 항목 | 결과 |
|---|---|
| 보류만 있는 장소 | pl_ej_05(보류 2건, 인증 0) → zeroPlaces `origin: "held"`, `heldCount: 2` |
| 우선순위·카운트 | pl_ej_07(미인증 1) → `origin: "unverified"`, `unverifiedCount: 1`. 인증 장소에도 heldCount가 있다(ej_04 myPlaces `heldCount: 1`, ej_06 oncePlaces `heldCount: 1`). 모든 행에 `unverifiedCount`·`heldCount`가 있다 |
| 친구·공개 응답 누출(민수 계정) | `/api/areas/euljiro/friend-places`, `/api/places/pl_ej_04`, `/api/places/pl_ej_06`, `/api/seeder-places`, `/api/friends/usr_me/places` 응답에 `heldCount`·`unverifiedCount` 문자열 0건. 지역 목록의 "나" 행은 인증 visitCount 2만 보인다 — **C-5 통과** |
| `/m/[handle]` | M5 검사 때 확인한다 |

held > unverified 우선순위 하나만으로 두 값이 함께 있는 장소는 이번에 만들지 않았다(테스트 `records.test.ts`로만 확인, 미검증).

**판정: M4-BE 통과 유지.**


---

## 7. M4-FE·연결 지점 (2026-11-23 00:15~00:30, `_workspace/03_frontend-dev_M4.md` 기준)

- 환경: 격리 사본 `next start -p 3112`, headless Chrome 390×844.
- 스크립트: `/private/tmp/claude-501/-Users-nelcome-Downloads-a-go-to-place/02f2d790-a92a-482b-9c2e-86521f4ad11d/scratchpad/qa-scripts/m4fe.mjs`
- 사전 데이터(usr_me): ej_07 미인증 체크인 1건(API), ej_05 보류 Visit 1건(SQL 삽입), sn_06 방문 메모 "국물 진함"(SQL).

| 항목 | 결과 |
|---|---|
| S-05 전체 탭 | "내 맛집 / 연남 쌀국수 · 2회 방문 · 최근 11.06", "한 번 다녀온 곳 / 성수 화덕피자 · 1회 방문 · 최근 11.19 / 국물 진함", "방문 0회인 곳 / 을지로 골뱅이집 · 방문 기록을 확인하고 있어요(held) / 을지로 와인바 · 방문 0회 · 인증 전 기록 1건(unverified)". API 묶음·origin과 일치. 가로 스크롤 없음. `list_viewed(my_record)` — **REQ-02 AC-4·AC-5, REQ-12 AC-1, Q-12·Q-15 표시 통과** |
| 컬렉션 탭 | "컬렉션은 나만 볼 수 있어요", 빈 안내 → `+ 새 컬렉션` 시트(제안 칩 찐맛집·부모님 모시고, 공개 범위 UI 없음) → 만들기 → 목록에 이름만(숫자 없음). `list_viewed(collection)` — **REQ-09 AC-1·AC-3 통과** |
| 컬렉션 상세 | 넣기 → `POST …/items {placeId:pl_yn_06}` → 항목이 "2회 방문 · 최근 11.06" 형식 → 빼기 → `DELETE` — **REQ-09 AC-1 통과** |
| S-09 | 시작 화면(EX-08 문구 + 초기 기록자 5행, 정오표 C-05 형식) → 고르기(`?step=choose&area=seongsu`) → 성수 2곳 체크 → 연남으로 바꿔 1곳 더 체크(앞서 고른 것 유지) → "선택한 3곳 담기" → `POST /api/picks {placeIds:[sn_01,sn_09,yn_10]}` → `/records`. 0회 묶음에 3곳 "방문 0회". `places_imported{imported_count:3}` 1건 — **REQ-08 AC-1·AC-2·AC-5, 리더 기본값 2 통과** |
| 예외 | 페이지 예외 0건 |

### 7.1 수정 요청

| # | 담당 | 파일:행 | 문제 | 수정 방법 | 심각도 |
|---|---|---|---|---|---|
| m4fe-1 | frontend | `web/src/components/records/CollectionDetailScreen.tsx`(넣기 후보·항목 행 표기) | 같은 장소가 기록 탭과 컬렉션 상세에서 다르게 표기된다. 기록 탭은 held면 "방문 기록을 확인하고 있어요", unverified면 "방문 0회 · 인증 전 기록 1건"인데, 컬렉션 상세 넣기 후보에서는 둘 다 "방문 0회"다. 넣은 뒤 항목 행도 같다(`CollectionDetailResult` 항목에는 origin이 없다) | 넣기 후보는 이미 `/api/me/records` 행을 쓰므로 기록 탭의 `zeroRowText`를 재사용한다. 컬렉션 항목 행은 계약에 origin이 없으니 "방문 0회"를 유지하거나, 리더 판단으로 계약에 추가한다 | Minor |

### 7.2 판정

**M4 통과**(Minor m4fe-1).

### 7.3 m4fe-1 수정 확인 (00:45)

frontend가 `web/src/components/records/rows.ts`의 `recordRowText`·`zeroRowText`를 컬렉션 상세에서도 쓰도록 고쳤다(테스트 `REQ-09 AC-1: 컬렉션 상세에서 넣기·빼기…`에 표기 단언 추가). 코드와 테스트로 확인했고 브라우저 재현은 하지 않았다. **해소.**

# 03 frontend-dev — M4-FE 완료 메모

- 날짜: 2026-11-22
- 범위: REQ-02(AC-4·5), REQ-07(저장 장소 행), REQ-08, REQ-09, REQ-12(메모 표시), EX-03 대기 줄. S-05 기록 탭·컬렉션, S-09 가본 곳 고르기
- 기준: WF v3 S-05·S-09(정오표 C-05), api_contract v3.3 E절, 리더 결정 Q-12·Q-15, 리더 기본값 2(담은 뒤 /records)
- 계약 변경: 없음. 실제 M4 API 7개에 붙였다(v3.3의 `origin: 'held'`·`heldCount` 포함).

## 1. 만든 것 (`web/`)

| 파일 | 내용 |
|---|---|
| `src/app/(app)/records/page.tsx` + `src/components/records/RecordsScreen.tsx` | S-05 "기록"과 `( 전체 ) ( 컬렉션 )`(`?tab=collections`). 전체 탭은 장소당 1행을 "내 맛집" / "한 번 다녀온 곳" / "방문 0회인 곳"으로 묶는다. 행은 "장소명 · N회 방문 · 최근 MM.DD"이고, 메모가 있으면 아래에 회색 한 줄을 둔다. 행을 누르면 S-04. 0회 행은 `zeroRowText`가 정한다: held → "장소명 · 방문 기록을 확인하고 있어요"(Q-15), unverified → "장소명 · 방문 0회 · 인증 전 기록 N건"(Q-12), 그 밖 → "장소명 · 방문 0회". 빈 묶음은 제목째 숨긴다. 기록이 0건이면 "아직 기록이 없어요. 다녀온 곳이 있다면 아래 버튼으로 남겨 보세요" + `[ 가본 곳 고르기 ]`. 오프라인 대기 건이 있으면 위에 "연결되면 바로 기록할게요" 한 줄을 띄운다. 체크인이 반영되면 다시 읽는다. `list_viewed(my_record)`를 보낸다 |
| `src/components/records/CollectionsTab.tsx`, `NewCollectionSheet.tsx` | 컬렉션 목록(이름만, 숫자 없음). 안내 "컬렉션은 나만 볼 수 있어요". 빈 상태는 "컬렉션을 만들어 장소를 묶어 보세요" + `[ + 새 컬렉션 ]`. 시트는 "새 컬렉션", 제안 칩 (찐맛집)(부모님 모시고) 또는 직접 입력(20자에서 멈춤), 같은 안내, `[ 만들기 ]`(빈 이름이면 비활성). 공개 범위 선택 UI는 없다. 탭을 열면 `list_viewed(collection)` |
| `src/app/(app)/records/collections/[collectionId]/page.tsx` + `CollectionDetailScreen.tsx` | 컬렉션 상세: 항목도 "N회 방문" 형식이고 행마다 `[ 빼기 ]`. 아래에 내 기록 중 아직 넣지 않은 장소를 `[ 넣기 ]`로 둔다. 남의 컬렉션·없는 컬렉션(404)은 0-4 오류. `list_viewed(collection)`를 보낸다 |
| `src/app/(app)/pick/page.tsx` + `PickScreen.tsx` | S-09. 시작 화면: `<` "가본 곳 고르기", EX-08 문구, `[ 가본 곳 고르기 ]` `[ 친구 초대하기 ]`, 초기 기록자 "이름 · 장소 N회 · 최근 MM.DD"(행이 없으면 숨김). 고르기 화면(`?step=choose&area=`): 상권 칩과 체크박스 목록(탭만으로 고르고 키보드 입력 없음, 이미 내 기록인 곳은 체크된 채 비활성), "담은 곳은 '방문 0회'로 들어가요. 두 번 다녀오면 내 맛집이 돼요"(정오표 C-05②), `[ 선택한 N곳 담기 ]`(0곳이면 비활성, 진행 중 "담는 중이에요"). 실패하면 "담지 못했어요. 나중에 다시 시도하거나 친구를 초대해 보세요" + `[ 다시 시도 ]`. 시드 장소가 없으면 "이 동네는 아직 고를 수 있는 곳이 없어요" + `[ 친구 초대하기 ]`. 성공하면 /records. 상권을 바꿔도 고른 장소는 유지한다 |
| `src/components/records/{RecordRow,copy}.tsx/ts`, `src/lib/use-offline-pending.ts` | 행, 문구 모음, 오프라인 대기 건수 훅 |

## 2. 테스트·확인

- `tests/fe/records-pick.test.tsx`(DB 접근 없음)
  - `REQ-02 AC-4·AC-5`: 묶음·표기·장소당 1행·메모·list_viewed
  - `Q-15`: held 우선순위
  - S-05 빈 화면과 EX-03 대기 줄
  - `REQ-09 AC-1·AC-3`: 컬렉션 탭·안내·제안 칩으로 만들기, 공개 범위 UI 없음
  - 이름 20자, 컬렉션 빈 상태
  - `REQ-09 AC-1`: 상세 넣기·빼기
  - `EX-08·REQ-04 AC-7`: S-09 시작 화면과 초기 기록자
  - `REQ-08 AC-1·AC-2·AC-5`: 탭으로 고르고 담은 뒤 /records
  - 담기 실패, 시드 없음
- 실서버(scratchpad 복사본 `next start -p 3111`) + headless Chrome(390×844, `scratchpad/fe-scripts/m4_flow.mjs`)
  - 새 사용자 가입 → 제안 없음 → /pick 시작 화면 → `[ 가본 곳 고르기 ]` → 2곳 체크 → "선택한 2곳 담기" → /records
  - "방문 0회인 곳"에 "성수 골목국수 · 방문 0회"와 "성수 마라부엌 · 방문 0회"
  - 컬렉션 탭 빈 안내 → 새 컬렉션(찐맛집) 만들기
  - 이벤트: session_started(app), list_viewed(my_record), list_viewed(collection). picks 본문 `{"placeIds":["pl_sn_01","pl_sn_09"]}`
  - 가로 스크롤 없음, 예외 0

## 3. 리더 확인이 필요한 점(보수적으로 구현함)

1. **표기 차이**: 배정 메시지의 "성수 OO국수 · 4회 · 최근 11.05"와 WF S-05 표기 "4회 방문 · 최근 11.05"가 다르다. WF 표기를 썼다.
2. **빈 묶음 처리**: WF에 상태가 없어 빈 묶음은 제목째 숨긴다.
3. **컬렉션 장소 수 미표시**: 응답의 `placeCount`는 내 수치지만 WF에 없어 보이지 않는다.
4. **컬렉션 넣기 위치**: 넣기는 컬렉션 상세 아래 "내 기록 중 아직 넣지 않은 곳" 목록의 `[ 넣기 ]`로 했다(WF에 그림 없음). 기록 탭 행에서 바로 넣는 UI는 없다.
5. **컬렉션 실패 문구**: 컬렉션 만들기·넣기·빼기 실패는 0-4 문구로 처리한다.
6. **미인증 수 미표시**: 내 맛집·한 번 다녀온 곳 행의 `unverifiedCount`·`heldCount`는 보이지 않는다(Q-12·Q-15는 0회 묶음만 정함).

## 4. 전체 검증

- `npm run typecheck` 통과, `npm run lint` 통과, `forbidden_scan.py web/src web/prisma web/tests/fe` 166개 파일 위반 0건.
- `npm test`: 28파일 254개 중 253개 통과. 실패 1건은 backend 테스트 `tests/api/friends.test.ts:261`(REQ-03 AC-6 라우트 목록 검사)이다. backend가 M5 라우트 `friends/[userId]/places`를 새로 만들었는데 기대 목록에 넣지 않아서 생겼다. FE 변경과는 관계없고 backend에 알렸다.
- FE 테스트만(`npx vitest run --config vitest.fe.config.mts`): 모두 통과.

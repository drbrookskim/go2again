# 03 backend-dev — M4 기록 탭·컬렉션·가본 곳 고르기 완료 메모 (BE 몫)

- 날짜: 2026-11-22
- 포함 REQ: REQ-02 AC-4·AC-5, REQ-08 AC-1~5, REQ-09 AC-1~3, REQ-12 AC-1(표시), D-15-a(기록 탭의 미인증 표시)
- 계약 변경: **없음**(E절은 v3.1 그대로). 같은 날 v3.2.1에서 RATE_LIMITED 문구를 리더 결정대로 확정하고 `[결정 필요]`를 지웠다(M2 FE 영향).

## 1. 구현한 API

| API | 파일 | 서비스 |
|---|---|---|
| `GET /api/me/records` | `src/app/api/me/records/route.ts` | `src/server/services/records.ts` `getMyRecords` |
| `GET·POST /api/collections` | `src/app/api/collections/route.ts` | `src/server/services/collections.ts` |
| `GET /api/collections/{id}` | `src/app/api/collections/[collectionId]/route.ts` | `getCollection` |
| `POST /api/collections/{id}/items` | `src/app/api/collections/[collectionId]/items/route.ts` | `addCollectionItem` |
| `DELETE /api/collections/{id}/items/{placeId}` | `src/app/api/collections/[collectionId]/items/[placeId]/route.ts` | `removeCollectionItem` |
| `GET /api/seed-places?area=` | `src/app/api/seed-places/route.ts` | `src/server/services/picks.ts` `listSeedPlaces` |
| `POST /api/picks` | `src/app/api/picks/route.ts` | `pickPlaces` |

## 2. 규칙 반영

- **내 기록**(REQ-02 AC-4·AC-5):
  - 장소당 1행이다. 묶음은 인증 `visitCount`로만 나눈다: ≥2는 myPlaces, =1은 oncePlaces, 0은 zeroPlaces.
  - zeroPlaces의 `origin`은 미인증 체크인이 있으면 `unverified`, 담았으면 `picked`, 해제되지 않은 저장만 있으면 `saved`다. 겹치면 이 순서로 정한다.
  - 모든 행에 `unverifiedCount`(내 미인증 체크인 수)가 있다. 본인 응답에만 있고, 친구·공개 응답에는 넣지 않는다(C-5).
  - `memo`는 그 장소에서 메모가 있는 가장 최근 방문의 메모다(상태 무관). 없으면 null(REQ-12 AC-1).
  - 정렬: 각 묶음 안에서 lastVisitedAt ↓. 0회 묶음은 담은 시각·저장 시각·최근 미인증 시각 중 최댓값 ↓, 같으면 placeId.
  - 보류(held)만 있는 장소는 어느 묶음에도 넣지 않았다. 계약에 그 표시 규칙이 없어서다(해석).
- **가본 곳 고르기**(REQ-08):
  - 담기는 `PlaceStat(visitCount 0, pickedAt)`만 만든다. Visit·checkin_completed는 없다(AC-2).
  - 이미 PlaceStat이 있는 장소(방문했거나 이미 담음)는 건너뛰고 세지 않는다.
  - 1개 이상 담았을 때만 `places_imported(source=seed_pick, imported_count)`를 1회 기록한다(AC-5).
  - 담을 수 있는 장소는 `pickable` 시드 장소뿐이다. 없거나 고르기 목록 밖이면 404 `PLACE_NOT_FOUND`이고 아무것도 담지 않는다(전부 아니면 전무). 요청당 최대 100개.
  - `alreadyMine`은 PlaceStat(방문·담기)이 있는지로 정한다. 미인증 체크인만 있는 장소는 PlaceStat이 없어 false다.
  - 담은 장소에 처음 체크인하면 같은 PlaceStat 행이 visitCount 1이 된다(AC-4, M1의 upsert).
  - 담은 장소는 visitCount 0이라 지역 목록·장소 상세의 친구 기록에 나오지 않는다(AC-3). 친구 지도·공개 지도(M5)도 같은 visitCount ≥ 2 규칙으로 만든다.
- **컬렉션**(REQ-09):
  - 내 컬렉션만 다룬다. 남의 컬렉션은 조회·넣기·빼기 모두 404 `NOT_FOUND`이고 존재를 드러내지 않는다(AC-3). 공개 범위 필드는 없다.
  - 이름은 줄바꿈을 지우고 앞뒤 공백을 자른 뒤 1~20자(코드포인트)다. 어긋나면 `COLLECTION_NAME_INVALID`.
  - 넣을 수 있는 장소는 내 기록에 있는 곳뿐이다(PlaceStat, 해제 안 된 저장, 미인증 체크인 중 하나). 그 밖은 `PLACE_NOT_IN_RECORDS`. 이미 있으면 `added: false`.
  - 빼기는 항목이 없으면 `removed: false`다(멱등, 해석).
  - 컬렉션 항목도 내 visitCount·lastVisitedAt으로 "N회 방문" 형식을 보인다. 목록 정렬은 만든 순, 항목 정렬은 넣은 시각 ↓.

## 3. 테스트 결과

- `npm run typecheck` 통과 / `npm run lint` 통과 / forbidden_scan(src·prisma·scripts) 131개 파일 위반 0건.
- `tests/api/records.test.ts` 14개 통과. tech_design M4 테스트 10개가 모두 같은 이름으로 있다. 추가 테스트:
  - D-15-a 미인증 행과 unverifiedCount
  - origin 우선순위와 0회 정렬
  - 담기 오류(빈 배열, 없는 장소, 고르기 목록 밖, INVALID_AREA, 일부만 담지 않음)
  - 401
- 전체 `npm test`: 한 번은 FE 테스트 5개(tests/fe/app-chrome 등)가 실패했다. frontend가 같은 시각에 파일을 고치던 중이었던 것으로 보인다. 바로 다시 돌린 `vitest run tests/fe`는 12파일 98개 모두 통과했다. BE 테스트는 모두 통과다.

## 4. 남은 것

- REQ-08 AC-3의 친구 지도·공개 지도 부분은 M5 서비스가 생기면 같은 테스트에 이어서 넣는다.

## 5. 추가 반영 (2026-11-22)

- **tech_design v3.1 규칙**: 미인증 Visit이 있는 장소도 담기에서 건너뛴다. `alreadyMine`도 true다(`picks.ts` `placesAlreadyMine`). 테스트는 `REQ-08 AC-2: 미인증 Visit이 있는 장소는 담기에서 건너뛴다`.
- **Q-15(리더 결정, api_contract v3.3)**: 보류(held)만 있는 장소도 기록 탭 0회 묶음에 `origin: 'held'`로 남긴다.
  - 우선순위는 held > unverified > picked > saved다.
  - 모든 행에 `heldCount`(본인 응답 전용)를 담는다. 친구·공개 응답에는 없다.
  - 0회 묶음 정렬 키에 최근 보류 시각을 더했다.
  - 테스트 `Q-15: 보류만 있는 장소는 0회 묶음 origin=held, heldCount는 본인 응답에만`(records.test.ts 16개 통과)은 장소 상세 응답에 heldCount·unverifiedCount가 없는지도 단언한다.
- 2절의 "보류만 있는 장소는 묶음에서 뺀다"는 Q-15로 대체됐다.

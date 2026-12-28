# 설계 문서 템플릿

## docs/design/tech_design.md

```markdown
# 다시감 MVP 기술 설계 v{N}
근거: docs/planning/PRD_v{N}.md, docs/planning/wireframes_v{N}.md

## 1. 스택과 결정 기록
| 결정 | 선택 | 대안 | 이유 |
|---|---|---|---|

## 2. 데이터 모델
(Prisma 스키마 초안 + 각 모델의 연결 REQ)
- 금지 필드 확인: rating, stars, likeCount, followerCount, rank 없음  <!-- forbidden-ok: 금지 필드 점검 문장 -->

## 3. 도메인 규칙
| 규칙 | 상수/조건 | 위치 | REQ / 예외 정책 ID |
|---|---|---|---|
| 승격 기준 | visit_count >= 2 | src/domain/visit.ts | REQ-02 |
| 비정상 체크인 | 같은 사용자·장소 최소 간격 {N}시간 | src/domain/visit.ts | REQ-10 |
| 위치 검증 반경 | {N}m | src/domain/visit.ts | REQ-01 |

## 4. 화면 ↔ 라우트
| 화면 ID | URL | 인증 | 호출 API | 발생 이벤트 |
|---|---|---|---|---|

## 5. 모듈 목록 (구현 단계 작업 단위)
| 모듈 | 포함 REQ | 담당 | 산출 파일 | 완료 조건(테스트) | 의존 |
|---|---|---|---|---|---|
| M0 기반 | - | backend + frontend | ... | 빌드·시드 성공 | - |

## 6. 외부 연동 어댑터
| 어댑터 | MVP 구현 | 교체 대상 |
|---|---|---|
| PlaceProvider | 시드 JSON | 카카오 로컬 API |
| ReceiptVerifier | 스텁(사진 저장) | OCR API |

## 7. 열린 질문
```

## docs/design/api_contract.md

```markdown
# API 계약 v{N}
응답 형식: { "data": ..., "error": null | { "code": string, "message": string } }

### POST /api/checkins  (REQ-01, REQ-02, REQ-10)
요청: { "placeId": "pl_123", "method": "location" | "receipt", "lat"?: number, "lng"?: number, "receiptImageId"?: string, "memo"?: string }
응답 200: { "data": { "visitId": "...", "placeId": "...", "visitCount": 2, "lastVisitedAt": "2026-11-22T12:00:00Z", "promoted": true, "status": "counted" | "held" } }
오류: 400 LOCATION_TOO_FAR, 400 PLACE_REQUIRED, 401 UNAUTHENTICATED
이벤트: checkin_completed(place_id, visit_count, method)
비고: lat/lng는 거리 검증 후 버린다(저장 금지)
```

API마다 위 블록 하나. 공용 타입은 `web/src/types/api.ts`에 같은 이름으로 정의한다.

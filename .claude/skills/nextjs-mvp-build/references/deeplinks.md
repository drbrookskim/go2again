# 외부 지도 딥링크

다시감은 길찾기·영업시간·예약을 직접 하지 않는다(보완재). 장소 상세의 외부 지도 버튼은 아래 **웹 URL**을 쓴다. 웹 URL은 모바일에서 앱이 깔려 있으면 앱으로, 없으면 웹으로 열리므로 앱 스킴(`nmap://`, `kakaomap://`)보다 안전하다.

| 대상 | URL 형식 | 비고 |
|---|---|---|
| 네이버 지도 | `https://map.naver.com/p/search/{encodeURIComponent(장소명 + ' ' + 상권)}` | 검색 결과로 연결 |
| 카카오맵 | `https://map.kakao.com/link/search/{encodeURIComponent(장소명)}` | 검색 결과로 연결 |
| 구글 지도 | `https://www.google.com/maps/search/?api=1&query={encodeURIComponent(장소명 + ' ' + 상권)}` | 공식 Maps URLs 형식(2026-11-22 architect 확인) |
| 카카오맵(좌표 보유 시) | `https://map.kakao.com/link/map/{encodeURIComponent(장소명)},{lat},{lng}` | 장소 좌표는 공개 정보라 사용 가능(사용자 위치 아님) |

구현 규칙:
- `src/lib/deeplink.ts`에서만 만든다. 화면에서 URL을 직접 조립하지 않는다.
- 버튼을 누르면 `external_map_opened(place_id, provider)`를 기록한다(K-06 결정 완료 시점).
- architect는 구현 전에 URL 형식이 지금도 동작하는지 한 번 확인하고, 바뀌었으면 이 문서를 고친다.

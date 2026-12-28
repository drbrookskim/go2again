// 가게별 실제 위경도(WGS84) 조회 테이블 — places.json을 단일 소스로 사용한다.
// (/api/areas/.../friend-places 응답 계약에 lat/lng를 추가하지 않고 지도 핀을 실제 건물 위에 투영하기 위함)
import placesJson from '../../prisma/seed-data/places.json';

export type LatLng = { lat: number; lng: number };

const COORDS_BY_ID: Record<string, LatLng> = {};
for (const p of placesJson as Array<{ id: string; lat: number; lng: number }>) {
  COORDS_BY_ID[p.id] = { lat: p.lat, lng: p.lng };
}

export function getPlaceCoords(placeId: string): LatLng | null {
  return COORDS_BY_ID[placeId] ?? null;
}

export function projectFromBbox(
  lat: number,
  lng: number,
  bbox: { south: number; west: number; north: number; east: number },
  mapW: number,
  mapH: number,
): [number, number] {
  const x = ((lng - bbox.west) / (bbox.east - bbox.west)) * mapW;
  const y = ((bbox.north - lat) / (bbox.north - bbox.south)) * mapH;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

// PlaceProvider 어댑터(tech_design 6절). MVP는 시드 Place 테이블을 조회한다. 키가 생기면 KakaoPlaceProvider로 교체.
import type { Place } from '@prisma/client';
import type { Area, MvpArea, PlaceSummary } from '@/types/api';
import { haversineMeters } from '@/domain/geo';
import { prisma } from '@/server/db';

export interface PlaceProvider {
  /** 반경 안 장소를 가까운 순으로 최대 limit개. 거리 값은 돌려주지 않는다 */
  nearby(lat: number, lng: number, radiusM: number, limit: number): Promise<PlaceSummary[]>;
  search(q: string, limit: number): Promise<PlaceSummary[]>;
  getById(id: string): Promise<Place | null>;
  listPickable(area: MvpArea | 'all'): Promise<PlaceSummary[]>;
}

export function toPlaceSummary(
  p: Pick<Place, 'id' | 'name' | 'area' | 'category'> & { address?: string | null },
): PlaceSummary {
  return {
    placeId: p.id,
    name: p.name,
    area: p.area as Area,
    category: p.category,
    ...(p.address ? { address: p.address } : {}),
  };
}

// 반경 바깥을 DB에서 넉넉한 사각형으로 먼저 거른 뒤 하버사인(R=6,371km)으로 확정한다.
// 사각형은 하버사인 기준 1도 길이(≈111,195m)보다 작게 잡아 경계 장소를 잘라 내지 않도록 여유를 둔다.
const M_PER_DEG_LAT = 111_000;
const PREFILTER_MARGIN = 1.2;

export class SeedPlaceProvider implements PlaceProvider {
  constructor(private readonly db = prisma) {}

  async nearby(lat: number, lng: number, radiusM: number, limit: number): Promise<PlaceSummary[]> {
    const dLat = (radiusM * PREFILTER_MARGIN) / M_PER_DEG_LAT;
    const dLng = (radiusM * PREFILTER_MARGIN) / (M_PER_DEG_LAT * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
    const rows = await this.db.place.findMany({
      where: { lat: { gte: lat - dLat, lte: lat + dLat }, lng: { gte: lng - dLng, lte: lng + dLng } },
    });
    return rows
      .map((p) => ({ p, d: haversineMeters({ lat, lng }, { lat: p.lat, lng: p.lng }) }))
      .filter((x) => x.d <= radiusM)
      .sort((a, b) => a.d - b.d || a.p.id.localeCompare(b.p.id))
      .slice(0, limit)
      .map((x) => toPlaceSummary(x.p));
  }

  async search(q: string, limit: number): Promise<PlaceSummary[]> {
    const term = q.trim();
    if (!term) return [];
    const rows = await this.db.place.findMany({
      where: { name: { contains: term, mode: 'insensitive' } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map(toPlaceSummary);
  }

  getById(id: string): Promise<Place | null> {
    return this.db.place.findUnique({ where: { id } });
  }

  async listPickable(area: MvpArea | 'all'): Promise<PlaceSummary[]> {
    const rows = await this.db.place.findMany({
      where: area === 'all' ? { pickable: true } : { area, pickable: true },
      orderBy: area === 'all' ? [{ area: 'asc' }, { name: 'asc' }, { id: 'asc' }] : [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toPlaceSummary);
  }
}

let instance: PlaceProvider | null = null;
export function getPlaceProvider(): PlaceProvider {
  instance ??= new SeedPlaceProvider();
  return instance;
}

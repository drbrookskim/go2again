import type { MvpArea } from '@/types/api';
import suwonAll from './suwon_all.json';
import suwon from './suwon.json';
import suwonStation from './suwon_station.json';
import suwonSamsung from './suwon_samsung.json';
import suwonGwonseon from './suwon_gwonseon.json';
import suwonIngye from './suwon_ingye.json';
import suwonYeongtong from './suwon_yeongtong.json';
import seongsu from './seongsu.json';
import yeonnam from './yeonnam.json';
import euljiro from './euljiro.json';

export type OsmPoint = [number, number];

export type OsmPolygon = {
  n?: string;
  p: OsmPoint[];
};

export type OsmLine = {
  n?: string;
  t?: number; // 1: primary/trunk/motorway, 2: secondary/tertiary, 3: residential/unclassified, 4: pedestrian/living_street, 5: service
  br?: number; // 1: 고가도로·교량 (OSM bridge/viaduct/layer>0)
  tn?: number; // 1: 지하차도·터널 (OSM tunnel/layer<0)
  lk?: number; // 1: 연결램프 (OSM *_link)
  w?: number; // 실제 width/lanes 기반 추정 폭(m)
  p: OsmPoint[];
};

export type OsmBuildingKind = 'apt' | 'sch' | 'hos' | 'com' | 'pub';

export type OsmBuilding = {
  h: number; // 실제 height / building:levels 기반 돌출 높이
  k?: OsmBuildingKind;
  n?: string;
  p: OsmPoint[];
};

export type OsmStation = {
  name: string;
  x: number;
  y: number;
};

export type OsmDistrict = {
  name: string;
  x: number;
  y: number;
};

export type OsmStreetLabel = {
  name: string;
  x: number;
  y: number;
  t?: number;
  angle?: number;
};

export type OsmLandmark = {
  name: string;
  k: 'sch' | 'hos' | 'mkt' | 'park' | 'pub' | 'uni';
  x: number;
  y: number;
};

export type OsmAreaMap = {
  area: MvpArea;
  label: string;
  source: string;
  fetchedAt: string;
  bbox: { south: number; west: number; north: number; east: number };
  coreBbox?: { south: number; west: number; north: number; east: number };
  coreZoom?: number;
  size: [number, number];
  counts: {
    buildings: number;
    buildingsTotal: number;
    roads: number;
    bridges?: number;
    tunnels?: number;
    railways?: number;
    waterways: number;
    waterPolys: number;
    parks: number;
    stations: number;
    districts?: number;
    landmarks?: number;
  };
  parks: OsmPolygon[];
  waterPolys: OsmPolygon[];
  waterways: OsmLine[];
  railways?: OsmLine[];
  roads: OsmLine[];
  buildings: OsmBuilding[];
  stations: OsmStation[];
  districts?: OsmDistrict[];
  streetLabels: OsmStreetLabel[];
  landmarks?: OsmLandmark[];
};

export const OSM_MAPS: Record<MvpArea, OsmAreaMap> = {
  suwon_all: suwonAll as unknown as OsmAreaMap,
  suwon: suwon as unknown as OsmAreaMap,
  suwon_station: suwonStation as unknown as OsmAreaMap,
  suwon_samsung: suwonSamsung as unknown as OsmAreaMap,
  suwon_gwonseon: suwonGwonseon as unknown as OsmAreaMap,
  suwon_ingye: suwonIngye as unknown as OsmAreaMap,
  suwon_yeongtong: suwonYeongtong as unknown as OsmAreaMap,
  seongsu: seongsu as unknown as OsmAreaMap,
  yeonnam: yeonnam as unknown as OsmAreaMap,
  euljiro: euljiro as unknown as OsmAreaMap,
};

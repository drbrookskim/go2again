// REQ-07 외부 지도 딥링크(D-08, tech_design 6.1)
import { describe, expect, test } from 'vitest';
import { EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS, buildExternalMapUrl, searchQueryFor } from '@/lib/deeplink';

const seongsu = { name: '성수 골목국수', area: 'seongsu' as const, lat: 37.5446, lng: 127.0559, address: '서울 성동구 성수동' };

describe('외부 지도 딥링크', () => {
  test('REQ-07 AC-3: deeplink 3종 URL 형식(naver·kakao·google)', () => {
    expect(EXTERNAL_MAP_TARGETS).toEqual(['naver', 'kakao', 'google']);
    expect(buildExternalMapUrl('naver', seongsu)).toBe(
      `https://map.naver.com/p/search/${encodeURIComponent('성수 골목국수 서울 성수')}`,
    );
    expect(buildExternalMapUrl('kakao', seongsu)).toBe(
      `https://map.kakao.com/link/map/${encodeURIComponent('성수 골목국수')},37.5446,127.0559`,
    );
    expect(buildExternalMapUrl('google', seongsu)).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('성수 골목국수 서울 성수')}`,
    );
  });

  test('REQ-07 AC-3: kakaoPlaceId가 있으면 좌표 핀 대신 실제 카카오 장소 페이지 URL', () => {
    expect(
      buildExternalMapUrl('kakao', {
        name: '유치회관 (본점)',
        area: 'suwon_ingye',
        lat: 37.258769,
        lng: 127.032186,
        kakaoPlaceId: '10684837',
      }),
    ).toBe('https://place.map.kakao.com/10684837');
  });

  test('REQ-07 AC-3: 좌표가 없으면 카카오맵은 검색 URL', () => {
    expect(buildExternalMapUrl('kakao', { name: '연남 작은집', area: 'yeonnam' })).toBe(
      `https://map.kakao.com/link/search/${encodeURIComponent('연남 작은집 서울 연남')}`,
    );
  });

  test('REQ-07: 상권 밖 장소는 주소의 구 이름을, 주소가 없으면 장소명만 붙인다', () => {
    expect(searchQueryFor({ name: '망원 빵집', area: 'outside', address: '서울 마포구 망원동 1' })).toBe('망원 빵집 마포구');
    expect(searchQueryFor({ name: '망원 빵집', area: 'outside', address: null })).toBe('망원 빵집');
  });

  test('REQ-07: 등록된 상호명의 괄호 지점·관·지역·본점 중복 수식어를 정제한다', () => {
    expect(searchQueryFor({ name: '남문 삼춘옥', area: 'suwon', address: null })).toBe('수원 삼춘옥');
    expect(searchQueryFor({ name: '남문 삼춘옥 본점', area: 'suwon', address: null })).toBe('수원 삼춘옥');
    expect(searchQueryFor({ name: '남문통닭', area: 'suwon', address: null })).toBe('수원 남문통닭');
    expect(searchQueryFor({ name: '가보정 (본점)', area: 'suwon_ingye', address: '경기 수원시 팔달구 장다리로 282' })).toBe(
      '수원 가보정',
    );
    expect(searchQueryFor({ name: '가보정 (3관)', area: 'suwon_ingye', address: '경기 수원시 팔달구 장다리로 282' })).toBe(
      '수원 가보정',
    );
    expect(
      searchQueryFor({ name: '본수원갈비 (수원인계점)', area: 'suwon_ingye', address: '경기 수원시 팔달구 권광로180번길 26' }),
    ).toBe('본수원갈비');
    expect(
      searchQueryFor({ name: '느린마을양조장 (수원인계점)', area: 'suwon_ingye', address: '경기 수원시 팔달구 인계로166번길 48-21' }),
    ).toBe('수원 느린마을양조장');
    expect(searchQueryFor({ name: '수원닭발', area: 'suwon_ingye', address: null })).toBe('수원닭발');
    expect(
      searchQueryFor({ name: '역전할머니맥주 수원망포역점', area: 'suwon_yeongtong', address: '경기 수원시 영통구 영통로214번길 21' }),
    ).toBe('역전할머니맥주 수원망포역점');
    expect(buildExternalMapUrl('kakao', { name: '남문 삼춘옥', area: 'suwon', lat: 0, lng: 0 })).toBe(
      `https://map.kakao.com/link/search/${encodeURIComponent('수원 삼춘옥')}`,
    );
  });

  test('REQ-07: 버튼 문구는 WF 0-3 그대로', () => {
    expect(EXTERNAL_MAP_TARGETS.map((t) => EXTERNAL_MAP_LABELS[t])).toEqual(['네이버 지도', '카카오맵', '구글 지도']);
  });
});

// E2E REQ-01·REQ-02: dev 로그인 → 위치 체크인(시드에 3일 전 1회) → 2회째 승격 모달 → 기록 탭 '내 맛집'
// 시드: usr_me는 pl_sn_06(성수 화덕피자)을 3일 전 1회 방문(4시간 규칙 밖). 오늘 위치 체크인 1회로 2회째가 된다.
import { expect } from '@playwright/test';
import { db, events, loginAs, test } from './helpers';

const SN_06 = { latitude: 37.549092, longitude: 127.060432 };

test('E2E REQ-01·REQ-02: dev 로그인 → 위치 체크인 2회(4시간 간격 시드) → 승격 모달', async ({ page, context }) => {
  const since = new Date();
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(SN_06);

  const before = await db().placeStat.findUnique({ where: { userId_placeId: { userId: 'usr_me', placeId: 'pl_sn_06' } } });
  expect(before?.visitCount).toBe(1);

  await loginAs(page, 'usr_me');
  await expect(page.getByText('성수 · 친구가 다시 간 곳')).toBeVisible();

  // 3탭: CTA → 현재 위치 → 후보 선택
  await page.getByRole('button', { name: '다녀왔어요', exact: true }).click();
  await expect(page.getByText('어디서 다녀왔다고 알려 드릴까요?')).toBeVisible();
  // REQ-01 AC-1: 위치 없이도 기록할 수 있게 영수증 선택지가 늘 함께 보인다(WF S-02 문구 '영수증')
  await expect(page.getByRole('button', { name: '영수증', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /현재 위치/ }).click();
  await expect(page.getByText('근처에 이런 곳이 있어요')).toBeVisible();
  await page.getByRole('button', { name: '성수 화덕피자 선택' }).click();

  // S-03 승격(REQ-02 AC-2)
  const modal = page.getByTestId('checkin-result');
  await expect(modal.getByText('2번째 방문이에요!')).toBeVisible();
  await expect(modal.getByText('공유한 내 맛집에 올라갔어요')).toBeVisible();
  await expect(modal.getByText(/^성수 화덕피자 · 2회 방문 · 최근 \d{2}\.\d{2}$/)).toBeVisible();
  await modal.getByRole('button', { name: '확인', exact: true }).click();
  await expect(modal).toHaveCount(0);

  // 기록 탭: 장소별 1행, '내 맛집' 묶음(REQ-02 AC-4)
  await page.getByRole('link', { name: '기록', exact: true }).click();
  const mine = page.getByRole('region', { name: '공유한 내 맛집' });
  await expect(mine.getByText(/^성수 화덕피자 · 2회 방문 · 최근/)).toBeVisible();
  await expect(page.getByText(/성수 화덕피자/)).toHaveCount(1);

  // 서버 집계·계측
  const after = await db().placeStat.findUnique({ where: { userId_placeId: { userId: 'usr_me', placeId: 'pl_sn_06' } } });
  expect(after?.visitCount).toBe(2);
  const completed = await events('checkin_completed', since);
  expect(completed).toHaveLength(1);
  expect(completed[0].props).toMatchObject({ place_id: 'pl_sn_06', method: 'location', visit_count: 2, is_promoted: true, tap_count: 3 });
  expect(JSON.stringify(completed[0].props)).not.toMatch(/lat|lng|37\.54|127\.06/);
  const started = await events('checkin_started', since);
  expect(started.map((e) => e.props.entry_point)).toEqual(['home']);
});

// E2E REQ-03·REQ-04: 초대 링크 가입 → 맞팔하기(1탭 즉시 맞팔, C-01) → 성수 목록에 초대자 내 맛집
import { expect } from '@playwright/test';
import { events, signUpAs, test } from './helpers';

test('E2E REQ-03·REQ-04: 초대 링크 가입 → 맞팔하기 → 성수 목록에 초대자 내 맛집', async ({ page }) => {
  const since = new Date();
  // 민수의 초대 링크(시드 초대 코드 iv_k3m9)
  await page.goto('/invite/iv_k3m9?utm_source=invite&utm_medium=link&utm_campaign=iv_k3m9');
  await expect(page).toHaveURL(/\/welcome/);
  await expect(page.getByText('친구가 세 번 간 집.')).toBeVisible();
  await page.getByRole('link', { name: '시작하기', exact: true }).click();
  await signUpAs(page, 'E2E초대');

  // S-10 가입 후: 초대자 맞팔 제안
  await expect(page.getByText('민수 님이 초대했어요')).toBeVisible();
  await page.getByRole('button', { name: '맞팔하기', exact: true }).click();
  await expect(page.getByText('민수 님과 친구가 됐어요')).toBeVisible();
  await expect(page).toHaveURL(/\/pick/);

  // 홈 성수 목록에 민수의 내 맛집(REQ-04 AC-2)
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await page.getByRole('button', { name: '성수', exact: true }).click();
  const list = page.getByTestId('friend-places');
  await expect(list.getByText(/민수 \d+회/).first()).toBeVisible();
  await expect(list.getByText('성수 골목국수')).toBeVisible();
  // REQ-04 AC-4: 처음에는 5곳 이하만 보인다
  const rows = await list.locator(':scope > li').count();
  expect(rows).toBeGreaterThan(0);
  expect(rows).toBeLessThanOrEqual(5);

  // 친구 탭에 민수(숫자 없음)
  await page.getByRole('link', { name: '친구', exact: true }).click();
  await expect(page).toHaveURL(/\/friends$/);
  await expect(page.locator('a[href="/friends/usr_minsu"]')).toContainText('민수');
  await expect(page.locator('a[href="/friends/usr_minsu"]')).not.toContainText(/\d/);

  // 계측: signup_completed(ref=invite) 1회, friend_connected(invite_link) 1회
  const signups = await events('signup_completed', since);
  expect(signups).toHaveLength(1);
  expect(signups[0].props).toMatchObject({ ref: 'invite', utm_source: 'invite', utm_medium: 'link', utm_campaign: 'iv_k3m9' });
  const connected = await events('friend_connected', since);
  expect(connected).toHaveLength(1);
  expect(connected[0].props).toMatchObject({ friend_id: 'usr_minsu', channel: 'invite_link' });
  expect(connected[0].props.user_id).toBe(signups[0].props.user_id);
});

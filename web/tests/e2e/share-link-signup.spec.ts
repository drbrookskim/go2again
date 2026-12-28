// E2E REQ-05·REQ-06: 링크 공개(직접 켬) → 공유 링크 → 비회원 열람 → 가입 → signup_completed ref=share, K-05 anon_id 연결
import { devices, expect } from '@playwright/test';
import { E2E_BASE_URL } from '../../playwright.config';
import { events, loginAs, signUpAs, test, watchConsole } from './helpers';

test('E2E REQ-05·REQ-06: 링크 공개 → 비회원 열람 → 가입 → signup_completed ref=share', async ({ page, browser, consoleIssues }) => {
  const since = new Date();

  // 1) usr_me가 링크 공개로 직접 켠다(기본은 친구 공개, D-01)
  // macOS Chrome은 headless에서도 navigator.share가 OS 공유 UI를 띄워 렌더러가 멈출 수 있다(3회차 실행에서 3분 정지).
  // 공유 시트를 없애 src/lib/share.ts의 대체 경로(복사 → 링크 입력칸)로 가게 한다. 링크 URL은 API 응답으로 확인한다.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  await loginAs(page, 'usr_me');
  await page.goto('/me/visibility');
  await expect(page.getByRole('radio', { name: '친구 공개' })).toBeChecked();
  const makeLink = page.getByRole('button', { name: '공유한 내 맛집 지도 링크 만들기' });
  await expect(makeLink).toBeDisabled();
  // (a) 공개 범위 저장(PATCH) 응답을 기다린 뒤 누른다(저장 중에는 버튼이 비활성, QA M6)
  const [patched] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/me/visibility') && r.request().method() === 'PATCH'),
    page.getByRole('radio', { name: '링크 공개' }).check(),
  ]);
  expect(patched.ok()).toBe(true);
  await expect(makeLink).toBeEnabled();
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/share-links') && r.request().method() === 'POST'),
    makeLink.click(),
  ]);
  const url: string = (await res.json()).data.url;
  expect(url).toMatch(/\/m\/[^?]+\?utm_source=share&utm_medium=link&utm_campaign=[^&]+&ref=/);

  // (b) 화면이 링크를 건넨다: 복사 토스트 또는 링크 입력칸 중 하나. 입력칸이면 값이 API url과 같아야 한다
  const copied = page.getByText('링크를 복사했어요');
  const linkInput = page.getByRole('textbox', { name: '공유한 내 맛집 지도 링크' });
  await expect(copied.or(linkInput)).toBeVisible();
  let handed: string;
  if (await linkInput.isVisible()) {
    handed = await linkInput.inputValue();
    expect(handed).toBe(url);
  } else {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: E2E_BASE_URL });
    handed = await page.evaluate(() => navigator.clipboard.readText());
    expect(handed).toBe(url);
  }
  // 비회원은 화면이 건넨 링크로 이동한다
  const shareUrl = new URL(handed);

  // 2) 비회원(새 브라우저 컨텍스트)이 링크를 연다: 로그인 없이 목록·랜딩·가입 버튼, 탭바 없음
  const anon = await browser.newContext({ ...devices['Pixel 7'], baseURL: E2E_BASE_URL, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  watchConsole(anon, consoleIssues); // 비회원 컨텍스트도 수집
  const guest = await anon.newPage();
  await guest.goto(`${shareUrl.pathname}${shareUrl.search}`);
  await expect(guest.getByText('나 님의 공유한 내 맛집')).toBeVisible();
  await expect(guest.getByText('두 번 이상 다시 간 곳이에요')).toBeVisible();
  await expect(guest.getByText(/ · \d+회 방문 · 최근 \d{2}\.\d{2}$/).first()).toBeVisible();
  await expect(guest.getByRole('navigation', { name: '하단 탭' })).toHaveCount(0);

  // 3) 가입
  await guest.getByRole('link', { name: '다시감 시작하기' }).click();
  await expect(guest).toHaveURL(/\/welcome/);
  await guest.getByRole('link', { name: '시작하기', exact: true }).click();
  await signUpAs(guest, 'E2E공유');
  await expect(guest.getByText('나 님에게 맞팔 요청을 보낼까요?')).toBeVisible(); // D-09
  await guest.getByRole('button', { name: '요청 보내기', exact: true }).click();
  await expect(guest).toHaveURL(/\/pick/);

  // 4) 계측: share_link_opened(비회원) → signup_completed(ref=share), 같은 anon_id(K-05)
  const opened = (await events('share_link_opened', since)).filter((e) => e.props.is_member === false);
  expect(opened).toHaveLength(1);
  expect(opened[0].props).toMatchObject({
    link_owner_id: 'usr_me',
    utm_source: 'share',
    utm_medium: 'link',
    utm_campaign: shareUrl.searchParams.get('utm_campaign'),
  });
  const signups = await events('signup_completed', since);
  expect(signups).toHaveLength(1);
  expect(signups[0].props).toMatchObject({ ref: 'share', utm_source: 'share', utm_medium: 'link' });
  expect(signups[0].props.anon_id).toBeTruthy();
  expect(signups[0].props.anon_id).toBe(opened[0].props.anon_id);

  // 5) 나만 보기로 되돌리면 같은 링크는 EX-10(바뀐 뒤 상태 토스트)
  await page.getByRole('radio', { name: '나만 보기' }).check();
  await expect(page.getByText('친구에게도 보이지 않아요')).toBeVisible();
  await guest.goto(`${shareUrl.pathname}${shareUrl.search}`);
  await expect(guest.getByText('지금은 볼 수 없는 지도예요')).toBeVisible();
  await anon.close();
});

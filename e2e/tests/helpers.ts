import { expect, type Browser, type Page } from '@playwright/test';

export const PASSWORD = 'demo1234';
export const USERS = {
  requester1: 'requester1@demo.local',
  requester2: 'requester2@demo.local',
  officer: 'officer@demo.local',
  head: 'head@demo.local',
} as const;

export const MATERIAL_ID: Record<string, number> = {
  'ST-001': 1, 'ST-002': 2, 'PP-001': 3, 'ST-004': 4, 'IT-003': 12,
};

export async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(PASSWORD);
  await page.getByTestId('login-submit').click();
  const home = email.startsWith('officer')
    ? /\/officer\/requisitions/
    : email.startsWith('head')
      ? /\/head\/dashboard/
      : /\/requisitions\/new/;
  await expect(page).toHaveURL(home);
}

/** New browser context (separate localStorage = separate logged-in user). */
export async function loginInNewContext(browser: Browser, email: string) {
  const context = await browser.newContext({ locale: 'th-TH', timezoneId: 'Asia/Bangkok', recordVideo: { dir: 'test-results/videos' } });
  const page = await context.newPage();
  await login(page, email);
  return { context, page };
}

export function card(page: Page, code: string) {
  return page.locator(`[data-testid="material-card"][data-code="${code}"]`);
}

/** Search for a material on S-02 and return its card. */
export async function findMaterial(page: Page, code: string, search: string) {
  await page.getByTestId('material-search').fill(search);
  const c = card(page, code);
  await expect(c).toBeVisible();
  return c;
}

export async function addToCart(page: Page, code: string, search: string, qty: number) {
  const c = await findMaterial(page, code, search);
  await c.getByTestId('add-to-cart').click();
  await c.getByTestId('qty-input').fill(String(qty));
  await expect(page.getByTestId(`cart-qty-${MATERIAL_ID[code]}`)).toHaveText(new RegExp(`^${qty}\\s`));
}

export async function chooseRoom(page: Page, roomLabel = 'SC2-201', otherLocation?: string) {
  await page.getByTestId('review-type-card-ROOM_ACTIVITY').click({ position: { x: 6, y: 6 } });
  await page.getByTestId('room-select').click();
  await page.getByRole('option', { name: roomLabel }).click();
  if (otherLocation) await page.getByTestId('other-location').fill(otherLocation);
}

export async function pickSelectOption(page: Page, id: string, value: string) {
  await page.getByTestId(id).click();
  await page.getByRole('listbox').locator(`[data-option-value="${value}"]`).click();
}

export async function pickCalendarDate(page: Page, id: string, date: string) {
  await page.getByTestId(id).click();
  const calendar = page.getByRole('dialog', { name: 'ปฏิทินเลือกวันที่' });
  const view = calendar.locator('[data-view-month]');
  const month = date.slice(0, 7);
  for (let index = 0; index < 24; index += 1) {
    const current = (await view.getAttribute('data-view-month'))!;
    if (current === month) break;
    await calendar.getByRole('button', { name: current > month ? 'เดือนก่อนหน้า' : 'เดือนถัดไป' }).click();
  }
  await calendar.locator(`button[data-date="${date}"]`).click();
}

export async function confirmModal(page: Page) {
  await page.getByTestId('confirm-modal-confirm').click();
  await expect(page.getByTestId('confirm-modal')).toBeHidden();
}

export async function openReview(page: Page) {
  const cartToggle = page.getByTestId('cart-toggle');
  if (await cartToggle.isVisible() && (await cartToggle.getAttribute('aria-expanded')) === 'false') {
    await cartToggle.click();
  }
  await page.getByTestId('go-review').click();
  await expect(page).toHaveURL(/\/requisitions\/new\/review/);
}

export async function signReview(page: Page) {
  await page.getByRole('button', { name: 'เซ็นลายเซ็น', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'เซ็นลายเซ็น' });
  const pad = dialog.getByRole('img', { name: 'ช่องเซ็นลายเซ็น' });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.65);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.28, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.58, box.y + box.height * 0.62, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.76, box.y + box.height * 0.4, { steps: 5 });
  await page.mouse.up();
  await dialog.getByRole('button', { name: 'ใช้ลายเซ็น' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('review-signature-warning')).toHaveCount(0);
}

/** Sign and submit the reviewed draft, then return the requisition number. */
export async function submitReview(page: Page) {
  if (await page.getByTestId('review-signature-warning').count()) await signReview(page);
  await page.getByTestId('review-submit').click();
  await expect(page).toHaveURL(/\/requisitions\/\d+$/);
  const number = (await page.getByTestId('req-number').textContent())!.match(/REQ-\d{6}-\d{4}/)![0];
  return number;
}

/** Open the bell and click the newest notification whose text matches. */
export async function openNotification(page: Page, text: RegExp | string) {
  await page.reload(); // polling is 30 s; a reload fetches immediately
  await page.getByTestId('notification-bell').click();
  const item = page.getByTestId('notification-item').filter({ hasText: text }).first();
  await expect(item).toBeVisible();
  await item.click();
}

export const futureDate = (days = 14) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
};

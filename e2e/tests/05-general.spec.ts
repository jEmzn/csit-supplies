import { expect, test } from '@playwright/test';
import { login, USERS } from './helpers';

const ENUMS = /\b(PENDING|ACKNOWLEDGED|PREPARED|CANCELLED|ROOM_ACTIVITY|OFFICIAL|REQUESTER|OFFICER|DONE)\b/;

test.describe('General checklist', () => {
  test('no raw English enum values and dates are in Buddhist era', async ({ page }) => {
    await login(page, USERS.officer);
    for (const path of ['/officer/requisitions', '/officer/purchase-requests', '/officer/stock', '/officer/reports/monthly']) {
      await page.goto(path);
      await expect(page.getByTestId('page-title')).toBeVisible();
      await page.waitForLoadState('networkidle');
      const text = await page.locator('main').innerText();
      expect(text, `enum leaked on ${path}`).not.toMatch(ENUMS);
    }
    await page.goto('/officer/requisitions');
    await page.getByTestId('tab-ALL').click();
    await expect(page.locator('main')).toContainText('2569');
  });

  test('pages fit a 360px phone without horizontal scrolling and without console errors', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'th-TH' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && /CORS|Failed to fetch/i.test(m.text())) errors.push(m.text()); });
    await login(page, USERS.requester1);
    for (const path of ['/requisitions/new', '/requisitions/mine', '/purchase-requests/new', '/purchase-requests/mine']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    }
    await page.getByTestId('menu-toggle').click();
    await expect(page.getByTestId('mobile-nav')).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  });
});

import { expect, test, type Page } from '@playwright/test';
import { login, pickSelectOption, USERS } from './helpers';

async function pickMonth(page: Page, year: number, month: number) {
  await page.getByTestId('period-select').click();
  await pickSelectOption(page, 'year-select', String(year));
  await pickSelectOption(page, 'month-select', String(month));
  await page.getByTestId('period-select').click();
}

const summary = (page: Page, code: string) => page.locator(`[data-testid="summary-row"][data-code="${code}"]`).first();

test.describe('F3 monthly report', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, USERS.officer);
    await page.goto('/officer/reports/monthly');
  });

  test('November 2026 matches docs/04 §4.4', async ({ page }) => {
    await pickMonth(page, 2026, 11);
    await expect(page.getByTestId('report-summary')).toHaveCSS('border-top-width', '1px');
    const st = summary(page, 'ST-001');
    await expect(st.getByTestId('carried-over')).toHaveText(/36/);
    await expect(st.getByTestId('received')).toHaveText(/0/);
    await expect(st.getByTestId('issued')).toHaveText(/6/);
    await expect(st.getByTestId('closing')).toHaveText(/30/);
    const pp = summary(page, 'PP-001');
    await expect(pp.getByTestId('carried-over')).toHaveText(/18/);
    await expect(pp.getByTestId('issued')).toHaveText(/18/);
    await expect(pp.getByTestId('closing')).toHaveText(/^\s*0\s*$/);
    await page.getByRole('tab', { name: 'รายงานวัสดุตามใบเบิก' }).click();
    await expect(page.getByTestId('report-requisitions')).toHaveCSS('border-left-width', '1px');
    for (const n of ['REQ-202611-0001', 'REQ-202611-0002', 'REQ-202611-0003']) {
      await expect(page.locator(`[data-testid="report-requisition-row"][data-number="${n}"]`).first()).toBeVisible();
    }
  });

  test('September 2026 shows the table but the empty-requisitions message', async ({ page }) => {
    await pickMonth(page, 2026, 9);
    await expect(page.getByTestId('report-summary')).toBeVisible();
    await page.getByRole('tab', { name: 'รายงานวัสดุตามใบเบิก' }).click();
    await expect(page.getByTestId('report-empty')).toContainText('ไม่พบใบเบิกวัสดุที่จ่ายแล้วในเดือนที่เลือก');
  });

  test('December 2026 now contains what the earlier flows issued and received', async ({ page }) => {
    await pickMonth(page, 2026, 12);
    // 25 reams received by the officer before marking the purchase request DONE (03-purchase-and-stock)
    await expect(summary(page, 'PP-001').getByTestId('received')).toHaveText(/25/);
    await expect(summary(page, 'ST-001').getByTestId('issued')).toHaveText(/3/);
    await page.getByRole('tab', { name: 'รายงานวัสดุตามใบเบิก' }).click();
    await expect(page.getByTestId('report-requisition-row').first()).toBeVisible();
    // switch months without refreshing
    await page.getByTestId('period-select').click();
    await page.getByTestId('month-prev').click();
    await page.getByTestId('period-select').click();
    await expect(page.locator('[data-testid="report-requisition-row"][data-number="REQ-202611-0001"]').first()).toBeVisible();
  });
});

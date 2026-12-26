import { expect, test } from '@playwright/test';
import { confirmModal, login, PASSWORD, USERS } from './helpers';

test.describe('Auth, menu and route guard (UC-01, UC-05)', () => {
  test('requester logs in and lands on S-02 with the requester menu', async ({ page }) => {
    await login(page, USERS.requester1);
    await expect(page.getByTestId('user-name')).toContainText('สมชาย');
    await expect(page.getByTestId('nav-new-requisition')).toBeVisible();
    await expect(page.getByTestId('nav-officer-stock')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'เลือกประเภทการเบิก' })).toBeVisible();
    await expect(page.getByTestId('material-search')).toHaveCount(0);
  });

  test('officer logs in and lands on the officer requisition list', async ({ page }) => {
    await login(page, USERS.officer);
    await expect(page.getByTestId('nav-officer-report')).toBeVisible();
    await expect(page.getByTestId('nav-new-requisition')).toHaveCount(0);
  });

  test('department head logs in to the read-only dashboard and cannot open officer pages', async ({ page }) => {
    await login(page, USERS.head);
    await expect(page.getByTestId('dashboard')).toBeVisible();
    await expect(page.getByTestId('nav-head-dashboard')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('nav-head-report')).toBeVisible();
    await expect(page.getByTestId('nav-officer-stock')).toHaveCount(0);
    await page.goto('/officer/stock');
    await expect(page).toHaveURL(/\/head\/dashboard/);
    await page.getByTestId('nav-head-report').click();
    await expect(page).toHaveURL(/\/head\/reports\/monthly/);
    await expect(page.getByTestId('summary-row').first()).toBeVisible();
    await page.getByTestId('nav-head-yearly').click();
    await expect(page.getByTestId('yearly-month-row')).toHaveCount(12);
    await page.getByTestId('nav-head-breakdown').click();
    await expect(page.getByTestId('breakdown-requesters-row').first()).toBeVisible();
  });

  test('requester2 can log in too', async ({ page }) => {
    await login(page, USERS.requester2);
    await expect(page.getByTestId('user-name')).toContainText('สมหญิง');
  });

  test('wrong password shows the Thai error message', async ({ page }) => {
    await page.goto('/login');
    await page.getByTestId('login-email').fill(USERS.requester1);
    await page.getByTestId('login-password').fill(PASSWORD + 'x');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toContainText('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  });

  test('requester typing an officer URL is redirected away', async ({ page }) => {
    await login(page, USERS.requester1);
    await page.goto('/officer/reports/monthly');
    await expect(page).toHaveURL(/\/requisitions\/new/);
  });

  test('removing the token and refreshing returns to login; logout works', async ({ page }) => {
    await login(page, USERS.requester1);
    await page.evaluate(() => localStorage.removeItem('csit_token'));
    await page.reload();
    await expect(page).toHaveURL(/\/login/);
    await login(page, USERS.officer);
    await page.getByTestId('user-menu-toggle').click();
    await page.getByTestId('logout').click();
    await confirmModal(page);
    await expect(page).toHaveURL(/\/login/);
  });
});

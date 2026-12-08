import { expect, test } from '@playwright/test';
import { chooseRoom, confirmModal, findMaterial, futureDate, login, loginInNewContext, openNotification, pickCalendarDate, USERS } from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('F2 purchase request → F6 stock receipt → close request', () => {
  test('F2: requester reports PP-001 out of stock from the card button', async ({ page }) => {
    await login(page, USERS.requester1);
    await chooseRoom(page);
    const pp001 = await findMaterial(page, 'PP-001', 'กระดาษ A4');
    await pp001.getByTestId('purchase-request-material').click();
    await expect(page).toHaveURL(/\/requisitions\/new$/);
    await expect(page.getByTestId('purchase-request-dialog')).toBeVisible();
    await expect(page.getByTestId('selected-material')).toContainText('กระดาษ A4');
    await page.getByTestId('pr-quantity').fill('20');
    await pickCalendarDate(page, 'pr-needed-date', futureDate());
    await page.getByTestId('pr-reason').fill('กระดาษหมด ใช้พิมพ์เอกสารประกอบการสอน');
    await page.getByTestId('pr-submit').click();
    await confirmModal(page);
    await expect(page.getByTestId('purchase-request-dialog')).toBeHidden();
    await expect(page).toHaveURL(/\/requisitions\/new$/);
    await page.getByTestId('nav-item-status').click();
    await expect(page.getByRole('tab', { name: 'ใบเบิกของฉัน' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'คำขอจัดซื้อของฉัน' }).click();
    await expect(page).toHaveURL(/\/requisitions\/status\?tab=purchases$/);
    await expect(page.getByTestId('purchase-row').first()).toHaveAttribute('data-status', 'PENDING');
  });

  test('F2: requester can also request a material that is not in the system', async ({ page }) => {
    await login(page, USERS.requester2);
    await chooseRoom(page);
    await page.getByTestId('open-purchase-request').click();
    await page.getByTestId('mode-new').click();
    await page.getByTestId('pr-material-name').fill('ปากกาเลเซอร์พอยเตอร์');
    await page.getByTestId('pr-unit').fill('อัน');
    await page.getByTestId('pr-quantity').fill('2');
    await pickCalendarDate(page, 'pr-needed-date', futureDate(30));
    await page.getByTestId('pr-reason').fill('ใช้นำเสนองานในห้องเรียน');
    await page.getByTestId('pr-submit').click();
    await confirmModal(page);
    await expect(page.getByTestId('purchase-request-dialog')).toBeHidden();
    await page.getByTestId('nav-item-status').click();
    await page.getByRole('tab', { name: 'คำขอจัดซื้อของฉัน' }).click();
    await expect(page).toHaveURL(/\/requisitions\/status\?tab=purchases$/);
    await expect(page.getByTestId('purchase-table')).toContainText('ปากกาเลเซอร์พอยเตอร์');
  });

  test('F2+F6: officer receives 50 reams via the shortcut, then marks the request done', async ({ page, browser }) => {
    await login(page, USERS.officer);
    await openNotification(page, 'กระดาษ A4');
    await expect(page).toHaveURL(/\/officer\/purchase-requests\/\d+$/);
    const detailUrl = page.url();

    await page.getByTestId('go-receive').click();
    await expect(page.getByTestId('receive-modal')).toBeVisible();
    await page.getByTestId('receive-quantity').fill('50');
    await page.getByTestId('receive-submit').click();
    await expect(page.getByTestId('receive-modal')).toBeHidden();
    const row = page.locator('[data-testid="stock-row"][data-code="PP-001"]').first();
    await expect(row.getByTestId('stock-balance')).toContainText('50');
    await expect(row.getByTestId('stock-available')).toContainText('50');

    await page.getByTestId('tab-history').click();
    await expect(page.getByTestId('history-row').first()).toContainText('กระดาษ A4');

    await page.goto(detailUrl);
    await page.getByTestId('mark-in-progress').click();
    await page.getByTestId('mark-done').click();
    await confirmModal(page);
    await expect(page.getByTestId('mark-done')).toHaveCount(0);

    const r = await loginInNewContext(browser, USERS.requester1);
    await chooseRoom(r.page);
    await openNotification(r.page, 'กระดาษ A4');
    await expect(r.page).toHaveURL(/\/requisitions\/status\?tab=purchases$/);
    await expect(r.page.getByTestId('purchase-row').first()).toHaveAttribute('data-status', 'DONE');
    await r.page.goto('/requisitions/new');
    const pp001 = await findMaterial(r.page, 'PP-001', 'กระดาษ A4');
    await expect(pp001.getByTestId('out-of-stock-badge')).toHaveCount(0);
    await expect(pp001.getByTestId('add-to-cart')).toBeEnabled();
    await r.context.close();
  });
});

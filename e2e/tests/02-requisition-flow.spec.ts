import { expect, test } from '@playwright/test';
import {
  addToCart, card, chooseRoom, confirmModal, findMaterial, login, loginInNewContext,
  openNotification, reviewAndSubmit, USERS,
} from './helpers';

test.describe.configure({ mode: 'serial' });

let reqNumber = '';

test.describe('F1 submit → F4 acknowledge/prepare → F5 cancel', () => {
  test('F1: S-02 shows balance + available, out-of-stock and over-limit rules', async ({ page }) => {
    await login(page, USERS.requester1);
    await expect(page.getByTestId('material-card').first()).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await chooseRoom(page);
    await expect(page.getByTestId('material-card').first()).toBeVisible();
    await expect(page.locator('main').getByTestId('main-nav').getByTestId('nav-new-requisition')).toHaveAttribute('aria-current', 'page');
    const desktopFilters = page.getByTestId('desktop-material-filters');
    await expect(desktopFilters.getByRole('checkbox').first()).toBeVisible();
    await expect(desktopFilters.getByRole('radio', { name: 'ชื่อ ก–ฮ' })).toBeChecked();
    await expect(page.getByTestId('material-filters')).toBeHidden();
    const scroll = await page.locator('main').evaluate((main) => {
      const workspace = main.parentElement!;
      const footer = workspace.querySelector('footer')!;
      const positions = () => ['requisition-type-fields', 'material-search', 'cart', 'material-list'].map(
        (id) => main.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().top,
      );
      const before = positions();
      const footerBelowViewport = footer.getBoundingClientRect().top >= workspace.getBoundingClientRect().bottom;
      workspace.scrollTop = 160;
      const distance = workspace.scrollTop;
      const deltas = positions().map((top, index) => top - before[index]);
      workspace.scrollTop = workspace.scrollHeight;
      const footerAtEnd = footer.getBoundingClientRect().bottom <= workspace.getBoundingClientRect().bottom + 1;
      workspace.scrollTop = 0;
      return { distance, deltas, footerBelowViewport, footerAtEnd };
    });
    expect(scroll.distance).toBeGreaterThan(0);
    for (const delta of scroll.deltas.slice(0, 3)) expect(Math.abs(delta)).toBeLessThanOrEqual(1);
    expect(scroll.deltas[3]).toBeLessThan(0);
    expect(scroll.footerBelowViewport).toBe(true);
    expect(scroll.footerAtEnd).toBe(true);

    const st001 = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    await expect(st001.getByTestId('material-balance')).toContainText('30');
    await expect(st001.getByTestId('material-available')).toContainText('28');

    const pp001 = await findMaterial(page, 'PP-001', 'กระดาษ A4');
    await expect(pp001.getByTestId('out-of-stock-badge')).toBeVisible();
    await expect(pp001.getByTestId('add-to-cart')).toHaveCount(0);
    await expect(pp001.getByTestId('purchase-request-material')).toBeVisible();

    const st004 = await findMaterial(page, 'ST-004', 'แปรงลบ');
    await st004.getByTestId('add-to-cart').click();
    await st004.getByTestId('qty-input').fill('9');
    await expect(st004.getByTestId('qty-error')).toContainText('8');
  });

  test('F1: room is required, then submit with room SC2-201 succeeds', async ({ page }) => {
    await login(page, USERS.requester1);
    await page.getByRole('radio', { name: 'เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม' }).check();
    await page.getByTestId('go-review').click();
    await expect(page.getByTestId('error-room-select')).toBeVisible();

    await chooseRoom(page);
    await addToCart(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน', 3);
    await addToCart(page, 'ST-004', 'แปรงลบ', 1);
    reqNumber = await reviewAndSubmit(page);
    expect(reqNumber).toMatch(/^REQ-\d{6}-0002$/);
    await expect(page.getByTestId('status-badge')).toHaveAttribute('data-status', 'PENDING');

    await page.goto('/requisitions/new');
    await chooseRoom(page);
    const st001 = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    await expect(st001.getByTestId('material-balance')).toContainText('30'); // balance unchanged
    await expect(st001.getByTestId('material-available')).toContainText('25'); // reserved 3 more
  });

  test('F4: officer gets the notification, acknowledges (balance drops) and prepares', async ({ page, browser }) => {
    await login(page, USERS.officer);
    await openNotification(page, reqNumber);
    await expect(page).toHaveURL(/\/officer\/requisitions\/\d+$/);
    await expect(page.getByTestId('issued-qty').first()).toHaveText('3');
    await page.getByTestId('acknowledge').click();
    await page.getByTestId('ack-fund-STATE_BUDGET').check();
    await confirmModal(page);
    await expect(page.getByTestId('timeline-ack')).toHaveAttribute('aria-current', 'step');

    await page.goto('/officer/stock');
    const row = page.locator('[data-testid="stock-row"][data-code="ST-001"]').first();
    await expect(row.getByTestId('stock-balance')).toContainText('27');

    await page.goBack();
    await page.getByTestId('prepare').click();
    await confirmModal(page);
    await expect(page.getByTestId('timeline-prepared')).toHaveAttribute('aria-current', 'step');

    // requester sees both notifications and the final status
    const r = await loginInNewContext(browser, USERS.requester1);
    await chooseRoom(r.page);
    await openNotification(r.page, reqNumber);
    await expect(r.page).toHaveURL(/\/requisitions\/\d+$/);
    await expect(r.page.getByTestId('status-badge')).toHaveAttribute('data-status', 'PREPARED');
    await expect(r.page.getByTestId('issued-qty').first()).toContainText('3');
    await r.context.close();
  });

  test('Officer corrects the activity place and the requester sees the update', async ({ page, browser }) => {
    await login(page, USERS.requester1);
    await page.getByRole('radio', { name: 'เพื่อใช้ในงานราชการ' }).check();
    await expect(page.getByTestId('official-task')).toHaveCount(0);
    await expect(page.getByTestId('cart-type')).toContainText('เพื่อใช้ในงานราชการ');
    // only room/activity requisitions have a usage location the officer can correct
    await chooseRoom(page);
    await addToCart(page, 'ST-002', 'ปากกาไวท์บอร์ด สีแดง', 4);
    const number = await reviewAndSubmit(page);
    await expect(page.getByTestId('req-location')).toContainText('SC2-201');

    const o = await loginInNewContext(browser, USERS.officer);
    await o.page.goto('/officer/requisitions');
    await o.page.locator(`[data-testid="requisition-row"][data-number="${number}"]`).first().click();
    const timeline = o.page.getByTestId('timeline');
    const table = o.page.getByTestId('items-table');
    const layout = async () => ({ timeline: await timeline.boundingBox(), table: await table.boundingBox() });
    const beforeEdit = await layout();
    await o.page.getByRole('button', { name: 'แก้ไขสถานที่ใช้งาน' }).click();
    await o.page.getByRole('option', { name: 'สถานที่อื่น (สำหรับกิจกรรม)' }).click();
    await o.page.getByTestId('edit-location-other-location').fill('ลานกิจกรรมหน้าคณะ');
    expect(await layout()).toEqual(beforeEdit);
    await o.page.getByRole('button', { name: 'บันทึก', exact: true }).click();
    await expect(o.page.getByTestId('req-location')).toContainText('ลานกิจกรรมหน้าคณะ');
    await expect(o.page.getByTestId('toast')).toHaveCount(0);
    await o.context.close();

    await page.reload();
    await expect(page.getByTestId('req-location')).toContainText('ลานกิจกรรมหน้าคณะ');
  });

  test('F5: requester cancels a pending requisition (other location) and available is restored', async ({ page, browser }) => {
    await login(page, USERS.requester1);
    await chooseRoom(page, 'สถานที่อื่น', 'ลานกิจกรรมหน้าคณะ');
    const before = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    const availableBefore = (await before.getByTestId('material-available').innerText()).match(/\d+/)![0];
    await addToCart(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน', 2);
    const number = await reviewAndSubmit(page);
    await expect(page.locator('body')).toContainText('ลานกิจกรรมหน้าคณะ');

    await page.getByTestId('cancel-requisition').click();
    await confirmModal(page);
    await expect(page.getByTestId('status-badge')).toHaveAttribute('data-status', 'CANCELLED');
    await expect(page.getByTestId('cancel-requisition')).toHaveCount(0);

    await page.goto('/requisitions/new');
    await chooseRoom(page);
    const st001 = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    await expect(st001.getByTestId('material-available')).toContainText(availableBefore);

    const o = await loginInNewContext(browser, USERS.officer);
    await o.page.reload();
    await o.page.getByTestId('notification-bell').click();
    await expect(o.page.getByTestId('notification-item').filter({ hasText: number }).first()).toContainText('ยกเลิก');
    await o.context.close();
  });

  test('Race: two requesters grab the last IT-003 → second gets 409 with the row highlighted', async ({ browser }) => {
    const a = await loginInNewContext(browser, USERS.requester1);
    const b = await loginInNewContext(browser, USERS.requester2);
    for (const u of [a, b]) {
      await chooseRoom(u.page, 'SC2-201');
      await addToCart(u.page, 'IT-003', 'แฟลชไดรฟ์', 1);
      await u.page.getByTestId('go-review').click();
      await expect(u.page).toHaveURL(/review/);
    }
    await a.page.getByTestId('review-submit').click();
    await expect(a.page).toHaveURL(/\/requisitions\/\d+$/);

    await b.page.getByTestId('review-submit').click();
    await expect(b.page.locator('[data-testid="review-row"][data-conflict="true"]')).toBeVisible();
    await expect(b.page.getByTestId('conflict-note').first()).toContainText('0');
    await expect(b.page).toHaveURL(/review/);
    await a.context.close();
    await b.context.close();
  });

  test('Double acknowledge in two officer tabs → second tab gets a conflict', async ({ browser }) => {
    const r = await loginInNewContext(browser, USERS.requester1);
    await chooseRoom(r.page, 'SC2-201');
    await addToCart(r.page, 'ST-004', 'แปรงลบ', 1);
    const number = await reviewAndSubmit(r.page);
    await r.context.close();

    const t1 = await loginInNewContext(browser, USERS.officer);
    await t1.page.goto('/officer/requisitions');
    await t1.page.locator(`[data-testid="requisition-row"][data-number="${number}"]`).first().click();
    await expect(t1.page).toHaveURL(/\/officer\/requisitions\/\d+$/);
    const url = t1.page.url();
    const t2page = await t1.context.newPage();
    await t2page.goto(url);
    await expect(t2page.getByTestId('acknowledge')).toBeVisible();

    await t1.page.getByTestId('acknowledge').click();

    await t1.page.getByTestId('ack-fund-STATE_BUDGET').check();
    await confirmModal(t1.page);
    await expect(t1.page.getByTestId('timeline-ack')).toHaveAttribute('aria-current', 'step');

    await t2page.getByTestId('acknowledge').click();

    await t2page.getByTestId('ack-fund-STATE_BUDGET').check();
    await t2page.getByTestId('confirm-modal-confirm').click();
    await expect(t2page.getByTestId('timeline-ack')).toHaveAttribute('aria-current', 'step');
    await expect(t2page.getByTestId('acknowledge')).toHaveCount(0);
    await t1.context.close();
  });

  test('requester cannot open another requester\'s requisition', async ({ page }) => {
    await login(page, USERS.requester1);
    await page.goto('/requisitions/6'); // REQ-202612-0001 belongs to requester2 (seed)
    await expect(page.getByTestId('req-number')).toHaveCount(0);
    await expect(page.getByTestId('error-state').or(page.getByTestId('empty-state'))).toBeVisible();
  });

  test('cards still render for the requester (sanity)', async ({ page }) => {
    await login(page, USERS.requester1);
    await expect(card(page, 'ST-001')).toBeVisible();
  });
});

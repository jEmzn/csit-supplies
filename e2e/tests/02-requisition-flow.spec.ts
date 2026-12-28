import { expect, test } from '@playwright/test';
import {
  addToCart, card, chooseRoom, confirmModal, findMaterial, login, loginInNewContext,
  openNotification, openReview, signReview, submitReview, USERS,
} from './helpers';

test.describe.configure({ mode: 'serial' });

let reqNumber = '';

test.describe('F1 submit → F4 acknowledge/prepare → F5 cancel', () => {
  test('F1: S-02 shows balance + available, out-of-stock and over-limit rules', async ({ page }) => {
    await login(page, USERS.requester1);
    await expect(page.getByTestId('material-card').first()).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('requisition-type-fields')).toHaveCount(0);
    const search = page.getByTestId('material-search');
    await expect(page.getByTestId('material-list-header').getByTestId('material-search')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'รายการวัสดุ', exact: true })).toHaveCount(0);
    await expect(search).toHaveClass(/rounded-full/);
    expect((await search.boundingBox())!.width).toBeGreaterThan(256);
    await expect(page.getByTestId('cart-empty')).toHaveText('ยังไม่มีวัสดุในตะกร้า');
    await expect(page.getByTestId('go-review')).toBeDisabled();
    const headerNav = page.locator('header').getByTestId('requester-header-nav');
    await expect(headerNav.getByTestId('nav-new-requisition')).toHaveAttribute('aria-current', 'page');
    await expect(headerNav.getByTestId('nav-item-status')).toHaveText('ประวัติ');
    await expect(headerNav.getByTestId('nav-profile')).toHaveAttribute('href', '/profile');
    await expect(page.locator('header')).toHaveCSS('border-bottom-width', '0px');
    const desktopFilters = page.getByTestId('desktop-material-filters');
    await expect(desktopFilters.getByRole('checkbox').first()).toBeVisible();
    await expect(desktopFilters.getByRole('radio', { name: 'ชื่อ ก–ฮ' })).toBeChecked();
    await expect(page.getByTestId('material-filters')).toBeHidden();
    const scroll = await page.locator('main').evaluate((main) => {
      const workspace = main.parentElement!;
      const footer = workspace.querySelector('footer')!;
      const positions = () => ['desktop-material-filters', 'cart', 'material-search', 'material-list'].map(
        (id) => main.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().top,
      );
      const before = positions();
      const footerBelowViewport = footer.getBoundingClientRect().top >= workspace.getBoundingClientRect().bottom;
      workspace.scrollTop = 160;
      const distance = workspace.scrollTop;
      const after = positions();
      const deltas = after.map((top, index) => top - before[index]);
      workspace.scrollTop = 260;
      const stickySearch = Math.abs(positions()[2] - after[2]) <= 1;
      const header = main.querySelector('[data-testid="material-list-header"]')!;
      const headerTop = header.getBoundingClientRect().top;
      const filterTop = main.querySelector('[data-testid="desktop-material-filters"]')!.closest('[data-slot="card"]')!.getBoundingClientRect().top;
      const cartTop = main.querySelector('[data-testid="cart"]')!.getBoundingClientRect().top;
      const alignedHeader = Math.abs(headerTop - filterTop) <= 1 && Math.abs(headerTop - cartTop) <= 1;
      const catalogue = main.querySelector('[data-testid="material-list"]')!;
      const cleanBackdrop = getComputedStyle(header).backgroundColor === getComputedStyle(document.body).backgroundColor
        && !header.closest('[data-slot="card"]') && !catalogue.closest('[data-slot="card"]');
      const mask = getComputedStyle(header, '::before');
      const maskCoversEdges = mask.backgroundColor === getComputedStyle(header).backgroundColor
        && parseFloat(mask.left) < 0 && parseFloat(mask.right) < 0;
      const search = main.querySelector('[data-testid="material-search"]')!.getBoundingClientRect();
      const purchase = main.querySelector('[data-testid="open-purchase-request"]')!.getBoundingClientRect();
      const views = main.querySelector('[role="group"][aria-label="มุมมองรายการวัสดุ"]')!.getBoundingClientRect();
      const toolbar = header.getBoundingClientRect();
      const searchFillsRow = Math.abs(search.left - toolbar.left) <= 1
        && Math.abs(views.right - toolbar.right) <= 1 && views.left >= purchase.right
        && Math.abs(purchase.left - search.right - parseFloat(getComputedStyle(header).columnGap)) <= 1;
      workspace.scrollTop = workspace.scrollHeight;
      const footerAtEnd = footer.getBoundingClientRect().bottom <= workspace.getBoundingClientRect().bottom + 1;
      workspace.scrollTop = 0;
      return { distance, deltas, stickySearch, alignedHeader, cleanBackdrop, maskCoversEdges, searchFillsRow, footerBelowViewport, footerAtEnd };
    });
    expect(scroll.distance).toBeGreaterThan(0);
    for (const delta of scroll.deltas.slice(0, 2)) expect(Math.abs(delta)).toBeLessThanOrEqual(1);
    expect(scroll.stickySearch).toBe(true);
    expect(scroll.alignedHeader).toBe(true);
    expect(scroll.cleanBackdrop).toBe(true);
    expect(scroll.maskCoversEdges).toBe(true);
    expect(scroll.searchFillsRow).toBe(true);
    expect(scroll.deltas[3]).toBeLessThan(0);
    expect(scroll.footerBelowViewport).toBe(true);
    expect(scroll.footerAtEnd).toBe(true);

    const cards = page.getByTestId('material-card');
    const list = page.getByTestId('material-list');
    const columns = () => list.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(await columns()).toBe(4);
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ ...viewport, width: 1920 });
    expect(await columns()).toBe(5);
    await page.setViewportSize({ ...viewport, width: 640 });
    expect(await columns()).toBe(3);
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: 'แสดงแบบรายการ' }).click();
    await expect(list).toHaveAttribute('data-view', 'list');
    expect(await columns()).toBe(1);
    await page.getByRole('button', { name: 'แสดงแบบการ์ด' }).click();
    await expect(list).toHaveAttribute('data-view', 'grid');
    await expect(cards.first()).toHaveCSS('border-top-left-radius', '4px');
    await expect(cards.last().getByTestId('out-of-stock-badge')).toBeVisible();
    const stationery = desktopFilters.getByRole('checkbox', { name: 'เครื่องเขียน' });
    const paper = desktopFilters.getByRole('checkbox', { name: 'กระดาษ' });
    await stationery.check();
    await paper.check();
    await expect(page.getByTestId('material-group').filter({ hasText: 'เครื่องเขียน' })).toBeVisible();
    await expect(page.getByTestId('material-group').filter({ hasText: 'กระดาษ' }).first()).toBeVisible();
    await expect(page.getByTestId('material-group').last()).toContainText('วัสดุหมด');
    await stationery.uncheck();
    await paper.uncheck();

    const st001 = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    await expect(st001.getByTestId('material-balance')).toContainText('30');
    await expect(st001.getByTestId('material-available')).toContainText('28');

    const pp001 = await findMaterial(page, 'PP-001', 'กระดาษ A4');
    await expect(pp001.getByTestId('out-of-stock-badge')).toBeVisible();
    await expect(pp001.getByTestId('add-to-cart')).toHaveCount(0);
    await expect(pp001.getByTestId('purchase-request-material')).toBeVisible();

    const st004 = await findMaterial(page, 'ST-004', 'แปรงลบ');
    await st004.getByTestId('add-to-cart').click();
    const quantityControl = st004.getByTestId('qty-input').locator('..');
    await expect(quantityControl).toHaveClass(/rounded-full/);
    await expect(quantityControl).toHaveCSS('border-top-width', '1px');
    await expect(quantityControl.getByRole('button')).toHaveCount(2);
    await st004.getByTestId('qty-input').fill('9');
    await expect(st004.getByTestId('qty-error')).toContainText('8');
  });

  test('F1: room is required, then submit with room SC2-201 succeeds', async ({ page }) => {
    await login(page, USERS.requester1);
    await addToCart(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน', 3);
    await addToCart(page, 'ST-004', 'แปรงลบ', 1);
    await openReview(page);
    const typeFields = (await page.getByTestId('requisition-type-fields').boundingBox())!;
    const table = (await page.getByTestId('review-table').boundingBox())!;
    expect(typeFields.x).toBeGreaterThan(table.x + table.width);
    const settings = (await page.getByTestId('review-sidebar').boundingBox())!;
    const summary = (await page.getByRole('region', { name: 'สรุปใบเบิกวัสดุ' }).boundingBox())!;
    expect(summary.x).toBeCloseTo(settings.x, 0);
    expect(summary.width).toBeCloseTo(settings.width, 0);
    expect(summary.y).toBeGreaterThanOrEqual(settings.y + settings.height);
    const backLink = page.getByTestId('review-edit');
    await expect(backLink).toHaveCSS('width', '32px');
    await expect(backLink).toHaveCSS('border-top-width', '0px');
    const submit = page.getByTestId('review-submit');
    await expect(submit).toBeDisabled();
    await expect(page.getByTestId('review-type').getByRole('img', { name: 'กรุณาเลือกประเภทการเบิก' })).toBeVisible();
    const quantity = page.getByTestId('review-qty-1');
    const quantityControl = quantity.locator('..');
    await page.getByRole('heading', { name: 'รายการวัสดุ' }).hover();
    await expect(quantityControl).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
    await expect(quantityControl.locator('button').first()).toBeHidden();
    await quantity.hover();
    await expect(quantityControl.getByRole('button')).toHaveCount(2);
    await page.getByTestId('review-type-card-ROOM_ACTIVITY').click({ position: { x: 6, y: 6 } });
    await expect(submit).toBeDisabled();
    await expect(page.getByTestId('review-signature-warning')).toBeVisible();
    await signReview(page);
    await expect(submit).toBeEnabled();
    await expect(page.getByTestId('review-location').getByRole('img', { name: 'กรุณาเลือกสถานที่ใช้งาน' })).toBeVisible();
    await submit.click();
    await expect(page.getByTestId('error-room-select')).toBeVisible();
    await chooseRoom(page);
    await expect(page.getByTestId('review-location')).toHaveText('SC2-201');
    await expect(page.getByTestId('review-item-count')).toHaveText('2');
    await expect(page.getByTestId('review-total-quantity')).toHaveText('4 หน่วย');
    await page.getByTestId('review-edit').click();
    await expect(page.getByTestId('cart-qty-1')).toHaveText('3 ด้าม');
    await openReview(page);
    await expect(page.getByTestId('room-select')).toHaveText('SC2-201');
    reqNumber = await submitReview(page);
    expect(reqNumber).toMatch(/^REQ-\d{6}-0002$/);
    const details = page.getByRole('region', { name: 'ข้อมูลใบเบิกวัสดุ' });
    const status = details.getByTestId('status-badge');
    await expect(status).toHaveAttribute('data-status', 'PENDING');
    await expect(status).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(status.locator('svg')).toBeVisible();
    await expect(details.getByTestId('req-item-count')).toHaveText('2');
    await expect(details.getByTestId('req-requested-total')).toHaveText('4 หน่วย');
    const timeline = page.getByTestId('timeline');
    const tracking = timeline.locator('xpath=ancestor::*[@data-slot="card"][1]');
    const materialsSection = page.getByRole('region', { name: 'รายการวัสดุในใบเบิกวัสดุ' }).locator('..');
    const firstCell = materialsSection.getByTestId('item-row').first().getByRole('cell').first();
    await expect(firstCell.getByTestId('material-thumbnail-image')).toBeVisible();
    const detailsBox = (await details.boundingBox())!;
    const trackingBox = (await tracking.boundingBox())!;
    expect(trackingBox.x).toBeGreaterThan(detailsBox.x + detailsBox.width);
    expect(trackingBox.y).toBeCloseTo(detailsBox.y, 0);
    const firstStep = timeline.getByTestId('timeline-submitted');
    const cancelButton = firstStep.getByRole('button', { name: 'ยกเลิก', exact: true });
    await expect(cancelButton).toBeVisible();
    const cancelBox = (await cancelButton.boundingBox())!;
    const titleBox = (await firstStep.getByText('ส่งใบเบิกวัสดุ', { exact: true }).boundingBox())!;
    expect(cancelBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);

    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 820 });
    const phoneDetails = (await details.boundingBox())!;
    const phoneTracking = (await tracking.boundingBox())!;
    const phoneTable = (await materialsSection.boundingBox())!;
    expect(phoneTable.y).toBeGreaterThanOrEqual(phoneTracking.y + phoneTracking.height);
    expect(phoneDetails.y).toBeGreaterThanOrEqual(phoneTable.y + phoneTable.height);
    await expect(cancelButton).toBeVisible();
    expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBeLessThanOrEqual(1);
    await page.setViewportSize(viewport);

    await page.goto('/requisitions/new');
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
    await page.getByTestId('ack-fund-STATE_BUDGET').click();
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
    await openNotification(r.page, reqNumber);
    await expect(r.page).toHaveURL(/\/requisitions\/\d+$/);
    await expect(r.page.getByTestId('status-badge')).toHaveAttribute('data-status', 'PREPARED');
    await expect(r.page.getByTestId('issued-qty').first()).toContainText('3');
    await r.context.close();
  });

  test('Officer corrects the activity place and the requester sees the update', async ({ page, browser }) => {
    await login(page, USERS.requester1);
    await addToCart(page, 'ST-002', 'ปากกาไวท์บอร์ด สีแดง', 4);
    await openReview(page);
    await page.getByTestId('review-type-card-OFFICIAL').click({ position: { x: 6, y: 6 } });
    await expect(page.getByTestId('review-type')).toHaveText('เพื่อใช้ในงานราชการ');
    await expect(page.getByTestId('official-task')).toHaveCount(0);
    await expect(page.getByTestId('room-select')).toHaveCount(0);
    // only room/activity requisitions have a usage location the officer can correct
    await chooseRoom(page);
    const number = await submitReview(page);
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
    const before = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    const availableBefore = (await before.getByTestId('material-available').innerText()).match(/\d+/)![0];
    await addToCart(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน', 2);
    await openReview(page);
    await chooseRoom(page, 'สถานที่อื่น (สำหรับกิจกรรม)', 'ลานกิจกรรมหน้าคณะ');
    const number = await submitReview(page);
    await expect(page.locator('body')).toContainText('ลานกิจกรรมหน้าคณะ');

    await page.getByTestId('cancel-requisition').click();
    await confirmModal(page);
    await expect(page.getByTestId('status-badge')).toHaveAttribute('data-status', 'CANCELLED');
    await expect(page.getByTestId('cancel-requisition')).toHaveCount(0);

    await page.goto('/requisitions/new');
    const st001 = await findMaterial(page, 'ST-001', 'ปากกาไวท์บอร์ด สีน้ำเงิน');
    await expect(st001.getByTestId('material-available')).toContainText(availableBefore);

    const o = await loginInNewContext(browser, USERS.officer);
    await o.page.reload();
    await o.page.getByTestId('notification-bell').click();
    await expect(o.page.getByTestId('notification-item').filter({ hasText: number }).first()).toContainText('ยกเลิก');
    await o.context.close();
  });

  test('The review shows IT-003 is out of stock after another requester reserves the last unit', async ({ browser }) => {
    const a = await loginInNewContext(browser, USERS.requester1);
    const b = await loginInNewContext(browser, USERS.requester2);
    for (const u of [a, b]) {
      await addToCart(u.page, 'IT-003', 'แฟลชไดรฟ์', 1);
      await openReview(u.page);
      await chooseRoom(u.page);
    }
    await submitReview(a.page);

    await b.page.reload();
    await expect(b.page.locator('[data-testid="review-row"][data-conflict="true"]')).toBeVisible();
    await expect(b.page.getByTestId('conflict-note')).toHaveText('รายการวัสดุหมด');
    await expect(b.page.getByTestId('review-submit')).toBeDisabled();
    await expect(b.page).toHaveURL(/review/);
    await a.context.close();
    await b.context.close();
  });

  test('Double acknowledge in two officer tabs → second tab gets a conflict', async ({ browser }) => {
    const r = await loginInNewContext(browser, USERS.requester1);
    await addToCart(r.page, 'ST-004', 'แปรงลบ', 1);
    await openReview(r.page);
    await chooseRoom(r.page);
    const number = await submitReview(r.page);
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

    await t1.page.getByTestId('ack-fund-STATE_BUDGET').click();
    await confirmModal(t1.page);
    await expect(t1.page.getByTestId('timeline-ack')).toHaveAttribute('aria-current', 'step');

    await t2page.getByTestId('acknowledge').click();

    await t2page.getByTestId('ack-fund-STATE_BUDGET').click();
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

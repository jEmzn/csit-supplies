import { expect, test, type Page } from '@playwright/test';
import { confirmModal, findMaterial, futureDate, login, loginInNewContext, openNotification, pickCalendarDate, USERS } from './helpers';

test.describe.configure({ mode: 'serial' });

async function choosePurchaseRoom(page: Page) {
  await page.getByTestId('pr-usage').getByRole('radio', { name: 'เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม' }).check();
  await page.getByTestId('pr-room-select').click();
  await page.getByRole('option', { name: 'SC2-201' }).click();
}

test.describe('F2 purchase request → officer receives stock → DONE creates a requisition automatically', () => {
  test('F2: requester reports PP-001 out of stock from the card button', async ({ page }) => {
    await login(page, USERS.requester1);
    const pp001 = await findMaterial(page, 'PP-001', 'กระดาษ A4');
    await pp001.getByTestId('purchase-request-material').click();
    await expect(page).toHaveURL(/\/requisitions\/new$/);
    await expect(page.getByTestId('purchase-request-dialog')).toBeVisible();
    await expect(page.getByTestId('selected-material')).toContainText('กระดาษ A4');
    await choosePurchaseRoom(page);
    await page.getByTestId('pr-quantity').fill('20');
    await pickCalendarDate(page, 'pr-needed-date', futureDate());
    await page.getByTestId('pr-reason').fill('กระดาษหมด ใช้พิมพ์เอกสารประกอบการสอน');
    await page.getByTestId('pr-submit').click();
    await expect(page.getByTestId('pr-summary-usage')).toContainText('เพื่อใช้ในห้องต่าง ๆ และการจัดกิจกรรม');
    await expect(page.getByTestId('pr-summary-location')).toHaveText('SC2-201');
    await confirmModal(page);
    await expect(page.getByTestId('purchase-request-dialog')).toBeHidden();
    await expect(page).toHaveURL(/\/requisitions\/new$/);
    await page.getByTestId('nav-item-status').click();
    await expect(page.getByRole('tab', { name: 'ใบเบิกวัสดุของฉัน' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'คำขอจัดซื้อเพิ่มของฉัน' }).click();
    await expect(page).toHaveURL(/\/requisitions\/status\?tab=purchases$/);
    await expect(page.getByTestId('purchase-row').first()).toHaveAttribute('data-status', 'PENDING');
    await page.getByTestId('purchase-row').first().click();
    const info = page.getByRole('region', { name: 'ข้อมูลคำขอจัดซื้อเพิ่ม' });
    await expect(info.getByTestId('status-badge')).toHaveAttribute('data-status', 'PENDING');
    const infoHeader = info.locator('[data-slot="card-header"]');
    await expect(infoHeader).toHaveCSS('background-color', 'rgb(246, 244, 251)');
    const itemCount = info.getByTestId('pr-item-count').locator('..');
    const quantity = info.getByTestId('pr-total-quantity').locator('..');
    await expect(itemCount).toHaveCSS('border-top-width', '0px');
    await expect(info.getByTestId('pr-total-quantity')).toHaveCSS('font-size', '14px');
    const countBox = (await itemCount.boundingBox())!;
    const quantityBox = (await quantity.boundingBox())!;
    expect(quantityBox.y).toBeGreaterThanOrEqual(countBox.y + countBox.height);
    expect(quantityBox.x).toBeCloseTo(countBox.x, 0);
    const trackingHeader = page.getByRole('heading', { name: 'ติดตามสถานะ' }).locator('..');
    await expect(trackingHeader.getByTestId('cancel-purchase-request')).toBeVisible();
    const tracking = trackingHeader.locator('..');
    const table = page.getByRole('region', { name: 'รายการวัสดุ', exact: true });
    const firstCell = table.locator('tbody td').first();
    const thumbnail = firstCell.getByTestId('material-thumbnail-image');
    await expect(thumbnail).toBeVisible();
    await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(firstCell.getByTestId('pr-material')).toContainText('กระดาษ A4');
    const desktopInfo = (await info.boundingBox())!;
    const desktopTracking = (await tracking.boundingBox())!;
    const desktopItems = (await table.locator('..').boundingBox())!;
    expect(desktopTracking.x).toBeGreaterThan(desktopInfo.x + desktopInfo.width);
    expect(desktopItems.y + desktopItems.height).toBeCloseTo(desktopInfo.y + desktopInfo.height, 0);
    await page.setViewportSize({ width: 1512, height: 900 });
    const wideCount = (await itemCount.boundingBox())!;
    const wideQuantity = (await quantity.boundingBox())!;
    expect(wideCount.y).toBeCloseTo(wideQuantity.y, 0);
    expect(wideQuantity.x).toBeGreaterThan(wideCount.x);
    const submittedDate = (await info.getByText('วันที่แจ้ง', { exact: true }).boundingBox())!;
    const neededDate = (await info.getByText('วันที่ต้องการรับ', { exact: true }).boundingBox())!;
    expect(submittedDate.y).toBeCloseTo(neededDate.y, 0);

    await page.setViewportSize({ width: 390, height: 820 });
    const phoneInfo = (await info.boundingBox())!;
    const phoneTracking = (await tracking.boundingBox())!;
    expect(phoneTracking.y).toBeGreaterThanOrEqual(phoneInfo.y + phoneInfo.height);
    const phoneCount = (await itemCount.boundingBox())!;
    expect((await quantity.boundingBox())!.y).toBeGreaterThanOrEqual(phoneCount.y + phoneCount.height);
    expect(await page.locator('main').evaluate((main) => main.scrollWidth - main.clientWidth)).toBeLessThanOrEqual(1);
  });

  test('F2 (BR-15): cannot request a material whose available stock already covers the quantity', async ({ page }) => {
    await login(page, USERS.requester2);
    await page.getByTestId('open-purchase-request').click();
    await expect(page.getByTestId('mode-existing')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('mode-new')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('pr-quantity')).toHaveCount(0);
    await choosePurchaseRoom(page);
    await page.getByTestId('mode-existing').click();
    await page.getByTestId('material-autocomplete').fill('PP-002');
    const option = page.getByTestId('autocomplete-option').filter({ hasText: 'กระดาษ A3' });
    await expect(option).toContainText('ยอดที่เบิกได้ตอนนี้ 5 รีม');
    await option.click();
    await expect(page.getByTestId('material-autocomplete')).toHaveValue('');
    await expect(page.getByTestId('selected-material-available')).toHaveText('ยอดที่เบิกได้ตอนนี้ 5 รีม');
    const selectedMaterial = page.getByTestId('selected-material');
    const removeMaterial = selectedMaterial.getByTestId('clear-material');
    await page.getByTestId('mode-existing').hover();
    await expect(removeMaterial).toHaveCSS('opacity', '0');
    await selectedMaterial.hover();
    await expect(removeMaterial).toHaveCSS('opacity', '1');
    await expect(page.getByTestId('purchase-form')).toContainText('ต้องขอจัดซื้อมากกว่า 5 รีม');
    await page.getByTestId('pr-quantity').fill('3');
    await pickCalendarDate(page, 'pr-needed-date', futureDate());
    await page.getByTestId('pr-reason').fill('สำรองไว้ใช้');
    await page.getByTestId('pr-submit').click();
    await expect(page.getByTestId('pr-form-error')).toContainText('ขอจัดซื้อเพิ่มไม่ได้');
    await expect(page.getByTestId('error-pr-quantity')).toHaveText('ยอดที่เบิกได้ยังมี 5 รีม จำนวนที่ขอจัดซื้อเพิ่มต้องมากกว่ายอดที่เบิกได้');
    await expect(page.getByTestId('pr-quantity')).toBeFocused();
    await expect(page.getByTestId('pr-summary')).toHaveCount(0);
    await page.getByTestId('pr-quantity').fill('8');
    await page.getByTestId('pr-submit').click();
    await expect(page.getByTestId('pr-summary')).toContainText('8 รีม');
  });

  test('F2: requester can also request a material that is not in the system', async ({ page }) => {
    await login(page, USERS.requester2);
    await page.getByTestId('open-purchase-request').click();
    await choosePurchaseRoom(page);
    await page.getByTestId('mode-new').click();
    await page.getByTestId('pr-material-name').fill('ปากกาเลเซอร์พอยเตอร์');
    await page.getByTestId('pr-unit').fill('อัน');
    await page.getByTestId('pr-add-new-material').click();
    await expect(page.getByTestId('pr-material-name')).toHaveValue('');
    await page.getByRole('button', { name: 'เพิ่มจำนวน ปากกาเลเซอร์พอยเตอร์' }).click();
    await expect(page.getByTestId('pr-quantity')).toHaveValue('2');
    await pickCalendarDate(page, 'pr-needed-date', futureDate(30));
    await page.getByTestId('pr-reason').fill('ใช้นำเสนองานในห้องเรียน');
    await page.getByTestId('pr-submit').click();
    await confirmModal(page);
    await expect(page.getByTestId('purchase-request-dialog')).toBeHidden();
    await page.getByTestId('nav-item-status').click();
    await page.getByRole('tab', { name: 'คำขอจัดซื้อเพิ่มของฉัน' }).click();
    await expect(page).toHaveURL(/\/requisitions\/status\?tab=purchases$/);
    await expect(page.getByTestId('purchase-table')).toContainText('ปากกาเลเซอร์พอยเตอร์');
  });

  test('F2 (BR-16): requester cancels a pending purchase request; the officer sees it as cancelled', async ({ page, browser }) => {
    await login(page, USERS.requester2);
    await page.goto('/requisitions/status?tab=purchases');
    await page.getByTestId('purchase-row').filter({ hasText: 'ปากกาเลเซอร์พอยเตอร์' }).click();
    await expect(page).toHaveURL(/\/purchase-requests\/\d+$/);
    const code = (await page.getByTestId('page-title').textContent())!.trim();
    await page.getByTestId('cancel-purchase-request').click();
    await expect(page.getByRole('dialog')).toContainText(`ยืนยันการยกเลิกคำขอจัดซื้อเพิ่ม ${code}?`);
    await confirmModal(page);
    await expect(page.getByTestId('status-badge')).toHaveText('ยกเลิก');
    await expect(page.getByTestId('cancel-purchase-request')).toHaveCount(0);
    await expect(page.getByTestId('timeline-CANCELLED')).toBeVisible();

    const o = await loginInNewContext(browser, USERS.officer);
    await o.page.goto('/officer/purchase-requests');
    await o.page.getByRole('tab', { name: /ยกเลิก/ }).click();
    await o.page.getByTestId('purchase-row').filter({ hasText: 'ปากกาเลเซอร์พอยเตอร์' }).click();
    await expect(o.page.getByTestId('status-badge')).toHaveText('ยกเลิก');
    await expect(o.page.getByTestId('mark-in-progress')).toHaveCount(0);
    await o.context.close();
  });

  test('F2: officer receives the stock, then marks the request done → PENDING requisition for the requester', async ({ page, browser }) => {
    await login(page, USERS.officer);
    // the bell shows the request code and requester (newest first), not the materials
    await openNotification(page, /PR-\d+ · อ\.สมชาย/);
    await expect(page).toHaveURL(/\/officer\/purchase-requests\/\d+$/);
    const detailUrl = page.url();
    await expect(page.getByTestId('pr-usage')).toContainText('SC2-201');
    await expect(page.getByTestId('pr-auto-requisition')).toContainText('สร้างให้เมื่อดำเนินการเสร็จสิ้น');

    // DONE stays disabled until the 20 requested reams are in stock
    await page.getByTestId('mark-in-progress').click();
    await expect(page.getByTestId('mark-done')).toBeDisabled();
    await expect(page.getByTestId('completion-shortages')).toContainText('กระดาษ A4');

    // the officer ordered more than requested: receives 25 via the shortcut
    await page.getByTestId('go-receive').click();
    await expect(page.getByTestId('receive-modal')).toBeVisible();
    await page.getByTestId('receive-quantity').fill('25');
    await page.getByRole('combobox', { name: 'แหล่งเงิน' }).click();
    await page.getByRole('option', { name: 'งบประมาณแผ่นดิน', exact: true }).click();
    await page.getByTestId('receive-submit').click();
    await expect(page.getByTestId('receive-modal')).toBeHidden();

    await page.goto(detailUrl);
    await expect(page.getByTestId('completion-shortages')).toHaveCount(0);
    await page.getByTestId('mark-done').click();
    await expect(page.getByText(/ในชื่อผู้เบิกให้อัตโนมัติ$/)).toBeVisible();
    await expect(page.getByTestId('confirm-modal-confirm')).toHaveText('ยืนยัน');
    await confirmModal(page);
    await expect(page.getByTestId('mark-done')).toHaveCount(0);
    const link = page.getByTestId('pr-requisition-link');
    await expect(link).toContainText(/REQ-\d{6}-\d{4}/);
    const number = (await link.textContent())!.match(/REQ-\d{6}-\d{4}/)![0];

    // 25 received by the officer, 20 reserved by the new requisition; DONE added no receipt of its own
    await page.goto('/officer/stock');
    const row = page.locator('[data-testid="stock-row"][data-code="PP-001"]').first();
    await expect(row.getByTestId('stock-balance')).toContainText('25');
    await expect(row.getByTestId('stock-available')).toContainText('5');

    // the officer sees it in the requisition queue like any other
    await page.goto('/officer/requisitions');
    await expect(page.getByText(number).first()).toBeVisible();

    const r = await loginInNewContext(browser, USERS.requester1);
    await openNotification(r.page, 'ระบบสร้างใบเบิกวัสดุ');
    await expect(r.page).toHaveURL(/\/requisitions\/\d+$/);
    await expect(r.page.getByTestId('req-location')).toContainText('SC2-201');
    await expect(r.page.getByTestId('req-source-purchase')).toContainText(/PR-\d{4}/);
    await expect(r.page.getByTestId('status-badge')).toContainText('ยังไม่ได้จัดเตรียม');
    await r.page.goto('/requisitions/status?tab=purchases');
    await expect(r.page.getByTestId('purchase-row').first()).toHaveAttribute('data-status', 'DONE');
    await r.context.close();
  });
});

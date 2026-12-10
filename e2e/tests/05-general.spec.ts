import { expect, test } from '@playwright/test';
import { chooseRoom, login, openReview, USERS } from './helpers';

const ENUMS = /\b(PENDING|ACKNOWLEDGED|PREPARED|CANCELLED|ROOM_ACTIVITY|OFFICIAL|REQUESTER|OFFICER|DONE)\b/;

test.describe('General checklist', () => {
  test('no raw English enum values and dates are in Buddhist era', async ({ page }) => {
    await login(page, USERS.officer);
    for (const path of ['/officer/requisitions', '/officer/purchase-requests', '/officer/stock', '/officer/reports/monthly']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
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
    await expect(page.getByTestId('requisition-type-fields')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('material-card').first()).toBeVisible();
    const navigation = page.getByTestId('requester-header-nav');
    const newRequisition = navigation.getByTestId('nav-new-requisition-mobile');
    const status = navigation.getByTestId('nav-item-status-mobile');
    await expect(navigation).toBeVisible();
    await expect(page.locator('main').getByTestId('main-nav')).toBeHidden();
    await expect(newRequisition).toHaveAttribute('aria-current', 'page');
    const headerBox = (await page.locator('header').boundingBox())!;
    const navBox = (await navigation.boundingBox())!;
    expect(navBox.y).toBeCloseTo(headerBox.y + headerBox.height, 0);
    expect(navBox.x).toBeCloseTo(headerBox.x, 0);
    expect(navBox.width).toBeCloseTo(headerBox.width, 0);
    await expect(page.locator('header')).toHaveCSS('border-bottom-width', '0px');
    for (const link of [newRequisition, status]) {
      expect((await link.boundingBox())!.width).toBeCloseTo(navBox.width / 2, 0);
      await expect(link).toHaveCSS('border-radius', '0px');
      await expect(link).toHaveCSS('box-shadow', 'none');
      await expect(link).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(link).toHaveCSS('border-inline-start-width', '0px');
      await expect(link).toHaveCSS('border-inline-end-width', '0px');
    }
    const underline = 'rgb(253, 149, 67)';
    await expect(newRequisition).toHaveCSS('border-bottom-color', underline);
    await expect(status).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
    const layout = await page.getByTestId('material-list-header').evaluate((header) => {
      const workspace = header.closest('main')!.parentElement!;
      const nav = document.querySelector('[data-testid="requester-header-nav"]')!;
      const navTop = nav.getBoundingClientRect().top;
      workspace.scrollTop = 260;
      const headerGap = header.getBoundingClientRect().top - workspace.getBoundingClientRect().top;
      const scrolled = workspace.scrollTop;
      const navShift = nav.getBoundingClientRect().top - navTop;
      const cart = workspace.querySelector('[data-testid="cart"]')!;
      const list = workspace.querySelector('[data-testid="material-list"]')!;
      const cartTop = cart.getBoundingClientRect().top;
      const { left, width } = workspace.getBoundingClientRect();
      const center = left + width / 2;
      const listReachesCart = list.contains(document.elementFromPoint(center, cartTop - 2));
      const cartCoversList = list.getBoundingClientRect().bottom > cartTop && cart.contains(document.elementFromPoint(center, cartTop + 2));
      const workspacePadding = getComputedStyle(workspace).paddingBottom;
      workspace.scrollTop = workspace.scrollHeight;
      const footerBottom = workspace.querySelector('footer')!.getBoundingClientRect().bottom;
      workspace.scrollTop = 0;
      return { headerGap, navShift, scrolled, listReachesCart, cartCoversList, workspacePadding, footerBottom, cartTop };
    });
    expect(layout.headerGap).toBeCloseTo(20, 0);
    expect(layout.scrolled).toBeGreaterThan(0);
    expect(layout.navShift).toBeCloseTo(0, 0);
    expect(layout.listReachesCart).toBe(true);
    expect(layout.cartCoversList).toBe(true);
    expect(layout.workspacePadding).toBe('0px');
    expect(layout.footerBottom).toBeLessThanOrEqual(layout.cartTop + 1);
    await status.click();
    await expect(page).toHaveURL(/\/requisitions\/status$/);
    await expect(status).toHaveAttribute('aria-current', 'page');
    await expect(status).toHaveCSS('border-bottom-color', underline);
    await expect(newRequisition).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
    await newRequisition.click();
    await expect(page).toHaveURL(/\/requisitions\/new$/);
    const columns = await page.getByTestId('material-list').evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(2);
    await expect(page.getByTestId('desktop-material-filters')).toBeHidden();
    await page.getByTestId('material-filters').click();
    await expect(page.getByRole('dialog', { name: 'กรองวัสดุ' }).getByRole('checkbox').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('add-to-cart').first().click();
    await openReview(page);
    await expect(navigation).toBeHidden();
    await expect(page.getByTestId('requisition-type-fields')).toBeVisible();
    const table = (await page.getByTestId('review-table').boundingBox())!;
    const typeFields = (await page.getByTestId('requisition-type-fields').boundingBox())!;
    expect(typeFields.y).toBeGreaterThanOrEqual(table.y + table.height);
    await chooseRoom(page);
    for (const path of ['/requisitions/new/review', '/requisitions/new', '/requisitions/status', '/requisitions/status?tab=purchases']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
    }
    const header = page.locator('header');
    await expect(header.getByAltText('CSIT')).toBeVisible();
    await expect(header.getByText('ระบบจัดการวัสดุ', { exact: true })).toBeHidden();
    await expect(header.getByTestId('notification-bell')).toBeVisible();
    await expect(header.getByTestId('user-menu-toggle')).toBeHidden();
    const menu = page.getByTestId('menu-toggle');
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('mobile-user-info')).toContainText('ผู้เบิก');
    await expect(page.getByTestId('mobile-logout')).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  });

  test('review keeps the submit button visible when the material list is long', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await login(page, USERS.requester1);
    const addButtons = page.getByTestId('add-to-cart');
    await expect(addButtons.nth(7)).toBeVisible();
    for (const button of (await addButtons.all()).slice(0, 11)) await button.click();
    await openReview(page);

    const rows = page.getByTestId('review-row');
    await expect(rows.first().getByRole('cell').first().getByTestId('review-material-image')).toBeVisible();
    await expect(page.getByTestId('review-table')).toHaveCSS('border-top-width', '1px');
    await expect(page.getByTestId('requisition-type-fields').locator('..').getByRole('heading', { name: 'ประเภทการเบิก' })).toBeVisible();
    const gutter = await page.locator('main').evaluate((main) => parseFloat(getComputedStyle(main).paddingInlineStart));
    const brand = (await page.getByAltText('CSIT').boundingBox())!;
    expect(gutter).toBeGreaterThan(24);
    expect(brand.x).toBeCloseTo(gutter, 0);
    const originalBackground = await rows.first().evaluate((row) => getComputedStyle(row).backgroundColor);
    await rows.first().hover();
    await expect(rows.first()).not.toHaveCSS('background-color', originalBackground);
    const list = page.getByRole('region', { name: 'รายการวัสดุที่ขอเบิก' });
    expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);

    const submit = page.getByTestId('review-submit');
    const desktopButton = (await submit.boundingBox())!;
    const table = (await list.locator('..').boundingBox())!;
    const footer = (await page.locator('footer').boundingBox())!;
    expect(desktopButton.x).toBeGreaterThan(table.x + table.width);
    expect(desktopButton.y + desktopButton.height).toBeLessThanOrEqual(footer.y);
    expect(table.y + table.height).toBeCloseTo(desktopButton.y + desktopButton.height, 0);

    await page.setViewportSize({ width: 360, height: 740 });
    const mobileButton = (await submit.boundingBox())!;
    expect(mobileButton.y).toBeGreaterThanOrEqual(0);
    expect(mobileButton.y + mobileButton.height).toBeLessThanOrEqual(740);
    const count = await rows.count();
    await rows.first().getByRole('button', { name: /ลบ.*ออกจากตะกร้า/ }).click();
    await expect(rows).toHaveCount(count - 1);
    await expect(page.getByTestId('review-item-count')).toHaveText(String(count - 1));
  });
});

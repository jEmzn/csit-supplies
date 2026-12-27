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
    const drawer = page.getByTestId('mobile-menu');
    const menu = page.getByTestId('menu-toggle');
    const newRequisition = drawer.getByTestId('nav-new-requisition-mobile');
    const status = drawer.getByTestId('nav-item-status-mobile');
    await expect(navigation).toBeHidden();
    await expect(page.locator('main').getByTestId('main-nav')).toBeHidden();
    await expect(page.locator('header')).toHaveCSS('border-bottom-width', '0px');
    await menu.click();
    await expect(newRequisition).toHaveAttribute('aria-current', 'page');
    await expect.poll(async () => {
      const box = await drawer.boundingBox();
      return box && Math.round(box.x + box.width);
    }).toBe(360);
    const drawerBox = (await drawer.boundingBox())!;
    expect(drawerBox.y).toBeCloseTo(0, 0);
    expect(drawerBox.x).toBeGreaterThan(0);
    expect(drawerBox.x + drawerBox.width).toBeCloseTo(360, 0);
    expect(drawerBox.height).toBeCloseTo(740, 0);
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
    const layout = await page.getByTestId('material-list-header').evaluate((header) => {
      const workspace = header.closest('main')!.parentElement!;
      const menu = document.querySelector('[data-testid="menu-toggle"]')!;
      const top = menu.getBoundingClientRect().top;
      workspace.scrollTop = 260;
      const headerGap = header.getBoundingClientRect().top - workspace.getBoundingClientRect().top;
      const scrolled = workspace.scrollTop;
      const navShift = menu.getBoundingClientRect().top - top;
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
    expect(layout.headerGap).toBeCloseTo(12, 0);
    expect(layout.scrolled).toBeGreaterThan(0);
    expect(layout.navShift).toBeCloseTo(0, 0);
    expect(layout.listReachesCart).toBe(true);
    expect(layout.cartCoversList).toBe(true);
    expect(layout.workspacePadding).toBe('0px');
    expect(layout.footerBottom).toBeLessThanOrEqual(layout.cartTop + 1);
    await menu.click();
    await status.click();
    await expect(page).toHaveURL(/\/requisitions\/status$/);
    await expect(drawer).toBeHidden();
    await menu.click();
    await expect(status).toHaveAttribute('aria-current', 'page');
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
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('mobile-user-info')).toContainText('ผู้เบิก');
    await expect(drawer.getByRole('link', { name: 'โปรไฟล์' })).toHaveAttribute('href', '/profile');
    await expect(page.getByTestId('mobile-logout')).toBeVisible();
    expect(errors).toEqual([]);
    await context.close();
  });

  test('tablet puts search actions beneath the search field and navigation in the right drawer', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await login(page, USERS.requester1);
    await expect(page.getByTestId('requester-header-nav')).toBeHidden();
    await expect(page.getByTestId('desktop-material-filters')).toBeHidden();
    const search = (await page.getByTestId('material-search').boundingBox())!;
    for (const action of [
      page.getByTestId('material-filters'),
      page.getByTestId('open-purchase-request'),
      page.getByRole('group', { name: 'มุมมองรายการวัสดุ' }),
    ]) {
      await expect(action).toBeVisible();
      expect((await action.boundingBox())!.y).toBeGreaterThanOrEqual(search.y + search.height);
    }
    await page.getByTestId('menu-toggle').click();
    const drawer = page.getByTestId('mobile-menu');
    await expect(drawer).toHaveCSS('animation-name', 'account-drawer-enter');
    const headerColor = await page.locator('header').evaluate((header) => getComputedStyle(header).backgroundColor);
    await expect(drawer).toHaveCSS('background-color', headerColor);
    await expect.poll(async () => {
      const box = await drawer.boundingBox();
      return box && Math.round(box.x + box.width);
    }).toBe(1024);
    await drawer.getByRole('link', { name: 'โปรไฟล์' }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByRole('heading', { name: 'โปรไฟล์' })).toBeVisible();
  });

  test('review scrolls the whole page and puts the summary under the requisition settings', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await login(page, USERS.requester1);
    const addButtons = page.getByTestId('add-to-cart');
    await expect(addButtons.nth(7)).toBeVisible();
    for (const button of (await addButtons.all()).slice(0, 11)) await button.click();
    await openReview(page);

    const navigation = page.getByTestId('requester-header-nav');
    await expect(navigation.getByRole('link', { name: 'เบิกวัสดุ' })).toHaveAttribute('aria-current', 'page');
    await expect(navigation.getByRole('link', { name: 'ประวัติ' })).toBeVisible();
    await expect(navigation.getByRole('link', { name: 'โปรไฟล์' })).toBeVisible();
    const materials = page.getByRole('region', { name: 'รายการวัสดุ', exact: true });
    await expect(materials.getByTestId('review-edit')).toBeVisible();
    await expect(materials).toHaveAttribute('data-slot', 'card');
    const rows = page.getByTestId('review-row');
    await expect(rows.first().getByRole('cell').first().getByTestId('review-material-image')).toBeVisible();
    await expect(materials).toContainText(`${await rows.count()} รายการ`);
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
    const scroll = await list.evaluate((element) => {
      const main = element.closest('main')!;
      const workspace = main.parentElement!;
      return {
        tableFits: element.scrollHeight === element.clientHeight,
        mainFits: main.scrollHeight === main.clientHeight,
        pageScrolls: workspace.scrollHeight > workspace.clientHeight,
        scrollbarWidth: getComputedStyle(workspace, '::-webkit-scrollbar').width,
        scrollbarColor: getComputedStyle(workspace, '::-webkit-scrollbar-thumb').backgroundColor,
      };
    });
    expect(scroll).toEqual({ tableFits: true, mainFits: true, pageScrolls: true, scrollbarWidth: '4px', scrollbarColor: 'rgb(201, 201, 201)' });

    const summary = page.getByRole('region', { name: 'สรุปใบเบิกวัสดุ' });
    const settingsGroup = page.getByTestId('review-sidebar');
    const settings = (await settingsGroup.boundingBox())!;
    const materialsCard = (await materials.boundingBox())!;
    const summaryCard = (await summary.boundingBox())!;
    expect(materialsCard.width).toBeCloseTo((await settingsGroup.locator('..').boundingBox())!.width, 0);
    expect(summaryCard.x).toBeCloseTo(settings.x, 0);
    expect(summaryCard.y).toBeGreaterThanOrEqual(settings.y + settings.height);
    const submit = summary.getByTestId('review-submit');
    await submit.scrollIntoViewIfNeeded();
    const desktopButton = (await submit.boundingBox())!;
    const table = (await list.locator('..').boundingBox())!;
    const footer = (await page.locator('footer').boundingBox())!;
    expect(desktopButton.x).toBeGreaterThan(table.x + table.width);
    expect(desktopButton.y + desktopButton.height).toBeLessThanOrEqual(footer.y);

    await page.setViewportSize({ width: 360, height: 740 });
    await submit.scrollIntoViewIfNeeded();
    const mobileButton = (await submit.boundingBox())!;
    expect(mobileButton.y).toBeGreaterThanOrEqual(0);
    expect(mobileButton.y + mobileButton.height).toBeLessThanOrEqual(740);
    const count = await rows.count();
    const firstRow = rows.first();
    await firstRow.scrollIntoViewIfNeeded();
    const quantity = firstRow.getByRole('textbox');
    const beforeTap = await quantity.inputValue();
    await quantity.click();
    await expect(quantity).toHaveValue(beforeTap);
    await expect(quantity.locator('..').getByRole('button')).toHaveCount(2);
    const row = (await firstRow.boundingBox())!;
    await expect(firstRow).toHaveAttribute('data-remove-revealed', 'false');
    await page.mouse.move(row.x + 112, row.y + row.height / 2);
    await page.mouse.down();
    await page.mouse.move(row.x + 40, row.y + row.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(firstRow).toHaveAttribute('data-remove-revealed', 'true');
    await firstRow.getByRole('button', { name: /ลบ.*ออกจากตะกร้า/ }).click();
    await expect(rows).toHaveCount(count - 1);
    await expect(page.getByTestId('review-item-count')).toHaveText(String(count - 1));
  });
});

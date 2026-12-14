import { test, expect } from '@playwright/test';

test.describe('Libreta PWA — Offline & Core Flows', () => {
  test('zero external network requests, loads demo, and uses consistent currency', async ({ page }) => {
    const externalRequests = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1:4173') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });

    await page.goto('/');
    await expect(page.locator('#globalDebt')).toHaveText('S/ 0.00');
    await expect(page.locator('#btnLoadDemoEmpty')).toBeVisible();

    await page.click('#btnLoadDemoEmpty');
    await expect(page.locator('#globalClientsCount')).toHaveText('5');
    await expect(page.locator('#globalOverdueCount')).toHaveText('1');
    await expect(page.locator('#clientName')).toHaveText('Don José Carlos');
    await expect(page.locator('#creditAlertBanner')).toBeVisible();

    expect(externalRequests).toEqual([]);
  });

  test('command bar creates client, logs debt/payment, deletes tx and undoes', async ({ page }) => {
    await page.goto('/');

    const search = page.locator('#searchInput');
    await search.fill('+Carlos Gómez');
    await search.press('Enter');
    await expect(page.locator('#clientName')).toHaveText('Carlos Gómez');

    await search.fill('Carlos -15.50 arroz');
    await search.press('Enter');
    await expect(page.locator('#clientBalance')).toContainText('15.50');

    await search.fill('Carlos +5 abono');
    await search.press('Enter');
    await expect(page.locator('#clientBalance')).toContainText('10.50');
    await expect(page.locator('#historyList .history-item')).toHaveCount(2);

    await page.locator('[data-del-tx]').first().click();
    await expect(page.locator('#historyList .history-item')).toHaveCount(1);

    await page.click('#btnUndoAction');
    await expect(page.locator('#historyList .history-item')).toHaveCount(2);
    await expect(page.locator('#clientBalance')).toContainText('10.50');
  });

  test('escapes XSS payloads in client names and concepts', async ({ page }) => {
    await page.goto('/');
    const search = page.locator('#searchInput');
    await search.fill('+<img src=x onerror="window.__xss=true">');
    await search.press('Enter');

    const xssTriggered = await page.evaluate(() => window.__xss === true);
    expect(xssTriggered).toBe(false);
    await expect(page.locator('#clientName')).toContainText('<img src=x');
  });

  test('switches currency, filters overdue debtors, and exports CSV', async ({ page }) => {
    await page.goto('/');
    await page.click('#btnLoadDemoEmpty');

    await page.click('#btnOpenSettings');
    await page.selectOption('#settingCurrency', 'MXN');
    await page.click('#btnSaveSettings');
    await expect(page.locator('#globalDebt')).toContainText('MX$');

    await page.click('[data-filter="overdue"]');
    await expect(page.locator('#clientsList .client-row')).toHaveCount(1);
    await expect(page.locator('#clientsList')).toContainText('Don José Carlos');

    await page.click('#btnOpenReports');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('#btnExportCsvReport')
    ]);
    expect(download.suggestedFilename()).toMatch(/^libreta-clientes-.*\.csv$/);
  });

  test('works completely offline after Service Worker registration', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });

    const search = page.locator('#searchInput');
    await search.fill('+Ana Offline');
    await search.press('Enter');
    await expect(page.locator('#clientName')).toHaveText('Ana Offline');
    await search.fill('Ana -22.50 leche');
    await search.press('Enter');
    await expect(page.locator('#clientBalance')).toContainText('22.50');

    await context.setOffline(true);
    await page.reload();

    await expect(page.locator('#globalClientsCount')).toHaveText('1');
    await expect(page.locator('#clientsList')).toContainText('Ana Offline');
  });
});

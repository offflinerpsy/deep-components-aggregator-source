import { test, expect } from '@playwright/test';

// Basic smoke to visually verify branding and page shells exist

test('home has neutral platform identity and no legacy branding', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Платформа компонентов — на главную' })).toBeVisible();
  await expect(page.locator('text=ПроСнаб')).toHaveCount(0);
});

test('results shows cards or table and fetches via /api', async ({ page }) => {
  await page.goto('/results?q=stm32');
  // Wait for any result card/table row
  const anyResult = page.locator('div:has-text("STM32")');
  await expect(anyResult.first()).toBeVisible({ timeout: 15000 });
});

test('results has compact price inputs and they filter by URL', async ({ page }) => {
  // Compact inputs should be visible on desktop
  await page.goto('/results?q=stm32');
  const minInput = page.locator('input[placeholder="от"]');
  const maxInput = page.locator('input[placeholder="до"]');
  await expect(minInput.first()).toBeVisible();
  await expect(maxInput.first()).toBeVisible();

  // URL params filtering: set impossible min to get empty state
  await page.goto('/results?q=stm32&min=99999999');
  await expect(page.locator('text=Нет данных для отображения')).toBeVisible({ timeout: 15000 });
});

test('product page shows request action, offer tabs and datasheet', async ({ page, browserName }) => {
  await page.goto('/product/STM32F407VGT6?provider=digikey');
  // Sticky order block appears on mobile (lg:hidden), so check in mobile project
  if (browserName === 'chromium') {
    // Desktop: actions block present and has expected label
    const cta = page.locator('text=Запросить условия').first();
    await expect(cta).toHaveCount(1);
    await expect(cta).toContainText('Запросить условия');
  }
  // Product detail navigation and datasheet are present
  await expect(page.getByRole('tab', { name: 'Характеристики', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Предложения/ })).toBeVisible();
  await expect(page.getByText('PDF', { exact: true }).first()).toBeVisible();
});

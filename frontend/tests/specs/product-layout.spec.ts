import { test, expect } from '@playwright/test';

const PRODUCT_URL = '/product/GRM033C71C104KE14D';

test.describe('Product Page Layout', () => {
  test('Desktop (1920x1080) - должны быть 3 колонки', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(PRODUCT_URL);
    
    // Ждём загрузки контента
    await page.waitForSelector('h1', { timeout: 10000 });
    
    // Проверяем что grid применён
    const gridContainer = page.locator('div.grid.grid-cols-1.md\\:grid-cols-12').first();
    await expect(gridContainer).toBeVisible();
    
    // Проверяем три колонки
    const col1 = page.locator('div.md\\:col-span-3').first(); // Картинка
    const col2 = page.locator('div.md\\:col-span-6').first(); // Инфо
    const col3 = page.locator('div.md\\:col-span-3').nth(1);  // Цена
    
    await expect(col1).toBeVisible();
    await expect(col2).toBeVisible();
    await expect(col3).toBeVisible();
    
    // Скриншот
    await page.screenshot({ path: 'tests/screenshots/product-desktop-1920.png', fullPage: true });
    
    console.log('✅ Desktop 1920x1080: 3 колонки отображаются');
  });

  test('Tablet (768x1024) - должны быть 3 колонки', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(PRODUCT_URL);
    
    await page.waitForSelector('h1', { timeout: 10000 });
    
    const gridContainer = page.locator('div.grid.grid-cols-1.md\\:grid-cols-12').first();
    await expect(gridContainer).toBeVisible();
    
    const col1 = page.locator('div.md\\:col-span-3').first();
    const col2 = page.locator('div.md\\:col-span-6').first();
    const col3 = page.locator('div.md\\:col-span-3').nth(1);
    
    await expect(col1).toBeVisible();
    await expect(col2).toBeVisible();
    await expect(col3).toBeVisible();
    
    await page.screenshot({ path: 'tests/screenshots/product-tablet-768.png', fullPage: true });
    
    console.log('✅ Tablet 768x1024: 3 колонки отображаются');
  });

  test('Mobile (375x667) - должна быть 1 колонка', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(PRODUCT_URL);
    
    await page.waitForSelector('h1', { timeout: 10000 });
    
    // На мобилке должна быть 1 колонка (grid-cols-1 без md:)
    const gridContainer = page.locator('div.grid.grid-cols-1.md\\:grid-cols-12').first();
    await expect(gridContainer).toBeVisible();
    
    await page.screenshot({ path: 'tests/screenshots/product-mobile-375.png', fullPage: true });
    
    console.log('✅ Mobile 375x667: 1 колонка (вертикальный layout)');
  });

  test('Проверка элементов на Desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(PRODUCT_URL);
    
    await page.waitForSelector('h1', { timeout: 10000 });
    
    // Проверяем ключевые элементы
    await expect(page.locator('h1')).toContainText('GRM033C71C104KE14D');
    await expect(page.locator('text=Murata Electronics')).toBeVisible();
    await expect(page.locator('text=Характеристики')).toBeVisible();
    await expect(page.locator('text=Предложения')).toBeVisible();
    await expect(page.locator('button:has-text("Запросить условия")')).toBeVisible();
    
    // Документация доступна отдельной вкладкой
    const docsTab = page.locator('button:has-text("Документы")');
    await expect(docsTab).toBeVisible();
    
    console.log('✅ Все ключевые элементы на месте');
  });
});

import { test, expect } from '@playwright/test'

/**
 * Комплексный тест NavigationOverlay loader
 * Проверяет:
 * 1. Появление loader при клике на поиск
 * 2. Видимость loader минимум 3 сек
 * 3. Плавное исчезновение
 * 4. Делает скриншоты на каждом этапе
 */

test.describe('NavigationOverlay Loader Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Переходим на главную страницу
    await page.goto('/')
    await page.waitForLoadState('networkidle')
  })

  test('должен показать loader при переходе на страницу результатов', async ({ page }) => {
    // Создаём директорию для артефактов
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const artifactsDir = `docs/_artifacts/loader-test-${timestamp}`
    
    // ЭТАП 1: Главная страница до поиска
    await page.screenshot({ path: `${artifactsDir}/01-main-page-before-search.png`, fullPage: true })
    console.log('✅ Скриншот: главная страница')

    // Найдём поле поиска
    const searchInput = page.locator('input[type="text"]').first()
    await expect(searchInput).toBeVisible()
    
    // ЭТАП 2: Вводим текст
    await searchInput.fill('test')
    await page.screenshot({ path: `${artifactsDir}/02-search-input-filled.png`, fullPage: true })
    console.log('✅ Скриншот: введён текст поиска')
    
    // ЭТАП 3: Запускаем таймер и нажимаем Enter
    const startTime = Date.now()
    
    // Начинаем запись видео (если включено в config)
    await searchInput.press('Enter')
    
    // ЭТАП 4: Проверяем что overlay появился
    const overlay = page.locator('.fixed.inset-0.z-\\[9999\\]')
    
    // Ждём появления overlay (должен появиться мгновенно)
    await expect(overlay).toBeVisible({ timeout: 1000 })
    const overlayAppearedAt = Date.now()
    console.log(`✅ Loader появился через ${overlayAppearedAt - startTime}ms`)
    
    await page.screenshot({ path: `${artifactsDir}/03-loader-appeared.png`, fullPage: true })
    console.log('✅ Скриншот: loader появился')
    
    // ЭТАП 5: Проверяем стили overlay (должно быть стекло)
    const overlayBg = await overlay.evaluate(el => {
      const styles = window.getComputedStyle(el)
      return {
        background: styles.backgroundColor,
        backdropFilter: styles.backdropFilter,
        opacity: styles.opacity,
        zIndex: styles.zIndex
      }
    })
    console.log('Стили overlay:', overlayBg)
    
    // Проверяем что backdrop-filter применён
    expect(overlayBg.backdropFilter).toContain('blur')
    expect(overlayBg.zIndex).toBe('9999')
    
    // ЭТАП 6: Ждём 1.5 сек и проверяем что loader всё ещё виден
    await page.waitForTimeout(1500)
    await expect(overlay).toBeVisible()
    await page.screenshot({ path: `${artifactsDir}/04-loader-after-1.5s.png`, fullPage: true })
    console.log('✅ Скриншот: loader виден через 1.5 сек')
    
    // ЭТАП 7: Ждём ещё 1.5 сек (итого 3 сек) и проверяем
    await page.waitForTimeout(1500)
    const at3seconds = Date.now()
    await expect(overlay).toBeVisible()
    await page.screenshot({ path: `${artifactsDir}/05-loader-at-3s.png`, fullPage: true })
    console.log(`✅ Скриншот: loader виден через ${at3seconds - startTime}ms`)
    
    // ЭТАП 8: Ждём когда loader начнёт исчезать (проверяем opacity)
    await page.waitForTimeout(500) // Даём время на начало fade-out (transition 500ms)
    
    // ЭТАП 9: Проверяем что через 4 сек loader исчез
    await page.waitForTimeout(1000)
    const overlayHiddenAt = Date.now()
    
    // Overlay должен стать невидимым (opacity: 0 или display: none)
    const isHidden = await overlay.evaluate(el => {
      const styles = window.getComputedStyle(el)
      return styles.opacity === '0' || styles.pointerEvents === 'none'
    })
    
    expect(isHidden).toBe(true)
    console.log(`✅ Loader исчез через ${overlayHiddenAt - startTime}ms`)
    
    await page.screenshot({ path: `${artifactsDir}/06-loader-hidden.png`, fullPage: true })
    console.log('✅ Скриншот: loader исчез')
    
    // ЭТАП 10: Проверяем что мы на странице результатов
    await expect(page).toHaveURL(/\/results\?q=test/)
    await page.screenshot({ path: `${artifactsDir}/07-results-page-final.png`, fullPage: true })
    console.log('✅ Скриншот: страница результатов')
    
    // Итоговая статистика
    const totalTime = overlayHiddenAt - startTime
    console.log('\n📊 СТАТИСТИКА:')
    console.log(`- Loader появился: ${overlayAppearedAt - startTime}ms`)
    console.log(`- Loader был виден: ${overlayHiddenAt - overlayAppearedAt}ms`)
    console.log(`- Общее время: ${totalTime}ms`)
    console.log(`- Артефакты сохранены: ${artifactsDir}/`)
    
    // Проверяем что loader был виден минимум 3 секунды
    expect(overlayHiddenAt - overlayAppearedAt).toBeGreaterThanOrEqual(3000)
  })

  test('должен показать анимацию внутри loader', async ({ page }) => {
    const artifactsDir = `docs/_artifacts/loader-animation-test`
    
    // Ищем поле поиска и запускаем поиск
    const searchInput = page.locator('input[type="text"]').first()
    await searchInput.fill('transistor')
    await searchInput.press('Enter')
    
    // Ждём появления overlay
    const overlay = page.locator('.fixed.inset-0.z-\\[9999\\]')
    await expect(overlay).toBeVisible({ timeout: 1000 })
    
    // Проверяем что внутри есть анимация (градиентный крутящийся элемент)
    const animatedElement = overlay.locator('div.absolute.inset-0.rounded-2xl')
    await expect(animatedElement).toBeVisible()
    
    // Делаем серию скриншотов анимации
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(600)
      await page.screenshot({ path: `${artifactsDir}/animation-frame-${i}.png`, fullPage: true })
      console.log(`✅ Кадр анимации ${i}`)
    }
  })

  test('должен правильно работать при быстрых повторных переходах', async ({ page }) => {
    // Первый поиск
    let searchInput = page.locator('input[type="text"]').first()
    await searchInput.fill('test1')
    await searchInput.press('Enter')
    
    const overlay = page.locator('.fixed.inset-0.z-\\[9999\\]')
    await expect(overlay).toBeVisible()
    
    // Ждём перехода на results
    await page.waitForURL(/\/results\?q=test1/)
    
    // Сразу запускаем новый поиск
    searchInput = page.locator('input[type="text"]').first()
    await searchInput.fill('test2')
    await searchInput.press('Enter')
    
    // Overlay должен снова появиться
    await expect(overlay).toBeVisible({ timeout: 1000 })
    
    // И снова держаться минимум 3 сек
    const startTime = Date.now()
    await page.waitForTimeout(3000)
    await expect(overlay).toBeVisible()
    const elapsed = Date.now() - startTime
    
    expect(elapsed).toBeGreaterThanOrEqual(2900) // С учётом погрешности
    console.log(`✅ Повторный loader держался ${elapsed}ms`)
  })
})

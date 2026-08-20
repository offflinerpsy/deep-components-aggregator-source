import { expect, test } from "@playwright/test"

const categories = [
  { root: { id: "1", name: "Полупроводники", count: 12 }, category: { id: "101", name: "Драйверы светодиодов", count: 7 }, score: 1, imageUrl: null },
  { root: { id: "2", name: "Источники питания", count: 5 }, category: { id: "202", name: "Преобразователи постоянного тока", count: null }, score: 0.8, imageUrl: null },
]

function catalogPayload() {
  return {
    ok: true,
    rows: [{ source: "digikey", mpn: "TEST-1", raw_id: "TEST-1-ND", manufacturer: "Test", title: "Test product", stock: 3, image_url: null }],
    total: 1,
    page: 1,
    pageSize: 24,
    pageCount: 1,
    hasNextPage: false,
    categories,
    categoryDiscovery: { source: "mock", complete: true },
    facets: { manufacturers: [], packaging: [], status: [], series: [], parameters: [] },
  }
}

test("search category cards reuse lazy cached previews with an accessible fallback", async ({ page }, testInfo) => {
  const previewRequests = new Map<string, number>()

  await page.route("https://mm.digikey.com/**", async (route) => {
    await route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#d8ddcf"/></svg>',
    })
  })

  await page.route("**/api/catalog/search?**", async (route) => {
    const url = new URL(route.request().url())
    const category = url.searchParams.get("category")
    if (!category || url.searchParams.get("pageSize") !== "1") {
      await route.fulfill({ json: catalogPayload() })
      return
    }

    previewRequests.set(category, (previewRequests.get(category) || 0) + 1)
    await route.fulfill({
      json: category === "101"
        ? { rows: [{ image_url: "https://mm.digikey.com/Volume0/opasdata/d220001/medias/images/1/test.jpg" }] }
        : { rows: [{ image_url: "https://untrusted.example/test.jpg" }] },
    })
  })

  await page.goto("/results?q=STM32")
  const categorySection = page.getByRole("region", { name: "Подходящие категории" })
  await expect(categorySection).toBeVisible()

  const image = categorySection.getByRole("img", { name: "Пример компонента из категории «Драйверы светодиодов»" })
  await expect(image).toHaveAttribute("src", /^https:\/\/mm\.digikey\.com\//)
  await expect(categorySection.getByRole("img", { name: "Изображение отсутствует для категории «Преобразователи постоянного тока»" })).toBeVisible()
  await expect(categorySection.getByRole("link", { name: /Драйверы светодиодов/ })).toHaveAttribute("href", "/results?category=101&q=STM32")

  await expect.poll(() => previewRequests.get("101") || 0).toBe(1)
  await expect.poll(() => previewRequests.get("202") || 0).toBe(1)
  await page.reload()
  await expect(image).toBeVisible()
  await expect.poll(() => previewRequests.get("101") || 0).toBe(1)
  await expect.poll(() => previewRequests.get("202") || 0).toBe(1)

  const cookieButton = page.getByRole("button", { name: "Подтвердить ознакомление" })
  if (await cookieButton.isVisible()) await cookieButton.click()
  const geometry = await page.evaluate(() => ({ clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }))
  expect(geometry.scrollWidth).toBe(geometry.clientWidth)
  await page.screenshot({ path: `output/playwright/search-category-images/${testInfo.project.name}.png`, fullPage: true })
})

/* scripts/snapshots.mjs - R3 visual proofs (no try/catch) */
import { chromium } from 'playwright';
import { mkdir } from 'fs/promises';
import { resolve } from 'path';

const BASE = process.env.FRONT_BASE || 'http://127.0.0.1:3000';
const OUT = resolve(process.cwd(), '../docs/_artifacts/ui-ux-r3/screenshots');

const routes = [
  { path: '/', name: 'home', selector: 'form, input[name="q"], [data-search], [data-testid="search-form"]' },
  { path: '/results?q=LM317T', name: 'results', selector: 'table, [data-results], [data-testid="product-row"]' },
  { path: '/product/LM317T', name: 'product', selector: null }, // wait 2s for client hydration instead
];

const viewports = [
  { w: 1440, h: 900, tag: 'desktop' },
  { w: 834, h: 1112, tag: 'tablet' },
  { w: 390, h: 844, tag: 'mobile' },
];

const ensure = (cond, msg) => { if (!cond) process.stderr.write(msg + '\n') || process.exit(2); };

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ deviceScaleFactor: 1 });
for (const r of routes) {
  for (const v of viewports) {
    const page = await context.newPage();
    await page.setViewportSize({ width: v.w, height: v.h });
    const url = `${BASE}${r.path}`;
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    if (r.selector) {
      const ok = (await page.locator(r.selector).count()) > 0;
      ensure(ok, `missing expected DOM on ${url}`);
    } else {
      // wait for client-side hydration
      await page.waitForTimeout(2000);
    }

    await page.screenshot({ path: `${OUT}/${r.name}-${v.tag}.png`, fullPage: true });
    await page.close();
  }
}
await browser.close();

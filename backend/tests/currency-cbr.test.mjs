import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const rateDirectory = mkdtempSync(join(tmpdir(), 'deep-agg-cbr-'));
process.env.RATES_FILE_PATH = join(rateDirectory, 'rates.json');
const cbr = await import('../src/currency/cbr.mjs');
const pricing = await import('../src/pricing/markup.mjs');

const sampleXml = `<?xml version="1.0" encoding="windows-1251"?><ValCurs Date="17.08.2026" name="Foreign Currency Market"><Valute><CharCode>USD</CharCode><Nominal>1</Nominal><Name>Доллар США</Name><Value>80,1234</Value></Valute><Valute><CharCode>CNY</CharCode><Nominal>10</Nominal><Name>Китайских юаней</Name><Value>111,5000</Value></Valute></ValCurs>`;

test('parses the official CBR nominal and effective date', () => {
  const rates = cbr.parseCbrRates(sampleXml, 12345);
  assert.deepEqual(rates, { timestamp: 12345, effective_date: '17.08.2026', rates: { USD: 80.1234, CNY: 11.15 } });
});

test('does not replace the last official cache when a forced refresh fails', async () => {
  const original = cbr.parseCbrRates(sampleXml, 12345);
  cbr.saveRates(original);
  await assert.rejects(() => cbr.forceRefreshRates(async () => { throw new Error('CBR unavailable'); }), /CBR unavailable/);
  assert.deepEqual(cbr.loadRates(), original);
  assert.equal(cbr.toRub(2, 'USD'), 160.25);
});

test('recalculates supplier amounts using the selected USD or EUR calculation base', () => {
  cbr.saveRates({ timestamp: 12345, effective_date: '17.08.2026', rates: { USD: 80, EUR: 100 } });
  assert.equal(pricing.calculateSupplierPriceInRub(10, 'USD', 'USD'), 800);
  assert.equal(pricing.calculateSupplierPriceInRub(10, 'USD', 'EUR'), 800);
  const product = pricing.applyMarkupToPublicProduct({ pricing: [{ qty: 1, price: 10, currency: 'USD', price_rub: 1 }] }, 20, 'EUR');
  assert.equal(product.pricing[0].price, 10);
  assert.equal(product.pricing[0].price_rub, 960);
  assert.equal(product.min_price_rub, 960);
});

test.after(() => rmSync(rateDirectory, { recursive: true, force: true }));

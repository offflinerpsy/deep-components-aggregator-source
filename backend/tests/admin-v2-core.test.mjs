import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMarkupToPublicProduct, applyMarkupValue, getMarkupPercentage, isValidMarkupPercentage, normalizeMarkupPercentage, resolveAuthoritativeOrderSnapshot } from '../src/pricing/markup.mjs';
import { sanitizeCmsHtml } from '../src/security/cms-sanitize.mjs';
import { requireAdmin, requireManager } from '../middleware/requireAdmin.js';

function dbFixture(product = null) {
  return {
    prepare(sql) {
      return {
        get: (...params) => {
          if (sql.includes("key = 'markup_percentage'")) return { value: '20' };
          if (sql.includes("key = 'pricing_policy'")) return undefined;
          if (sql.includes('FROM product_cache')) return product ? { product: JSON.stringify(product) } : undefined;
          return undefined;
        },
        run: () => ({ changes: 1 })
      };
    }
  };
}

function runMiddleware(fn, req) {
  const result = { status: null, body: null, headers: {} };
  const res = { setHeader: (key, value) => { result.headers[key] = value; }, status: (code) => { result.status = code; return res; }, json: (body) => { result.body = body; return res; } };
  let next = false;
  fn(req, res, () => { next = true; });
  return { next, result };
}

test('pricing applies the percentage exactly once to public price shapes', () => {
  const product = { min_price_rub: 100, bestPrice: 90, priceBreaks: [{ qty: 1, price_rub: 100 }], pricing: [{ qty: 1, price_rub: 100 }], warehouses: [{ minPrice: 100, priceBreaks: [{ qty: 1, price_rub: 100 }] }] };
  const priced = applyMarkupToPublicProduct(product, 20);
  assert.equal(priced.min_price_rub, 120);
  assert.equal(priced.bestPrice, 108);
  assert.equal(priced.priceBreaks[0].price_rub, 120);
  assert.equal(priced.pricing[0].price_rub, 120);
  assert.equal(priced.warehouses[0].minPrice, 120);
  assert.equal(product.min_price_rub, 100);
});

test('pricing supports safe negative adjustments without zero or negative totals', () => {
  assert.equal(applyMarkupValue(100, 20), 120);
  assert.equal(applyMarkupValue(100, -20), 80);
  assert.equal(applyMarkupValue(100, -99), 1);
  assert.equal(normalizeMarkupPercentage(-100), -99);
  assert.equal(isValidMarkupPercentage(-99), true);
  assert.equal(isValidMarkupPercentage(-100), false);
  assert.equal(isValidMarkupPercentage(Number.NaN), false);
});

test('negative adjustment is applied exactly once to authoritative order snapshots', () => {
  const db = dbFixture({ priceBreaks: [{ qty: 1, price_rub: 100 }] });
  db.prepare = (sql) => ({
    get: () => sql.includes("key = 'markup_percentage'") ? { value: '-20' } : sql.includes("key = 'pricing_policy'") ? undefined : { product: JSON.stringify({ priceBreaks: [{ qty: 1, price_rub: 100 }] }) },
    run: () => ({ changes: 1 })
  });
  assert.deepEqual(resolveAuthoritativeOrderSnapshot(db, 'DISCOUNT-1', 2), {
    available: true,
    supplier_cost_unit_rub: 100,
    markup_percentage: -20,
    quoted_unit_price_rub: 80,
    qty: 2,
    quoted_total_rub: 160
  });
});

test('order snapshot is server-derived and unavailable without a supplier price', () => {
  const db = dbFixture({ priceBreaks: [{ qty: 1, price_rub: 100 }, { qty: 10, price_rub: 80 }] });
  assert.equal(getMarkupPercentage(db), 20);
  assert.deepEqual(resolveAuthoritativeOrderSnapshot(db, 'FIXTURE-1', 12), { available: true, supplier_cost_unit_rub: 80, markup_percentage: 20, quoted_unit_price_rub: 96, qty: 12, quoted_total_rub: 1152 });
  assert.deepEqual(resolveAuthoritativeOrderSnapshot(dbFixture(), 'MISSING', 1), { available: false, reason: 'supplier_price_unavailable' });
});

test('authoritative price lookup accepts only exact and encoded-slash cache keys', () => {
  const calls = [];
  const db = { prepare: () => ({ get: (...params) => { calls.push(params); return { product: JSON.stringify({ priceBreaks: [{ qty: 1, price_rub: 100 }] }) }; } }) };
  const snapshot = resolveAuthoritativeOrderSnapshot(db, 'M83513/19-E01NW', 1);
  assert.equal(snapshot.available, true);
  const priceLookup = calls.find((params) => params.includes('M83513/19-E01NW'));
  assert.ok(priceLookup);
  assert.ok(priceLookup.includes('M83513%2F19-E01NW'));
});

test('manager routes distinguish unauthenticated, moderator, and admin sessions', () => {
  assert.equal(runMiddleware(requireManager, { session: {} }).result.status, 401);
  assert.equal(runMiddleware(requireManager, { session: { adminUser: { id: 'm', role: 'moderator' } } }).next, true);
  assert.equal(runMiddleware(requireAdmin, { session: { adminUser: { id: 'm', role: 'moderator' } } }).result.status, 403);
  assert.equal(runMiddleware(requireAdmin, { session: { adminUser: { id: 'a', role: 'admin' } } }).next, true);
});

test('CMS sanitizer retains semantic HTML and strips executable markup', () => {
  const html = sanitizeCmsHtml('<p onclick="x()">Текст <strong>важный</strong></p><a href="java&#x73;cript:alert(1)">bad</a><img src="JaVa\nScRiPt:alert(1)" onerror="x()"><script>alert(1)</script><svg><script>x()</script></svg><math><mtext>x</mtext></math><a href="https://example.test?a=1>0" target="_blank">ok</a>');
  assert.match(html, /<p>Текст <strong>важный<\/strong><\/p>/);
  assert.match(html, /<a>bad<\/a>/);
  assert.match(html, /href="https:\/\/example.test\?a=1>0"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /script|onclick|onerror|javascript:|svg|math/i);
});

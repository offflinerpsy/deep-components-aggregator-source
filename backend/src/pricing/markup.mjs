// Single pricing policy for all public prices. `markup_percentage` is a signed
// whole percentage (20 means +20%, -20 means -20%), never a fractional multiplier.
import { loadRates } from '../currency/cbr.mjs';

export const DEFAULT_MARKUP_PERCENTAGE = 20;
export const MIN_MARKUP_PERCENTAGE = -99;
export const MAX_MARKUP_PERCENTAGE = 1000;
export const DEFAULT_PRICING_CURRENCY = 'USD';
export const PRICING_CURRENCIES = new Set(['USD', 'EUR']);

function finitePrice(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function normalizeMarkupPercentage(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_MARKUP_PERCENTAGE;
  return Math.max(MIN_MARKUP_PERCENTAGE, Math.min(MAX_MARKUP_PERCENTAGE, Math.round(number * 100) / 100));
}

export function isValidMarkupPercentage(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= MIN_MARKUP_PERCENTAGE && number <= MAX_MARKUP_PERCENTAGE;
}

export function getMarkupPercentage(db) {
  const canonical = db.prepare("SELECT value FROM settings WHERE key = 'markup_percentage'").get();
  if (canonical) return normalizeMarkupPercentage(canonical.value);
  const legacy = db.prepare("SELECT value FROM settings WHERE key = 'pricing_policy'").get();
  if (legacy) {
    try {
      const policy = JSON.parse(legacy.value);
      const oldValue = Number(policy?.markup_percent);
      if (Number.isFinite(oldValue)) return normalizeMarkupPercentage(oldValue <= 1 ? oldValue * 100 : oldValue);
    } catch { /* invalid legacy config falls back safely */ }
  }
  return DEFAULT_MARKUP_PERCENTAGE;
}

export function normalizePricingCurrency(value) {
  const currency = String(value || '').trim().toUpperCase();
  return PRICING_CURRENCIES.has(currency) ? currency : DEFAULT_PRICING_CURRENCY;
}

export function getPricingCurrency(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'pricing_currency'").get();
  return normalizePricingCurrency(row?.value);
}

export function setPricingCurrency(db, currency) {
  const normalized = normalizePricingCurrency(currency);
  if (normalized !== String(currency || '').trim().toUpperCase()) {
    throw new RangeError('pricing_currency must be USD or EUR');
  }
  const now = Date.now();
  const update = db.prepare('UPDATE settings SET value = ?, updated_at = ? WHERE key = ?');
  const insert = db.prepare('INSERT INTO settings (key, value, updated_at, category, type, description, is_public) VALUES (?, ?, ?, ?, ?, ?, 0)');
  const tx = db.transaction(() => {
    if (update.run(normalized, now, 'pricing_currency').changes === 0) {
      insert.run(normalized, now, 'pricing', 'string', 'Базовая валюта формирования публичной цены');
    }
  });
  tx();
  return { pricing_currency: normalized, updated_at: now };
}

export function setMarkupPercentage(db, percentage) {
  if (!isValidMarkupPercentage(percentage)) {
    throw new RangeError(`markup_percentage must be between ${MIN_MARKUP_PERCENTAGE} and ${MAX_MARKUP_PERCENTAGE}`);
  }
  const normalized = normalizeMarkupPercentage(percentage);
  const now = Date.now();
  const update = db.prepare('UPDATE settings SET value = ?, updated_at = ? WHERE key = ?');
  const insert = db.prepare('INSERT INTO settings (key, value, updated_at, category, type, description, is_public) VALUES (?, ?, ?, ?, ?, ?, 0)');
  const tx = db.transaction(() => {
    if (update.run(String(normalized), now, 'markup_percentage').changes === 0) {
      insert.run(String(normalized), now, 'pricing', 'number', 'Единая корректировка публичных цен в процентах');
    }
  });
  tx();
  return { markup_percentage: normalized, updated_at: now };
}

export function applyMarkupValue(value, percentage) {
  const price = finitePrice(value);
  if (price === null) return value;
  return Math.round(price * (1 + normalizeMarkupPercentage(percentage) / 100) * 100) / 100;
}

function markTier(tier, percentage) {
  if (!tier || typeof tier !== 'object') return tier;
  const next = { ...tier };
  // `price` is the supplier's original amount. It must remain raw so each
  // public response can be recalculated using today's CBR rate.
  for (const field of ['price_rub', 'minPrice', 'bestPrice']) {
    if (finitePrice(next[field]) !== null) next[field] = applyMarkupValue(next[field], percentage);
  }
  return next;
}

export function calculateSupplierPriceInRub(amount, supplierCurrency, calculationCurrency = DEFAULT_PRICING_CURRENCY) {
  const normalizedAmount = finitePrice(amount);
  const normalizedSupplierCurrency = String(supplierCurrency || '').trim().toUpperCase();
  const normalizedCalculationCurrency = normalizePricingCurrency(calculationCurrency);
  if (normalizedAmount === null || !normalizedSupplierCurrency) return null;
  const rates = loadRates().rates || {};
  const supplierRate = normalizedSupplierCurrency === 'RUB' ? 1 : Number(rates[normalizedSupplierCurrency]);
  const calculationRate = normalizedCalculationCurrency === 'RUB' ? 1 : Number(rates[normalizedCalculationCurrency]);
  if (!Number.isFinite(supplierRate) || supplierRate <= 0 || !Number.isFinite(calculationRate) || calculationRate <= 0) return null;
  // Keep the intermediate calculation unrounded. Rounding USD→EUR before
  // EUR→RUB would introduce an artificial price difference solely because an
  // administrator selected a different calculation base.
  return Math.round(normalizedAmount * supplierRate / calculationRate * calculationRate * 100) / 100;
}

function calculatedRubPrice(tier, calculationCurrency) {
  const amount = finitePrice(tier?.price);
  const supplierCurrency = String(tier?.currency || '').trim().toUpperCase();
  if (amount === null || !supplierCurrency) return null;
  // Keep the supplier amount truthful. When EUR is selected, the original
  // amount is first converted into EUR and then to RUB using the same official
  // CBR dataset; this is economically equivalent to a direct conversion and
  // never treats a USD supplier amount as if it were an EUR amount.
  return calculateSupplierPriceInRub(amount, supplierCurrency, calculationCurrency);
}

function repriceTier(tier, calculationCurrency) {
  if (!tier || typeof tier !== 'object') return tier;
  const next = { ...tier };
  const priceRub = calculatedRubPrice(next, calculationCurrency);
  if (priceRub !== null) next.price_rub = priceRub;
  return next;
}

function lowestRubPrice(rows) {
  const prices = rows.map((row) => finitePrice(row?.price_rub)).filter((price) => price !== null);
  return prices.length ? Math.min(...prices) : null;
}

function repricePublicProduct(product, calculationCurrency) {
  if (!product || typeof product !== 'object') return product;
  const next = { ...product, calculation_currency: calculationCurrency };
  for (const field of ['pricing', 'price_breaks', 'priceBreaks']) {
    if (Array.isArray(next[field])) next[field] = next[field].map((tier) => repriceTier(tier, calculationCurrency));
  }
  if (Array.isArray(next.warehouses)) {
    next.warehouses = next.warehouses.map((warehouse) => ({
      ...warehouse,
      priceBreaks: Array.isArray(warehouse?.priceBreaks)
        ? warehouse.priceBreaks.map((tier) => repriceTier(tier, calculationCurrency))
        : warehouse?.priceBreaks
    }));
  }

  const tiers = [
    ...(next.pricing || []),
    ...(next.price_breaks || []),
    ...(next.priceBreaks || []),
    ...(next.warehouses || []).flatMap((warehouse) => warehouse?.priceBreaks || [])
  ];
  // Only raw supplier tiers may replace aggregate prices. A legacy/manual
  // record can legitimately contain a separately calculated `bestPrice` and
  // only `price_rub`; preserve that value instead of replacing it with a
  // higher static tier.
  const dynamicallyPricedTiers = tiers.filter((tier) => calculatedRubPrice(tier, calculationCurrency) !== null);
  const lowest = lowestRubPrice(dynamicallyPricedTiers);
  if (lowest !== null) {
    next.min_price_rub = lowest;
    next.price_rub = lowest;
    next.bestPrice = lowest;
    if (Array.isArray(next.warehouses)) {
      next.warehouses = next.warehouses.map((warehouse) => ({
        ...warehouse,
        minPrice: lowestRubPrice(warehouse?.priceBreaks || []) ?? warehouse?.minPrice
      }));
    }
  }
  return next;
}

// Returns a copy so supplier-normalized values and cached product records stay raw.
export function applyMarkupToPublicProduct(product, percentage, calculationCurrency = DEFAULT_PRICING_CURRENCY) {
  if (!product || typeof product !== 'object') return product;
  const next = repricePublicProduct(product, normalizePricingCurrency(calculationCurrency));
  for (const field of ['min_price_rub', 'price_rub', 'bestPrice']) {
    if (finitePrice(next[field]) !== null) next[field] = applyMarkupValue(next[field], percentage);
  }
  for (const field of ['pricing', 'price_breaks', 'priceBreaks']) {
    if (Array.isArray(next[field])) next[field] = next[field].map((tier) => markTier(tier, percentage));
  }
  if (Array.isArray(next.warehouses)) {
    next.warehouses = next.warehouses.map((warehouse) => ({
      ...warehouse,
      minPrice: finitePrice(warehouse?.minPrice) === null ? warehouse?.minPrice : applyMarkupValue(warehouse.minPrice, percentage),
      priceBreaks: Array.isArray(warehouse?.priceBreaks) ? warehouse.priceBreaks.map((tier) => markTier(tier, percentage)) : warehouse?.priceBreaks
    }));
  }
  return next;
}

export function applyMarkupToPublicProducts(products, percentage, calculationCurrency = DEFAULT_PRICING_CURRENCY) {
  return Array.isArray(products) ? products.map((product) => applyMarkupToPublicProduct(product, percentage, calculationCurrency)) : products;
}

function priceFromTiers(tiers, qty, calculationCurrency) {
  const valid = (tiers || []).map((tier) => ({
    qty: Number(tier?.qty) || 1,
    price: calculatedRubPrice(tier, calculationCurrency) ?? finitePrice(tier?.price_rub ?? tier?.minPrice)
  })).filter((tier) => tier.price !== null);
  if (valid.length === 0) return null;
  const applicable = valid.filter((tier) => tier.qty <= qty);
  const pool = applicable.length > 0 ? applicable : valid;
  const bestQty = Math.max(...pool.map((tier) => tier.qty));
  return Math.min(...pool.filter((tier) => tier.qty === bestQty).map((tier) => tier.price));
}

// The product cache is server-side only. This function never trusts browser input.
export function resolveAuthoritativeOrderSnapshot(db, mpn, qty) {
  // Cache ids may contain encoded slashes. Prefer the exact key requested by
  // the order flow, then accept only its URI-encoded/decoded equivalent.
  const exact = String(mpn || '').trim();
  const encoded = encodeURIComponent(exact);
  let decoded = exact;
  try { decoded = decodeURIComponent(exact); } catch { /* malformed percent stays exact */ }
  const candidates = [...new Set([exact, encoded, decoded])];
  const row = db.prepare(`SELECT product FROM product_cache WHERE id IN (${candidates.map(() => '?').join(', ')})
    ORDER BY CASE id WHEN ? THEN 0 ELSE 1 END, ts DESC LIMIT 1`).get(...candidates, exact);
  if (!row) return { available: false, reason: 'supplier_price_unavailable' };
  let product;
  try { product = JSON.parse(row.product); } catch { return { available: false, reason: 'supplier_price_unavailable' }; }
  const warehouseTiers = Array.isArray(product?.warehouses) ? product.warehouses.flatMap((warehouse) => warehouse?.priceBreaks || []) : [];
  const pricing_currency = getPricingCurrency(db);
  const rawPrice = priceFromTiers([...(product?.priceBreaks || []), ...(product?.pricing || []), ...warehouseTiers], qty, pricing_currency)
    ?? finitePrice(product?.bestPrice) ?? finitePrice(product?.price_rub) ?? finitePrice(product?.min_price_rub);
  if (rawPrice === null) return { available: false, reason: 'supplier_price_unavailable' };
  const markup_percentage = getMarkupPercentage(db);
  const quoted_unit_price_rub = applyMarkupValue(rawPrice, markup_percentage);
  return { available: true, supplier_cost_unit_rub: rawPrice, markup_percentage, quoted_unit_price_rub, qty, quoted_total_rub: Math.round(quoted_unit_price_rub * qty * 100) / 100 };
}

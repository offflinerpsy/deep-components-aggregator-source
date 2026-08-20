import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';

import { isLegacyDigiKeyProductCache, refreshLegacyDigiKeyProductCache } from '../src/catalog/legacy-product-cache.mjs';
import { normDigiKey, toDigiKeyPublicProduct } from '../src/integrations/digikey/normalize.mjs';
import { ensureTranslationSchema } from '../src/db/translation-schema.mjs';
import { enqueueDigiKeyProductTranslations, pendingTranslationQueue } from '../src/catalog/translation-store.mjs';

function legacyCachedProduct() {
  return {
    source: 'digikey',
    mpn: 'MP23DB02MMTR',
    technical_specs: { 'Mounting Type': 'Surface Mount' },
    catalog_details_v2: true,
    stockSource: 'digikey',
    digikeyStock: 0
  };
}

function freshDigiKeyDetail() {
  return {
    Product: {
      ManufacturerProductNumber: 'MP23DB02MMTR',
      DigiKeyProductNumber: '497-MP23DB02MMTRCT-ND',
      Manufacturer: { Name: 'STMicroelectronics' },
      Description: { ProductDescription: 'Buck Regulator', DetailedDescription: 'Synchronous buck regulator' },
      Category: { CategoryId: 32, Name: 'Power Management' },
      Parameters: [{ ParameterId: 1989, ParameterText: 'Mounting Type', ParameterType: 'String', ValueId: 13, ValueText: 'Surface Mount' }],
      ProductVariations: [{ DigiKeyProductNumber: '497-MP23DB02MMTRCT-ND', StandardPricing: [] }]
    }
  };
}

test('a nonempty DigiKey technical specs cache without metadata is stale', () => {
  assert.equal(isLegacyDigiKeyProductCache(legacyCachedProduct()), true);
  assert.equal(isLegacyDigiKeyProductCache({ ...legacyCachedProduct(), technical_specs_meta: [] }), true);
  assert.equal(isLegacyDigiKeyProductCache({ ...legacyCachedProduct(), technical_specs_meta: [{ parameter_id: '1989' }] }), false);
  assert.equal(isLegacyDigiKeyProductCache({ ...legacyCachedProduct(), source: 'manual' }), false);
  assert.equal(isLegacyDigiKeyProductCache({ ...legacyCachedProduct(), technical_specs: {} }), false);
  assert.equal(isLegacyDigiKeyProductCache({ ...legacyCachedProduct(), technical_specs_metadata_checked_at: 1 }), false);
});

test('legacy cache refresh performs one detail lookup, overwrites cache, and enqueues specification identities', async () => {
  const db = new Database(':memory:');
  ensureTranslationSchema(db);
  let detailCalls = 0;
  let cached;

  const refreshed = await refreshLegacyDigiKeyProductCache({
    mpn: 'MP23DB02MMTR',
    fetchDigiKeyProduct: async (mpn) => {
      detailCalls += 1;
      assert.equal(mpn, 'MP23DB02MMTR');
      return { data: freshDigiKeyDetail() };
    },
    normalizeProduct: normDigiKey,
    toPublicProduct: toDigiKeyPublicProduct,
    writeCache: (product) => { cached = product; },
    enqueueTranslations: (product) => enqueueDigiKeyProductTranslations(db, product)
  });

  assert.equal(detailCalls, 1);
  assert.equal(cached, refreshed);
  assert.deepEqual(refreshed.technical_specs_meta[0], {
    name: 'Mounting Type', value: 'Surface Mount', parameter_id: '1989', parameter_type: 'String', value_id: '13', value_type: null,
    unit: null, unit_id: null, category_id: null, category_name: null
  });
  const queued = pendingTranslationQueue(db, { limit: 30 });
  assert.ok(queued.some((row) => row.stable_key === 'parameter:1989'));
  assert.ok(queued.some((row) => row.stable_key === 'parameter:1989:value:13'));
  db.close();
});

test('legacy cache refresh refuses a detail result without parameter metadata', async () => {
  let writes = 0;
  await assert.rejects(() => refreshLegacyDigiKeyProductCache({
    mpn: 'MP23DB02MMTR',
    fetchDigiKeyProduct: async () => ({ data: { Product: { ...freshDigiKeyDetail().Product, Parameters: [] } } }),
    normalizeProduct: normDigiKey,
    toPublicProduct: toDigiKeyPublicProduct,
    writeCache: () => { writes += 1; },
    enqueueTranslations: () => {}
  }), /no parameter metadata/);
  assert.equal(writes, 0);
});

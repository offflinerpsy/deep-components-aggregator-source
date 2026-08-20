import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';

import { ensureTranslationSchema } from '../src/db/translation-schema.mjs';
import { enqueueDigiKeyProductTranslations, enqueueDigiKeySearchTranslationTerms, pendingTranslationQueue, resolveQueueFromCache, saveAzureTranslation } from '../src/catalog/translation-store.mjs';
import { projectDigiKeyRussian, projectDigiKeySearchRussian } from '../src/catalog/ru-overlay.mjs';
import { projectRussianCatalogSearchResult } from '../api/catalog-search.mjs';

function product() {
  return {
    source: 'digikey', raw_id: 'ATS-NVP-3739-C1-R0-ND', mpn: 'ATS-NVP-3739-C1-R0', manufacturer: 'Advanced Thermal Solutions Inc.',
    title: 'NVIDIA Jetson Thor™ Heat Sink', description_short: 'Heat sink for NVIDIA Jetson Thor™', description: 'Aluminum heat sink for NVIDIA Jetson Thor™.',
    product_url: 'https://www.digikey.com/en/products/detail/x/ATS-NVP-3739-C1-R0-ND', category: { id: '999', name: 'Thermal Management' },
    technical_specs: { 'Product Status': 'Active', Material: 'Aluminum', 'Export Control Class Number': 'EAR99', 'HTSUS Code': '8473.30.5100' },
    technical_specs_meta: [
      { name: 'Material', value: 'Aluminum', parameter_id: '1', value_id: '2' },
      { name: 'Features', value: 'NVIDIA Jetson Thor™ compatible', parameter_id: '3', value_id: null }
    ]
  };
}

test('translation queue uses stable DigiKey keys and does not enqueue cache hits', () => {
  const db = new Database(':memory:'); ensureTranslationSchema(db);
  const source = product();
  assert.ok(enqueueDigiKeyProductTranslations(db, source).queued > 0);
  const rows = pendingTranslationQueue(db, { limit: 30 });
  assert.ok(rows.some((row) => row.stable_key === 'category:999'));
  assert.ok(rows.some((row) => row.stable_key === 'parameter:1'));
  assert.ok(rows.some((row) => row.stable_key === 'parameter:1:value:2'));
  const material = rows.find((row) => row.stable_key === 'parameter:1:value:2');
  saveAzureTranslation(db, material, 'Алюминий');
  assert.equal(resolveQueueFromCache(db, material), true);
  assert.equal(enqueueDigiKeyProductTranslations(db, source).queued < rows.length, true);
  db.close();
});

test('Russian overlay preserves identifiers and only replaces approved text', () => {
  const db = new Database(':memory:'); ensureTranslationSchema(db);
  const source = product();
  enqueueDigiKeyProductTranslations(db, source);
  for (const row of pendingTranslationQueue(db, { limit: 30 })) {
    if (row.stable_key === 'category:999') saveAzureTranslation(db, row, 'Тепловые решения');
    if (row.stable_key === 'parameter:1') saveAzureTranslation(db, row, 'Материал');
    if (row.stable_key === 'parameter:1:value:2') saveAzureTranslation(db, row, 'Алюминий');
    if (row.field_path === 'title') saveAzureTranslation(db, row, 'Радиатор NVIDIA Jetson Thor™');
  }
  const ru = projectDigiKeyRussian(db, source);
  assert.equal(ru.title, 'Радиатор NVIDIA Jetson Thor™');
  assert.equal(ru.category.name, 'Тепловые решения');
  assert.equal(ru.technical_specs_meta[0].name, 'Материал');
  assert.equal(ru.technical_specs_meta[0].value, 'Алюминий');
  assert.equal(ru.mpn, source.mpn);
  assert.equal(ru.manufacturer, source.manufacturer);
  assert.equal(ru.technical_specs['HTSUS Code'], '8473.30.5100');
  db.close();
});

test('legacy specs without DigiKey parameter IDs use exact product overlays', () => {
  const db = new Database(':memory:'); ensureTranslationSchema(db);
  const source = {
    source: 'digikey', raw_id: '497-MP23DB02MMTR-ND', mpn: 'MP23DB02MMTR', manufacturer: 'STMicroelectronics',
    title: 'MICROPHONE', technical_specs: { 'Mounting Type': 'Surface Mount', Manufacturer: 'STMicroelectronics' }, technical_specs_meta: []
  };
  enqueueDigiKeyProductTranslations(db, source);
  const rows = pendingTranslationQueue(db, { limit: 30 });
  const label = rows.find((row) => row.field_path.endsWith('.label'));
  const value = rows.find((row) => row.field_path.endsWith('.value'));
  assert.equal(label.source_text, 'Mounting Type');
  assert.equal(value.source_text, 'Surface Mount');
  assert.equal(rows.some((row) => row.source_text === 'STMicroelectronics'), false);
  saveAzureTranslation(db, label, 'Тип монтажа');
  saveAzureTranslation(db, value, 'Поверхностный монтаж');
  const ru = projectDigiKeyRussian(db, source);
  assert.equal(ru.technical_specs['Тип монтажа'], 'Поверхностный монтаж');
  assert.equal(ru.technical_specs.Производитель, 'STMicroelectronics');
  db.close();
});

test('Russian search projection uses parameter and value IDs for reusable facets', () => {
  const db = new Database(':memory:'); ensureTranslationSchema(db);
  const search = { categories: [{ root: { id: '5', name: 'Semiconductors' }, category: { id: '6', name: 'Power Management' } }], facets: {
    parameters: [{ parameterId: '9', name: 'Mounting Type', type: 'String', category: { id: '6', name: 'Power Management' }, values: [{ id: '10', label: 'Through Hole', count: 3 }] }]
  } };
  enqueueDigiKeySearchTranslationTerms(db, search);
  for (const row of pendingTranslationQueue(db, { limit: 30 })) {
    if (row.stable_key === 'category:5') saveAzureTranslation(db, row, 'Полупроводники');
    if (row.stable_key === 'parameter:9') saveAzureTranslation(db, row, 'Тип монтажа');
    if (row.stable_key === 'parameter:9:value:10') saveAzureTranslation(db, row, 'Сквозной монтаж');
  }
  const ru = projectDigiKeySearchRussian(db, search);
  assert.equal(ru.categories[0].root.name, 'Полупроводники');
  assert.equal(ru.facets.parameters[0].name, 'Тип монтажа');
  assert.equal(ru.facets.parameters[0].values[0].label, 'Сквозной монтаж');
  db.close();
});

test('Russian search lookup uses original English identities before curated fallback', () => {
  const db = new Database(':memory:'); ensureTranslationSchema(db);
  const original = { categories: [], facets: {
    parameters: [{ parameterId: '9', name: 'Mounting Type', type: 'String', category: null, values: [{ id: '10', label: 'Through Hole', count: 3 }] }]
  } };

  enqueueDigiKeySearchTranslationTerms(db, original);
  const label = pendingTranslationQueue(db, { limit: 10 }).find((row) => row.stable_key === 'parameter:9');
  const value = pendingTranslationQueue(db, { limit: 10 }).find((row) => row.stable_key === 'parameter:9:value:10');
  assert.equal(label.source_text, 'Mounting Type');
  assert.equal(value.source_text, 'Through Hole');
  saveAzureTranslation(db, label, 'Способ монтажа');
  saveAzureTranslation(db, value, 'Монтаж в отверстия');

  const ru = projectRussianCatalogSearchResult(db, original);
  assert.equal(ru.facets.parameters[0].name, 'Способ монтажа');
  assert.equal(ru.facets.parameters[0].values[0].label, 'Монтаж в отверстия');
  assert.equal(original.facets.parameters[0].name, 'Mounting Type');
  assert.equal(original.facets.parameters[0].values[0].label, 'Through Hole');
  db.close();
});

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildDigiKeyKeywordRequest,
  createCatalogSearch,
  normalizeCatalogSearchInput
} from '../src/catalog/search.mjs';
import { pickExactDigiKeyCandidate, primaryDigiKeyProductNumber } from '../src/catalog/product-details.mjs';
import { normDigiKey, toDigiKeyPublicProduct } from '../src/integrations/digikey/normalize.mjs';
import { digiKeyParameterIdentity, digiKeyParameterValueIdentity, digiKeyProductOverlayIdentity } from '../src/catalog/translation-identity.mjs';
import Database from 'better-sqlite3';
import { createSearchCategoryCache } from '../src/catalog/search-category-cache.mjs';
import { resolveCategoryBrowseKeyword } from '../api/catalog-search.mjs';

test('DigiKey v4 request uses Limit/Offset and nests supported filters', () => {
  const input = normalizeCatalogSearchInput({
    query: 'Nvidia', page: 2, pageSize: 24, categoryId: '32',
    manufacturerIds: ['144'], packagingIds: ['1'], statusIds: ['0'], seriesIds: ['55'],
    searchOptions: ['InStock', 'HasDatasheet'], parameterCategoryId: '32',
    parameters: [{ parameterId: 1989, valueIds: ['123', '456'] }],
    sortField: 'Manufacturer', sortOrder: 'Ascending'
  });
  const body = buildDigiKeyKeywordRequest(input);

  assert.equal(body.Limit, 24);
  assert.equal(body.Offset, 24);
  assert.equal('RecordCount' in body, false);
  assert.equal('RecordStartPosition' in body, false);
  assert.deepEqual(body.FilterOptionsRequest.CategoryFilter, [{ Id: '32' }]);
  assert.deepEqual(body.FilterOptionsRequest.ManufacturerFilter, [{ Id: '144' }]);
  assert.equal(body.FilterOptionsRequest.MarketPlaceFilter, 'ExcludeMarketPlace');
  assert.deepEqual(body.FilterOptionsRequest.ParameterFilterRequest, {
    CategoryFilter: { Id: '32' },
    ParameterFilters: [{ ParameterId: 1989, FilterValues: [{ Id: '123' }, { Id: '456' }] }]
  });
});

test('category-only browse preserves the established wildcard request', () => {
  const body = buildDigiKeyKeywordRequest(normalizeCatalogSearchInput({ categoryId: '2041', pageSize: 24 }));
  assert.equal(body.Keywords, '*');
  assert.equal(body.FilterOptionsRequest.MarketPlaceFilter, 'ExcludeMarketPlace');
  assert.deepEqual(body.FilterOptionsRequest.CategoryFilter, [{ Id: '2041' }]);
});

test('category browse keyword resolves from the authoritative English catalog row', () => {
  const db = new Database(':memory:');
  db.exec('CREATE TABLE catalog_categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
  db.prepare('INSERT INTO catalog_categories (id, name) VALUES (?, ?)')
    .run(1016, 'Modular ESD Desks, Workstations');
  assert.equal(resolveCategoryBrowseKeyword(db, '1016'), 'Modular ESD Desks, Workstations');
  assert.equal(resolveCategoryBrowseKeyword(db, '9999'), '');
  db.close();
});

test('a zero-result category retries once with its source name and marketplace inventory', async () => {
  const calls = [];
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls.push(structuredClone(request));
      if (calls.length === 1) return { ProductsCount: 0, Products: [], FilterOptions: null };
      return {
        ProductsCount: 305,
        Products: [{ ManufacturerProductNumber: '5200-3-500-72' }],
        FilterOptions: null
      };
    },
    normalizeProduct: (product) => ({ mpn: product.ManufacturerProductNumber })
  });

  const result = await searchCatalog({
    categoryId: '1016',
    categoryKeyword: 'Modular ESD Desks, Workstations',
    pageSize: 24
  });

  assert.equal(result.query, '');
  assert.equal(result.total, 305);
  assert.equal(result.rows[0].mpn, '5200-3-500-72');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].Keywords, '*');
  assert.equal(calls[0].FilterOptionsRequest.MarketPlaceFilter, 'ExcludeMarketPlace');
  assert.equal(calls[1].Keywords, 'Modular ESD Desks, Workstations');
  assert.equal('MarketPlaceFilter' in calls[1].FilterOptionsRequest, false);
  assert.deepEqual(calls[1].FilterOptionsRequest.CategoryFilter, [{ Id: '1016' }]);
});

test('a populated category never invokes the marketplace fallback', async () => {
  const calls = [];
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls.push(structuredClone(request));
      return {
        ProductsCount: 14,
        Products: [{ ManufacturerProductNumber: 'MIC-1' }],
        FilterOptions: null
      };
    },
    normalizeProduct: (product) => ({ mpn: product.ManufacturerProductNumber })
  });

  const result = await searchCatalog({
    categoryId: '158', categoryKeyword: 'Microphones', pageSize: 24
  });

  assert.equal(result.total, 14);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].Keywords, '*');
  assert.equal(calls[0].FilterOptionsRequest.MarketPlaceFilter, 'ExcludeMarketPlace');
});

test('catalog input clamps unsafe pagination and rejects unsupported options', () => {
  const input = normalizeCatalogSearchInput({
    query: 'x'.repeat(400), page: -5, pageSize: 500,
    searchOptions: ['InStock', 'NotReal'], sortField: 'Nope', sortOrder: 'Sideways'
  });
  assert.equal(input.query.length, 250);
  assert.equal(input.page, 1);
  assert.equal(input.pageSize, 50);
  assert.deepEqual(input.searchOptions, ['InStock']);
  assert.equal(input.sortField, 'None');
  assert.equal(input.sortOrder, 'Ascending');
});

test('deep catalog module returns truthful total, categories, facets and normalized rows', async () => {
  let captured;
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      captured = request;
      return {
        ProductsCount: 1148,
        Products: [{ ManufacturerProductNumber: 'GPU-1', Manufacturer: { Name: 'NVIDIA' } }],
        FilterOptions: {
          TopCategories: [{ RootCategory: { Id: 10, Name: 'Semiconductors', ProductCount: 1148 }, Category: { Id: 32, Name: 'Embedded', ProductCount: 412 }, Score: 0.9 }],
          Manufacturers: [{ Id: 144, Value: 'NVIDIA', ProductCount: 1110 }],
          Packaging: [{ Id: 1, Value: 'Tray', ProductCount: 30 }], Status: [], Series: [],
          ParametricFilters: [{ Category: { Id: 32, Value: 'Embedded' }, ParameterId: 1989, ParameterName: 'Memory Size', ParameterType: 'String', FilterValues: [{ ValueId: '123', ValueName: '8 GB', ProductCount: 4 }] }]
        }
      };
    },
    normalizeProduct: (product) => ({ source: 'digikey', mpn: product.ManufacturerProductNumber, manufacturer: product.Manufacturer.Name }),
    priceProducts: (rows) => rows
  });

  const result = await searchCatalog({ query: 'Nvidia', page: 2, pageSize: 24, categoryId: '32' });
  assert.equal(captured.Limit, 24);
  assert.equal(captured.Offset, 24);
  assert.equal(result.total, 1148);
  assert.equal(result.pageCount, 48);
  assert.equal(result.rows[0].mpn, 'GPU-1');
  assert.deepEqual(result.categories[0], { root: { id: '10', name: 'Semiconductors', count: 1148 }, category: { id: '32', name: 'Embedded', count: 412 }, score: 0.9, imageUrl: null });
  assert.equal(result.facets.manufacturers[0].count, 1110);
  assert.equal(result.facets.parameters[0].values[0].label, '8 GB');
});

test('catalog search tolerates null DigiKey filter options', async () => {
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async () => ({
      ProductsCount: 1,
      Products: [{ ManufacturerProductNumber: 'SWAB-1' }],
      FilterOptions: null
    }),
    normalizeProduct: (product) => ({ source: 'digikey', mpn: product.ManufacturerProductNumber })
  });

  const result = await searchCatalog({ categoryId: '611', pageSize: 24 });
  assert.equal(result.rows[0].mpn, 'SWAB-1');
  assert.deepEqual(result.facets, {
    manufacturers: [], packaging: [], status: [], series: [], parameters: []
  });
});

test('broad search falls back to official product category chains without invented counts', async () => {
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async () => ({
      ProductsCount: 1148,
      Products: [{
        ManufacturerProductNumber: 'GPU-1',
        Category: {
          CategoryId: 33, Name: 'Development Boards',
          ChildCategories: [{ CategoryId: 2041, Name: 'Evaluation Boards', ChildCategories: [{ CategoryId: 2042, Name: 'Embedded GPU Kits' }] }]
        }
      }],
      FilterOptions: { TopCategories: null }
    }),
    normalizeProduct: (product) => ({ mpn: product.ManufacturerProductNumber })
  });
  const result = await searchCatalog({ query: 'Nvidia', pageSize: 8 });
  assert.deepEqual(result.categories[0], {
    root: { id: '33', name: 'Development Boards', count: null },
    category: { id: '2042', name: 'Embedded GPU Kits', count: null },
    score: null,
    imageUrl: null
  });
});

test('broad search exhaustively discovers stable query categories and reuses the cache', async () => {
  const calls = [];
  const category = (id, name) => ({ CategoryId: id, Name: name });
  const product = (mpn, leaf, root = category(10, 'Root')) => ({
    ManufacturerProductNumber: mpn,
    Category: { ...root, ChildCategories: [leaf] }
  });
  const page = (offset, length) => Array.from({ length }, (_, index) => {
    const position = offset + index;
    if (position < 38) return product(`A-${position}`, category(101, 'Alpha'));
    if (position < 74) return product(`B-${position}`, category(102, 'Beta'));
    return product(`C-${position}`, category(103, 'Gamma'));
  });
  const responsesByOffset = new Map([[24, page(24, 50)], [74, page(74, 27)]]);
  const cache = new Map();
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls.push(structuredClone(request));
      return {
        ProductsCount: 101,
        Products: request.Limit === 24 ? page(request.Offset, Math.min(24, 101 - request.Offset)) : (responsesByOffset.get(request.Offset) || []),
        FilterOptions: { TopCategories: null }
      };
    },
    normalizeProduct: (row) => ({ mpn: row.ManufacturerProductNumber }),
    categoryDiscovery: { maxPages: 10, ttlMs: 60_000 },
    readCategoryCache: (key) => cache.get(key) || null,
    writeCategoryCache: (key, value) => cache.set(key, value)
  });

  const first = await searchCatalog({ query: 'platform', page: 1, pageSize: 24 });
  assert.deepEqual(first.categories.map((entry) => [entry.category.id, entry.category.count]), [
    ['101', 38], ['102', 36], ['103', 27]
  ]);
  assert.equal(first.categoryDiscovery.source, 'exhaustive_product_scan');
  assert.equal(first.categoryDiscovery.complete, true);
  assert.equal(first.categoryDiscovery.scannedProducts, 101);
  assert.equal(calls.length, 3, 'one primary + two exhaustive continuation pages');
  assert.deepEqual(calls.slice(1).map(({ Limit, Offset }) => ({ Limit, Offset })), [
    { Limit: 50, Offset: 24 }, { Limit: 50, Offset: 74 }
  ]);

  const beforeCacheHit = calls.length;
  const second = await searchCatalog({ query: 'platform', page: 1, pageSize: 50 });
  assert.deepEqual(second.categories, first.categories);
  assert.equal(second.categoryDiscovery.cacheHit, true);
  assert.equal(calls.length, beforeCacheHit + 1, 'cached category aggregation only performs the primary product request');
});

test('large discovery returns partial immediately while filtered or autocomplete searches do not fan out', async () => {
  const calls = [];
  const memory = new Map();
  const readCategoryCache = Object.assign((key) => memory.get(key) || null, {
    claim: () => true,
    reserve: () => false,
    saveJob: () => {},
    release: () => {}
  });
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls.push(structuredClone(request));
      return {
        ProductsCount: 280,
        Products: [{
          ManufacturerProductNumber: `P-${request.Offset}`,
          Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: 100 + request.Offset, Name: `Leaf ${request.Offset}` }] }
        }],
        FilterOptions: { TopCategories: null }
      };
    },
    normalizeProduct: (row) => ({ mpn: row.ManufacturerProductNumber }),
    categoryDiscovery: { maxSyncPages: 2, maxBackgroundPages: 1, backgroundDelayMs: 0, ttlMs: 60_000 },
    readCategoryCache,
    writeCategoryCache: (key, value) => memory.set(key, structuredClone(value))
  });

  const broad = await searchCatalog({ query: 'broad', pageSize: 24 });
  assert.equal(broad.categories.length, 1);
  assert.ok(broad.categories.every((entry) => entry.category.count === null));
  assert.equal(broad.categoryDiscovery.complete, false);
  assert.equal(broad.categoryDiscovery.reason, 'background_pending');
  assert.equal(calls.length, 1, 'the interactive response does not synchronously scan a broad result');

  calls.length = 0;
  await searchCatalog({ query: 'broad', categoryId: '2041', pageSize: 24 });
  assert.equal(calls.length, 1, 'a filtered/category browse never fans out category discovery calls');

  calls.length = 0;
  await searchCatalog({ query: 'broad', pageSize: 8 });
  assert.equal(calls.length, 1, 'autocomplete-sized requests never fan out category discovery calls');
});

test('large searches return quickly, persist progress, and complete in a bounded background scan', async () => {
  const cache = new Map();
  const calls = [];
  const makeProduct = (position) => ({
    ManufacturerProductNumber: `P-${position}`,
    Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: position < 70 ? 101 : 102, Name: position < 70 ? 'Alpha' : 'Beta' }] }
  });
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls.push(structuredClone(request));
      const length = Math.max(0, Math.min(request.Limit, 100 - request.Offset));
      return { ProductsCount: 100, Products: Array.from({ length }, (_, index) => makeProduct(request.Offset + index)), FilterOptions: { TopCategories: null } };
    },
    normalizeProduct: (row) => row,
    categoryDiscovery: { maxSyncPages: 1, maxBackgroundPages: 5, backgroundDelayMs: 0, ttlMs: 60_000 },
    readCategoryCache: (key) => cache.get(key) || null,
    writeCategoryCache: (key, value) => cache.set(key, structuredClone(value))
  });

  const initial = await searchCatalog({ query: 'large', pageSize: 24 });
  assert.equal(initial.categoryDiscovery.complete, false);
  assert.equal(initial.categoryDiscovery.pending, true);
  assert.ok(initial.categories.every((entry) => entry.category.count === null));
  await searchCatalog.waitForCategoryDiscovery();
  const complete = await searchCatalog({ query: 'large', pageSize: 24 });
  assert.equal(complete.categoryDiscovery.complete, true);
  assert.equal(complete.categoryDiscovery.cacheHit, true);
  assert.deepEqual(complete.categories.map((entry) => [entry.category.id, entry.category.count]), [['101', 70], ['102', 30]]);
  assert.ok(calls.length <= 5, 'primary calls plus bounded sequential background pages');
});

test('background category discovery clips the final DigiKey request to its 300-result window', async () => {
  const cache = new Map();
  const requests = [];
  const total = 275;
  const productAt = (index) => ({
    ManufacturerProductNumber: `NVIDIA-${index}`,
    Category: {
      CategoryId: 10,
      Name: 'Root',
      ChildCategories: [{ CategoryId: 100 + Math.floor(index / 14), Name: `Leaf ${Math.floor(index / 14)}` }]
    }
  });
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      requests.push(structuredClone(request));
      assert.ok(request.Offset + request.Limit <= 300, 'DigiKey rejects a request beyond its 300-result window');
      const end = Math.min(total, request.Offset + request.Limit);
      return {
        ProductsCount: total,
        Products: Array.from({ length: Math.max(0, end - request.Offset) }, (_, index) => productAt(request.Offset + index)),
        FilterOptions: { TopCategories: null }
      };
    },
    normalizeProduct: (product) => product,
    categoryDiscovery: { maxSyncPages: 1, maxBackgroundPages: 400, backgroundDelayMs: 0, ttlMs: 60_000 },
    readCategoryCache: (key) => cache.get(key) || null,
    writeCategoryCache: (key, value) => cache.set(key, structuredClone(value))
  });

  const initial = await searchCatalog({ query: 'Nvidia', pageSize: 24 });
  assert.equal(initial.categoryDiscovery.pending, true);
  await searchCatalog.waitForCategoryDiscovery();
  const complete = await searchCatalog({ query: 'Nvidia', pageSize: 24 });

  assert.equal(complete.categoryDiscovery.complete, true);
  assert.equal(complete.categories.length, 20);
  assert.ok(requests.every((request) => request.Offset + request.Limit <= 300));
});

test('background discovery resets an error checkpoint that disagrees with its cached seed', async () => {
  const cache = new Map();
  const requests = [];
  const staleJob = {
    state: 'error', nextOffset: 90, scannedProducts: 90, totalProducts: 100,
    seen: Array.from({ length: 90 }, (_, index) => `stale-${index}`), retryAt: 0, lastError: 'old_window_error'
  };
  const readCategoryCache = Object.assign((key) => cache.get(key) || null, {
    claim: () => 'lease',
    getJob: () => staleJob,
    saveJob: (_key, value) => Object.assign(staleJob, value),
    renew: () => {},
    release: () => {},
    reserve: () => true
  });
  const productAt = (index) => ({
    ManufacturerProductNumber: `NVIDIA-${index}`,
    Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: 200 + Math.floor(index / 20), Name: `Leaf ${Math.floor(index / 20)}` }] }
  });
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      requests.push(structuredClone(request));
      const end = Math.min(100, request.Offset + request.Limit);
      return {
        ProductsCount: 100,
        Products: Array.from({ length: end - request.Offset }, (_, index) => productAt(request.Offset + index)),
        FilterOptions: { TopCategories: null }
      };
    },
    normalizeProduct: (product) => product,
    categoryDiscovery: { maxSyncPages: 1, maxBackgroundPages: 10, backgroundDelayMs: 0, ttlMs: 60_000 },
    readCategoryCache,
    writeCategoryCache: (key, value) => cache.set(key, structuredClone(value))
  });

  await searchCatalog({ query: 'Nvidia', pageSize: 24 });
  await searchCatalog.waitForCategoryDiscovery();

  assert.equal(requests[1]?.Offset, 24);
  assert.equal(staleJob.state, 'complete');
});

test('queries beyond the DigiKey 300-result window stay explicitly incomplete without background errors', async () => {
  const calls = [];
  let savedJob;
  const staleCache = {
    categories: [{ category: { id: 'old', name: 'Old category', count: 123 } }],
    meta: { source: 'background_product_scan', complete: false, pending: true, totalProducts: 6398 },
    expiresAt: Date.now() + 60_000
  };
  const readCategoryCache = Object.assign(() => staleCache, {
    getJob: () => ({ state: 'pending', totalProducts: 6398 }),
    saveJob: (_key, value) => { savedJob = value; }
  });
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls.push(structuredClone(request));
      return {
        ProductsCount: 6398,
        Products: Array.from({ length: request.Limit }, (_, index) => ({
          DigiKeyProductNumber: `STM-${request.Offset + index}`,
          Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: 685, Name: 'Microcontrollers' }] }
        })),
        FilterOptions: { TopCategories: null }
      };
    },
    normalizeProduct: (product) => product,
    readCategoryCache
  });
  const result = await searchCatalog({ query: 'STM32', pageSize: 24 });
  assert.equal(calls.length, 1);
  assert.equal(result.categoryDiscovery.complete, false);
  assert.equal(result.categoryDiscovery.pending, false);
  assert.equal(result.categoryDiscovery.reason, 'digikey_result_window_limit');
  assert.ok(result.categories.every((entry) => entry.category.count === null));
  assert.notEqual(result.categories[0]?.category.id, 'old');
  assert.equal(savedJob.state, 'window_limited');

  savedJob = null;
  searchCatalog.resumeCategoryDiscoveries([{ cacheKey: JSON.stringify({ query: 'STM32' }), totalProducts: 6398 }]);
  assert.equal(savedJob.state, 'window_limited');
});

test('duplicate product rows never inflate exact category counts', async () => {
  const row = (id) => ({
    DigiKeyProductNumber: id,
    ManufacturerProductNumber: id,
    Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: 101, Name: 'Alpha' }] }
  });
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => ({
      ProductsCount: 4,
      Products: request.Offset === 0
        ? Array.from({ length: Math.min(request.Limit, 24) }, (_, index) => row(index === 23 ? 'DUP-ND' : `A-${index}-ND`))
        : [row('DUP-ND'), row('C-ND')],
      FilterOptions: { TopCategories: null }
    }),
    normalizeProduct: (product) => product,
    categoryDiscovery: { maxSyncPages: 2, ttlMs: 60_000 }
  });
  const exhaustive = await searchCatalog({ query: 'duplicate', pageSize: 24 });
  assert.equal(exhaustive.categoryDiscovery.complete, false, 'the advertised total and distinct coverage disagree');
  assert.equal(exhaustive.categoryDiscovery.reason, 'distinct_count_mismatch');
  assert.deepEqual(exhaustive.categories.map((entry) => [entry.category.id, entry.category.count]), [['101', null]]);
});

test('premature empty page never marks category aggregation complete', async () => {
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => ({
      ProductsCount: 80,
      Products: request.Offset === 0 ? Array.from({ length: 24 }, (_, index) => ({
        DigiKeyProductNumber: `P-${index}`,
        Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: 101, Name: 'Alpha' }] }
      })) : [],
      FilterOptions: { TopCategories: null }
    }),
    normalizeProduct: (product) => product,
    categoryDiscovery: { maxSyncPages: 2, ttlMs: 60_000 }
  });
  const result = await searchCatalog({ query: 'empty', pageSize: 24 });
  assert.equal(result.categoryDiscovery.complete, false);
  assert.equal(result.categoryDiscovery.reason, 'empty_page_before_total');
  assert.ok(result.categories.every((entry) => entry.category.count === null));
});

test('upstream TopCategories do not replace exhaustive category discovery', async () => {
  let calls = 0;
  const products = Array.from({ length: 30 }, (_, index) => ({
    ManufacturerProductNumber: `P-${index}`,
    Category: { CategoryId: 10, Name: 'Root', ChildCategories: [{ CategoryId: index < 20 ? 20 : 30, Name: index < 20 ? 'Official' : 'Additional' }] }
  }));
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      calls += 1;
      return {
        ProductsCount: 30,
        Products: request.Offset === 0 ? products.slice(0, request.Limit) : products.slice(request.Offset, request.Offset + request.Limit),
        FilterOptions: { TopCategories: [{ RootCategory: { Id: 10, Name: 'Root', ProductCount: 99 }, Category: { Id: 20, Name: 'Official', ProductCount: 42 } }] }
      };
    },
    normalizeProduct: (row) => row,
    categoryDiscovery: { maxPages: 2, ttlMs: 60_000 }
  });
  const result = await searchCatalog({ query: 'official', pageSize: 24 });
  assert.equal(calls, 2);
  assert.deepEqual(result.categories.map((entry) => [entry.category.name, entry.category.count]), [['Official', 20], ['Additional', 10]]);
  assert.equal(result.categoryDiscovery.source, 'exhaustive_product_scan');
  assert.equal(result.categoryDiscovery.complete, true);
});

test('search category cache persists complete aggregation by exact key', () => {
  const db = new Database(':memory:');
  const cache = createSearchCategoryCache(db);
  const value = {
    categories: [{ category: { id: '933', name: 'Single Board Computers', count: 30 } }],
    meta: { source: 'exhaustive_product_scan', complete: true },
    expiresAt: Date.now() + 60_000
  };
  cache.write('nvidia', value);
  const stored = cache.read('nvidia');
  assert.deepEqual({ categories: stored.categories, meta: stored.meta, expiresAt: stored.expiresAt }, value);
  assert.ok(stored.updatedAt > 0);
  assert.equal(cache.read('other'), null);
  db.close();
});

test('durable category job preserves checkpoints and enforces a single lease', () => {
  const db = new Database(':memory:');
  const cache = createSearchCategoryCache(db);
  cache.saveJob('query', { state: 'pending', nextOffset: 50, scannedProducts: 48, totalProducts: 120, seen: ['a', 'b'] });
  assert.deepEqual(cache.getJob('query'), {
    cacheKey: 'query', state: 'pending', nextOffset: 50, scannedProducts: 48,
    totalProducts: 120, seen: ['a', 'b'], leaseUntil: 0, leaseToken: null, attempts: 0, retryAt: 0, lastError: null,
    updatedAt: cache.getJob('query').updatedAt
  });
  const token = cache.claim('query');
  assert.ok(token);
  assert.equal(cache.claim('query'), null, 'a live lease suppresses a duplicate worker');
  cache.release('query', 'stale-owner');
  assert.equal(cache.claim('query'), null, 'a stale owner cannot release another worker lease');
  cache.release('query', token);
  assert.ok(cache.claim('query'), 'the persisted job can resume after release/restart');
  db.close();
});

test('runnable durable jobs survive process restart state', () => {
  const db = new Database(':memory:');
  const firstProcess = createSearchCategoryCache(db);
  firstProcess.saveJob('pending-query', {
    state: 'pending', nextOffset: 100, scannedProducts: 98, totalProducts: 250,
    seen: ['a', 'b'], retryAt: 0
  });
  const afterRestart = createSearchCategoryCache(db);
  assert.deepEqual(afterRestart.listRunnable(4).map((job) => [job.cacheKey, job.nextOffset, job.totalProducts]), [
    ['pending-query', 100, 250]
  ]);
  db.close();
});

test('durable category budget is bounded and persisted', () => {
  const db = new Database(':memory:');
  const cache = createSearchCategoryCache(db);
  for (let index = 0; index < 60; index += 1) assert.equal(cache.reserve(), true);
  assert.equal(cache.reserve(), false, 'the background burst stays below 60 calls per minute');
  assert.equal(db.prepare('SELECT used FROM catalog_search_category_budget WHERE bucket=?').get('global').used, 60);
  db.close();
});

test('product lookup resolves exact MPN to a DigiKey productdetails identifier', () => {
  const response = { Products: [
    { ManufacturerProductNumber: 'RELATED', ProductVariations: [{ DigiKeyProductNumber: 'REL-ND' }] },
    { ManufacturerProductNumber: 'STM32F407VGT6', ProductVariations: [{ DigiKeyProductNumber: '497-11606-ND' }] }
  ] };
  assert.equal(primaryDigiKeyProductNumber(pickExactDigiKeyCandidate(response, 'stm32f407vgt6')), '497-11606-ND');
});

test('official product details preserve identifiers, compliance, variants and video', () => {
  const product = normDigiKey({
    ManufacturerProductNumber: 'STM32F407VGT6', Manufacturer: { Name: 'STMicroelectronics' },
    Description: { ProductDescription: 'MCU', DetailedDescription: 'ARM microcontroller' },
    ProductStatus: { Status: 'Active' }, PrimaryVideoUrl: 'https://video.example.test/demo',
    Category: { CategoryId: 685, Name: 'Microcontrollers', ProductCount: 123 },
    Series: { Id: 42, Name: 'STM32F4' }, OtherNames: ['STM32F407VG'],
    Classifications: { RohsStatus: 'ROHS3 Compliant', ReachStatus: 'REACH Unaffected' },
    Parameters: [{ ParameterId: 255, ParameterText: 'Core Processor', ParameterType: 'String', ValueId: '389019', ValueText: 'ARM Cortex-M4', Unit: 'V', UnitId: 5 }],
    ProductVariations: [{ DigiKeyProductNumber: '497-11606-ND', PackageType: { Name: 'Tray' }, QuantityAvailableforPackageType: 20, MinimumOrderQuantity: 1, StandardPackage: 90, StandardPricing: [] }]
  });
  assert.equal(product.raw_id, '497-11606-ND');
  assert.equal(product.video_url, 'https://video.example.test/demo');
  assert.equal(product.category.name, 'Microcontrollers');
  assert.equal(product.classifications.RohsStatus, 'ROHS3 Compliant');
  assert.equal(product.variations[0].package_type, 'Tray');
  assert.equal(product.technical_specs['Core Processor'], 'ARM Cortex-M4');
  assert.deepEqual(product.technical_specs_meta[0], {
    name: 'Core Processor', value: 'ARM Cortex-M4', parameter_id: '255', parameter_type: 'String', value_id: '389019', value_type: null,
    unit: 'V', unit_id: '5', category_id: null, category_name: null
  });
});

test('DigiKey translation identities prefer upstream IDs and invalidate by source hash', () => {
  const parameter = { parameter_id: '255', parameter_type: 'String', value_id: '389019', name: 'Output Configuration', value: 'Positive', unit: null, category_id: '32' };
  assert.equal(digiKeyParameterIdentity(parameter).stable_key, 'parameter:255');
  assert.equal(digiKeyParameterValueIdentity(parameter).stable_key, 'parameter:255:value:389019');
  assert.equal(digiKeyProductOverlayIdentity({ raw_id: 'LM317-ND', mpn: 'LM317', manufacturer: 'TI', category: { id: '32' }, technical_specs_meta: [parameter] }).product_key, 'dkpn:LM317-ND');
  assert.notEqual(digiKeyParameterValueIdentity(parameter).source_hash, digiKeyParameterValueIdentity({ ...parameter, value: 'Negative' }).source_hash);
});

test('public DigiKey stock uses root QuantityAvailable, preserves zero, and never uses on-order quantity', () => {
  const rootStock = normDigiKey({
    ManufacturerProductNumber: 'ROOT-STOCK',
    DigiKeyProductNumber: 'ROOT-ND',
    QuantityAvailable: 403,
    QuantityOnOrder: 9999,
    ProductVariations: [{ DigiKeyProductNumber: 'ROOT-ND', QuantityAvailable: 12, QuantityAvailableforPackageType: 7, StandardPricing: [] }]
  });
  const publicProduct = toDigiKeyPublicProduct(rootStock, '2026-08-14T00:00:00.000Z');
  assert.equal(rootStock.stock, 403);
  assert.equal(publicProduct.raw_id, 'ROOT-ND');
  assert.equal(publicProduct.digikeyStock, 403);
  assert.equal(publicProduct.totalStock, 403);
  assert.equal(publicProduct.availability.inStock, 403);
  assert.equal(publicProduct.stockSource, 'digikey');

  const zeroStock = normDigiKey({
    ManufacturerProductNumber: 'ZERO-STOCK', DigiKeyProductNumber: 'ZERO-ND', QuantityAvailable: 0,
    ProductVariations: [{ DigiKeyProductNumber: 'ZERO-ND', QuantityAvailable: 55, StandardPricing: [] }]
  });
  assert.equal(zeroStock.stock, 0);
  assert.equal(toDigiKeyPublicProduct(zeroStock).totalStock, 0);

  const missingStock = normDigiKey({
    ManufacturerProductNumber: 'MISSING-STOCK', DigiKeyProductNumber: 'MISSING-ND', QuantityOnOrder: 88,
    ProductVariations: [{ DigiKeyProductNumber: 'MISSING-ND', StandardPricing: [] }]
  });
  assert.equal(missingStock.stock, null);
  assert.equal(toDigiKeyPublicProduct(missingStock).digikeyStock, null);
});

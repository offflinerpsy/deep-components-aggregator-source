const SEARCH_OPTIONS = new Set([
  'ChipOutpost', 'Has3DModel', 'HasCadModel', 'HasDatasheet', 'HasProductPhoto',
  'InStock', 'NewProduct', 'NonRohsCompliant', 'NormallyStocking', 'RohsCompliant'
]);

const SORT_FIELDS = new Set([
  'None', 'Packaging', 'ProductStatus', 'DigiKeyProductNumber',
  'ManufacturerProductNumber', 'Manufacturer', 'MinimumQuantity',
  'QuantityAvailable', 'Price', 'Supplier', 'PriceManufacturerStandardPackage'
]);

const SORT_ORDERS = new Set(['Ascending', 'Descending']);
const DEFAULT_CATEGORY_DISCOVERY = Object.freeze({
  maxSyncPages: 4,
  maxBackgroundPages: 400,
  maxSearchWindow: 300,
  backgroundDelayMs: 1100,
  ttlMs: 24 * 60 * 60 * 1000
});

const toText = (value, max = 250) => String(value ?? '').trim().slice(0, max);
const toPositiveInt = (value, fallback, max = Number.MAX_SAFE_INTEGER) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
};
const toIds = (value) => [...new Set((Array.isArray(value) ? value : value == null ? [] : [value])
  .flatMap((entry) => String(entry).split(','))
  .map((entry) => toText(entry, 80))
  .filter(Boolean))];
const idFilters = (ids) => ids.map((Id) => ({ Id }));

export function normalizeCatalogSearchInput(input = {}) {
  const page = toPositiveInt(input.page, 1);
  const pageSize = toPositiveInt(input.pageSize ?? input.limit, 24, 50);
  const parameters = (Array.isArray(input.parameters) ? input.parameters : [])
    .map((parameter) => ({
      parameterId: toPositiveInt(parameter?.parameterId, 0),
      valueIds: toIds(parameter?.valueIds)
    }))
    .filter((parameter) => parameter.parameterId > 0 && parameter.valueIds.length > 0)
    .slice(0, 30);

  return {
    query: toText(input.query ?? input.q, 250),
    categoryKeyword: toText(input.categoryKeyword, 250),
    page,
    pageSize,
    offset: (page - 1) * pageSize,
    categoryId: toText(input.categoryId ?? input.category, 80),
    manufacturerIds: toIds(input.manufacturerIds ?? input.manufacturers),
    packagingIds: toIds(input.packagingIds ?? input.packaging),
    statusIds: toIds(input.statusIds ?? input.status),
    seriesIds: toIds(input.seriesIds ?? input.series),
    searchOptions: toIds(input.searchOptions).filter((option) => SEARCH_OPTIONS.has(option)),
    parameterCategoryId: toText(input.parameterCategoryId, 80),
    parameters,
    sortField: SORT_FIELDS.has(input.sortField) ? input.sortField : 'None',
    sortOrder: SORT_ORDERS.has(input.sortOrder) ? input.sortOrder : 'Ascending'
  };
}

export function buildDigiKeyKeywordRequest(normalizedInput) {
  const input = normalizeCatalogSearchInput(normalizedInput);
  // Keep the public catalog on DigiKey-distributed inventory. Marketplace
  // compatibility listings otherwise dominate broad technical searches.
  const filterOptions = { MarketPlaceFilter: 'ExcludeMarketPlace' };
  if (input.manufacturerIds.length) filterOptions.ManufacturerFilter = idFilters(input.manufacturerIds);
  if (input.categoryId) filterOptions.CategoryFilter = idFilters([input.categoryId]);
  if (input.statusIds.length) filterOptions.StatusFilter = idFilters(input.statusIds);
  if (input.packagingIds.length) filterOptions.PackagingFilter = idFilters(input.packagingIds);
  if (input.seriesIds.length) filterOptions.SeriesFilter = idFilters(input.seriesIds);
  if (input.searchOptions.length) filterOptions.SearchOptions = input.searchOptions;
  if (input.parameters.length) {
    filterOptions.ParameterFilterRequest = {
      CategoryFilter: { Id: input.parameterCategoryId || input.categoryId },
      ParameterFilters: input.parameters.map((parameter) => ({
        ParameterId: parameter.parameterId,
        FilterValues: idFilters(parameter.valueIds)
      }))
    };
  }

  return {
    Keywords: input.query || '*',
    Limit: input.pageSize,
    Offset: input.offset,
    ...(Object.keys(filterOptions).length ? { FilterOptionsRequest: filterOptions } : {}),
    SortOptions: { Field: input.sortField, SortOrder: input.sortOrder }
  };
}

const count = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const facet = (entry) => ({
  id: toText(entry?.Id, 80), label: toText(entry?.Value, 300), count: count(entry?.ProductCount)
});

function categoryChain(category) {
  const chain = [];
  let current = category;
  while (current?.CategoryId) {
    chain.push(current);
    current = Array.isArray(current.ChildCategories) ? current.ChildCategories[0] : null;
  }
  return chain;
}

function aggregateProductCategories(products, target = new Map()) {
  for (const product of products) {
    const chain = categoryChain(product?.Category);
    const leaf = chain[chain.length - 1];
    if (!leaf?.CategoryId) continue;
    const id = String(leaf.CategoryId);
    const root = chain[0];
    const current = target.get(id) || {
      root: root ? { id: toText(root.CategoryId, 80), name: toText(root.Name, 300), count: null } : null,
      category: { id: toText(leaf.CategoryId, 80), name: toText(leaf.Name, 300), count: 0 },
      score: null,
      imageUrl: toText(leaf.ImageUrl, 2000) || null
    };
    current.category.count += 1;
    target.set(id, current);
  }
  return target;
}

function normalizedAggregatedCategories(categoryMap, withCounts = true) {
  return [...categoryMap.values()]
    .map((entry) => withCounts ? entry : { ...entry, category: { ...entry.category, count: null } })
    .sort((left, right) => (Number(right.category.count) || 0) - (Number(left.category.count) || 0)
      || left.category.name.localeCompare(right.category.name, 'en'));
}

function normalizeProductCategories(products) {
  return normalizedAggregatedCategories(aggregateProductCategories(products), false);
}

function normalizeCategories(options) {
  return (options?.TopCategories || []).map((entry) => ({
    root: entry?.RootCategory ? { id: toText(entry.RootCategory.Id, 80), name: toText(entry.RootCategory.Name, 300), count: count(entry.RootCategory.ProductCount) } : null,
    category: entry?.Category ? { id: toText(entry.Category.Id, 80), name: toText(entry.Category.Name, 300), count: count(entry.Category.ProductCount) } : null,
    score: Number.isFinite(Number(entry?.Score)) ? Number(entry.Score) : null,
    imageUrl: toText(entry?.ImageUrl, 2000) || null
  })).filter((entry) => entry.category?.id);
}

function normalizeFacets(options = {}) {
  options ??= {};
  return {
    manufacturers: (options.Manufacturers || []).map(facet).filter((item) => item.id),
    packaging: (options.Packaging || []).map(facet).filter((item) => item.id),
    status: (options.Status || []).map(facet).filter((item) => item.id),
    series: (options.Series || []).map(facet).filter((item) => item.id),
    parameters: (options.ParametricFilters || []).map((parameter) => ({
      category: parameter?.Category ? facet(parameter.Category) : null,
      parameterId: toText(parameter?.ParameterId, 80),
      name: toText(parameter?.ParameterName, 300),
      type: toText(parameter?.ParameterType, 80),
      values: (parameter?.FilterValues || []).map((value) => ({
        id: toText(value?.ValueId, 80), label: toText(value?.ValueName, 300),
        count: count(value?.ProductCount), rangeType: toText(value?.RangeFilterType, 40) || null
      })).filter((value) => value.id)
    })).filter((parameter) => parameter.parameterId)
  };
}

function hasUserFilters(input) {
  return Boolean(input.categoryId || input.manufacturerIds.length || input.packagingIds.length
    || input.statusIds.length || input.seriesIds.length || input.searchOptions.length || input.parameters.length);
}

function categoryCacheKey(input) {
  return JSON.stringify({
    v: 3,
    query: input.query.toLocaleLowerCase('en-US'),
    locale: 'US:en:USD',
    marketPlace: 'ExcludeMarketPlace',
    sort: 'None:Ascending',
    scope: 'keyword-products'
  });
}

export function catalogSearchCategoryCacheKey(rawInput = {}) {
  return categoryCacheKey(normalizeCatalogSearchInput(rawInput));
}

function productIdentity(product) {
  const direct = toText(product?.DigiKeyProductNumber, 200);
  if (direct) return `dkpn:${direct}`;
  const variation = (Array.isArray(product?.ProductVariations) ? product.ProductVariations : [])
    .map((item) => toText(item?.DigiKeyProductNumber, 200)).find(Boolean);
  if (variation) return `dkpn:${variation}`;
  const manufacturerId = toText(product?.Manufacturer?.Id, 80);
  const mpn = toText(product?.ManufacturerProductNumber, 300);
  return mpn ? `mpn:${manufacturerId}:${mpn}` : '';
}

function retryDelayMs(error, attempts = 0) {
  const header = String(error?.retryAfter || '').trim();
  const seconds = header ? Number(header) : Number.NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1000, Math.min(seconds * 1000, 60 * 60 * 1000));
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(1000, Math.min(date - Date.now(), 60 * 60 * 1000));
  return Math.min(60_000 * (2 ** Math.min(attempts, 4)), 15 * 60_000);
}

export function createCatalogSearch({
  searchDigiKey,
  normalizeProduct,
  priceProducts = (rows) => rows,
  categoryDiscovery = {},
  readCategoryCache = () => null,
  writeCategoryCache = () => {}
}) {
  if (typeof searchDigiKey !== 'function' || typeof normalizeProduct !== 'function') {
    throw new TypeError('catalog search requires DigiKey and product normalization adapters');
  }

  const discovery = { ...DEFAULT_CATEGORY_DISCOVERY, ...categoryDiscovery };
  const pendingDiscoveries = new Map();

  function categoryMapFromCache(categories = []) {
    return new Map(categories.map((entry) => [String(entry.category.id), {
      ...entry, category: { ...entry.category, count: Number(entry.category.count) || 0 }
    }]));
  }

  function publicDiscovery(value, cacheHit = false) {
    return {
      categories: normalizedAggregatedCategories(categoryMapFromCache(value.categories), Boolean(value.meta.complete)),
      meta: { ...value.meta, cacheHit }
    };
  }

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function startBackgroundDiscovery(cacheKey, input, total, seed) {
    if (pendingDiscoveries.has(cacheKey)) return;
    const initialSeen = [...new Set((seed.products || []).map(productIdentity).filter(Boolean))];
    const claimSeed = {
      state: 'pending', nextOffset: Number(seed.meta.nextOffset ?? seed.meta.scannedProducts) || 0,
      scannedProducts: initialSeen.length, totalProducts: total, seen: initialSeen
    };
    const leaseToken = typeof readCategoryCache.claim === 'function' ? readCategoryCache.claim(cacheKey, claimSeed) : 'in-process';
    if (!leaseToken) return;
    const persisted = typeof readCategoryCache.getJob === 'function' ? readCategoryCache.getJob(cacheKey) : null;
    const seedOffset = Number(seed.meta.nextOffset ?? seed.meta.scannedProducts) || 0;
    const seedScannedProducts = Number(seed.meta.scannedProducts) || initialSeen.length;
    const checkpointMatchesSeed = persisted
      && Number(persisted.nextOffset) === seedOffset
      && Number(persisted.scannedProducts) === seedScannedProducts
      && seedOffset === seedScannedProducts
      && Number(persisted.totalProducts) === Number(total);
    const checkpoint = checkpointMatchesSeed ? persisted : null;
    const startOffset = checkpoint ? Number(checkpoint.nextOffset) || 0 : initialSeen.length;
    const startSeen = checkpoint?.seen?.length ? checkpoint.seen : initialSeen;
    if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(cacheKey, {
      state: 'pending', nextOffset: startOffset, scannedProducts: startSeen.length,
      totalProducts: total, seen: startSeen, retryAt: 0, lastError: null
    });
    const pending = (async () => {
      const categoryMap = categoryMapFromCache(seed.categories);
      let offset = startOffset;
      const seen = new Set(startSeen);
      const maxPages = Math.max(1, Number(discovery.maxBackgroundPages) || DEFAULT_CATEGORY_DISCOVERY.maxBackgroundPages);
      const configuredDelay = Number(discovery.backgroundDelayMs);
      const delayMs = Math.max(0, Number.isFinite(configuredDelay) ? configuredDelay : DEFAULT_CATEGORY_DISCOVERY.backgroundDelayMs);
      let pages = 0;
      while (offset < total && pages < maxPages) {
        if (typeof readCategoryCache.reserve === 'function' && !readCategoryCache.reserve()) {
          if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(cacheKey, {
            state: 'rate_limited', retryAt: Date.now() + 60_000, lastError: 'quota_budget_exhausted'
          });
          break;
        }
        await delay(delayMs);
        // DigiKey's keyword endpoint never accepts a request that crosses its
        // 300-result window. Broad scans may begin from a non-50 initial page,
        // so the last request must be clipped to the remaining window.
        const searchWindow = Math.max(50, Number(discovery.maxSearchWindow) || DEFAULT_CATEGORY_DISCOVERY.maxSearchWindow);
        const limit = Math.min(50, total - offset, searchWindow - offset);
        if (limit < 1) {
          if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(cacheKey, {
            state: 'inconsistent', lastError: 'digikey_result_window_limit'
          });
          break;
        }
        const response = await searchDigiKey({
          ...buildDigiKeyKeywordRequest({ ...input, page: 1, pageSize: limit }), Offset: offset
        });
        const responseTotal = count(response?.ProductsCount);
        if (responseTotal !== total) {
          if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(cacheKey, { state: 'unstable', lastError: 'products_count_changed' });
          break;
        }
        const products = Array.isArray(response?.Products) ? response.Products : [];
        if (!products.length) {
          if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(cacheKey, { state: 'inconsistent', lastError: 'empty_page_before_total' });
          break;
        }
        const unique = products.filter((product) => {
          const id = productIdentity(product);
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        aggregateProductCategories(unique, categoryMap);
        offset += products.length;
        pages += 1;
        const complete = offset >= total && seen.size === total;
        const value = {
            categories: normalizedAggregatedCategories(categoryMap, true),
          meta: {
            source: 'background_product_scan', complete,
            reason: complete ? null : (offset >= total ? 'distinct_count_mismatch' : 'background_pending'),
            scannedProducts: seen.size, nextOffset: offset, totalProducts: total,
            pending: !complete && offset < total, cacheHit: false
          },
          expiresAt: Date.now() + discovery.ttlMs
        };
        writeCategoryCache(cacheKey, value);
        if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(cacheKey, {
          state: complete ? 'complete' : (offset >= total ? 'inconsistent' : 'pending'),
          nextOffset: offset, scannedProducts: seen.size, totalProducts: total, seen: [...seen],
          lastError: complete ? null : (offset >= total ? 'distinct_count_mismatch' : null)
        });
        if (typeof readCategoryCache.renew === 'function') readCategoryCache.renew(cacheKey, leaseToken);
        if (complete) return;
      }
      if (offset < total && typeof readCategoryCache.saveJob === 'function') {
        const current = typeof readCategoryCache.getJob === 'function' ? readCategoryCache.getJob(cacheKey) : null;
        if (current?.state === 'pending') readCategoryCache.saveJob(cacheKey, { retryAt: Date.now() + 1000 });
      }
    })().catch((error) => {
      if (typeof readCategoryCache.saveJob === 'function') {
        const current = typeof readCategoryCache.getJob === 'function' ? readCategoryCache.getJob(cacheKey) : null;
        const attempts = (Number(current?.attempts) || 0) + 1;
        if (Number(error?.status) === 429) readCategoryCache.saveJob(cacheKey, {
          state: 'rate_limited', attempts, retryAt: Date.now() + retryDelayMs(error, attempts),
          lastError: 'digikey_rate_limited'
        });
        else {
          const transient = !Number.isFinite(Number(error?.status)) || Number(error.status) >= 500;
          readCategoryCache.saveJob(cacheKey, {
            state: transient && attempts < 5 ? 'pending' : 'error',
            attempts,
            retryAt: transient && attempts < 5 ? Date.now() + retryDelayMs(error, attempts) : 0,
            lastError: toText(error?.message, 500) || 'background_error'
          });
        }
      }
    }).finally(() => {
      if (typeof readCategoryCache.release === 'function') readCategoryCache.release(cacheKey, leaseToken);
      pendingDiscoveries.delete(cacheKey);
    });
    pendingDiscoveries.set(cacheKey, pending);
  }

  async function discoverKeywordCategories(input, initialProducts, total) {
    const cacheKey = categoryCacheKey(input);
    const maxSearchWindow = Math.max(50, Number(discovery.maxSearchWindow) || DEFAULT_CATEGORY_DISCOVERY.maxSearchWindow);
    if (total > maxSearchWindow) {
      if (typeof readCategoryCache.saveJob === 'function' && readCategoryCache.getJob?.(cacheKey)) {
        readCategoryCache.saveJob(cacheKey, {
          state: 'window_limited', retryAt: 0, leaseUntil: 0, leaseToken: null,
          lastError: 'digikey_result_window_limit'
        });
      }
      const categoryMap = aggregateProductCategories(initialProducts);
      return {
        categories: normalizedAggregatedCategories(categoryMap, false),
        meta: {
          source: 'current_page', complete: false, pending: false,
          reason: 'digikey_result_window_limit', scannedProducts: initialProducts.length,
          nextOffset: initialProducts.length, totalProducts: total, cacheHit: false
        }
      };
    }
    const cached = readCategoryCache(cacheKey);
    if (cached?.categories && cached.expiresAt > Date.now()) {
      if (!cached.meta.complete) startBackgroundDiscovery(cacheKey, input, total, { ...cached, products: initialProducts });
      return publicDiscovery(cached, true);
    }

    const maxSyncPages = Math.max(1, Number(discovery.maxSyncPages ?? discovery.maxProductPages ?? discovery.maxPages)
      || DEFAULT_CATEGORY_DISCOVERY.maxSyncPages);
    if (Math.ceil(total / 50) > maxSyncPages) {
      const categoryMap = aggregateProductCategories(initialProducts);
      const initialSeen = [...new Set(initialProducts.map(productIdentity).filter(Boolean))];
      const seeded = new Set();
      const uniqueInitial = initialProducts.filter((product) => {
        const id = productIdentity(product);
        if (!id || seeded.has(id)) return false;
        seeded.add(id);
        return true;
      });
      const seed = {
        categories: normalizedAggregatedCategories(aggregateProductCategories(uniqueInitial), true),
        products: initialProducts,
        meta: {
          source: 'background_product_scan', complete: initialSeen.length === total,
          reason: initialSeen.length === total ? null : 'background_pending',
          scannedProducts: initialSeen.length, nextOffset: initialProducts.length, totalProducts: total,
          pending: initialProducts.length < total, cacheHit: false
        },
        expiresAt: Date.now() + discovery.ttlMs
      };
      writeCategoryCache(cacheKey, seed);
      if (!seed.meta.complete) startBackgroundDiscovery(cacheKey, input, total, seed);
      return publicDiscovery(seed, false);
    }

    if (pendingDiscoveries.has(cacheKey)) return pendingDiscoveries.get(cacheKey);
    const pending = (async () => {
      const seen = new Set();
      const uniqueInitial = initialProducts.filter((product) => {
        const id = productIdentity(product);
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      const categoryMap = aggregateProductCategories(uniqueInitial);
      let offset = initialProducts.length;
      let complete = offset >= total && seen.size === total;
      let reason = complete ? null : 'page_limit';
      let pageCount = 0;
      while (!complete && pageCount < maxSyncPages) {
        if (typeof readCategoryCache.reserve === 'function' && !readCategoryCache.reserve()) {
          reason = 'quota_budget_exhausted';
          break;
        }
        const response = await searchDigiKey({
          ...buildDigiKeyKeywordRequest({ ...input, page: 1, pageSize: 50 }),
          Offset: offset
        });
        if (count(response?.ProductsCount) !== total) { reason = 'products_count_changed'; break; }
        const products = Array.isArray(response?.Products) ? response.Products : [];
        if (!products.length) { reason = 'empty_page_before_total'; break; }
        const unique = products.filter((product) => {
          const id = productIdentity(product);
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        aggregateProductCategories(unique, categoryMap);
        offset += products.length;
        pageCount += 1;
        complete = offset >= total && seen.size === total;
        reason = complete ? null : (offset >= total ? 'distinct_count_mismatch' : 'page_limit');
      }

      // Counts are exact only after every result page has been consumed.
      const categories = normalizedAggregatedCategories(categoryMap, complete);
      const meta = {
        source: 'exhaustive_product_scan', complete,
        reason, scannedProducts: seen.size, nextOffset: offset, totalProducts: total,
        pending: false, cacheHit: false
      };
      if (complete) writeCategoryCache(cacheKey, { categories, meta, expiresAt: Date.now() + discovery.ttlMs });
      return { categories, meta };
    })();
    pendingDiscoveries.set(cacheKey, pending);
    try {
      return await pending;
    } finally {
      pendingDiscoveries.delete(cacheKey);
    }
  }

  const searchCatalog = async function searchCatalog(rawInput = {}) {
    const input = normalizeCatalogSearchInput(rawInput);
    if (!input.query && !input.categoryId) throw new RangeError('query or categoryId is required');
    const request = buildDigiKeyKeywordRequest(input);
    let response = await searchDigiKey(request);
    if (!input.query && input.categoryId && input.categoryKeyword
      && count(response?.ProductsCount) === 0) {
      const fallbackRequest = {
        ...request,
        Keywords: input.categoryKeyword,
        FilterOptionsRequest: { ...request.FilterOptionsRequest }
      };
      delete fallbackRequest.FilterOptionsRequest.MarketPlaceFilter;
      response = await searchDigiKey(fallbackRequest);
    }
    const products = Array.isArray(response?.Products) ? response.Products : [];
    const rows = priceProducts(products.map(normalizeProduct).filter(Boolean));
    const total = count(response?.ProductsCount);
    const topCategories = normalizeCategories(response?.FilterOptions);
    let categories = topCategories.length ? topCategories : normalizeProductCategories(products);
    let categoryDiscoveryMeta = {
      source: topCategories.length ? 'digikey_top_categories' : 'current_page',
      complete: Boolean(topCategories.length), reason: null, cacheHit: false
    };
    if (input.query && input.pageSize >= 24 && input.page === 1
      && input.sortField === 'None' && !hasUserFilters(input)) {
      try {
        const discovered = await discoverKeywordCategories(input, products, total);
        categories = discovered.categories;
        categoryDiscoveryMeta = discovered.meta;
      } catch {
        categoryDiscoveryMeta = {
          source: topCategories.length ? 'digikey_top_categories' : 'current_page',
          complete: false, reason: 'upstream_error', cacheHit: false
        };
      }
    }
    return {
      query: input.query,
      rows,
      total,
      page: input.page,
      pageSize: input.pageSize,
      pageCount: total > 0 ? Math.ceil(total / input.pageSize) : 0,
      hasNextPage: input.offset + rows.length < total,
      categories,
      categoryDiscovery: categoryDiscoveryMeta,
      facets: normalizeFacets(response?.FilterOptions),
      applied: input
    };
  };
  searchCatalog.waitForCategoryDiscovery = async () => {
    await Promise.allSettled([...pendingDiscoveries.values()]);
  };
  searchCatalog.resumeCategoryDiscoveries = (jobs = []) => {
    const maxSearchWindow = Math.max(50, Number(discovery.maxSearchWindow) || DEFAULT_CATEGORY_DISCOVERY.maxSearchWindow);
    for (const job of jobs) {
      if (Number(job.totalProducts) > maxSearchWindow) {
        if (typeof readCategoryCache.saveJob === 'function') readCategoryCache.saveJob(job.cacheKey, {
          state: 'window_limited', retryAt: 0, leaseUntil: 0, leaseToken: null,
          lastError: 'digikey_result_window_limit'
        });
        continue;
      }
      let parsed;
      try { parsed = JSON.parse(job.cacheKey); } catch { continue; }
      const query = toText(parsed?.query, 250);
      if (!query) continue;
      const cached = readCategoryCache(job.cacheKey);
      if (!cached?.categories || cached.meta?.complete) continue;
      startBackgroundDiscovery(job.cacheKey, normalizeCatalogSearchInput({ query, page: 1, pageSize: 50 }), job.totalProducts, cached);
    }
  };
  return searchCatalog;
}

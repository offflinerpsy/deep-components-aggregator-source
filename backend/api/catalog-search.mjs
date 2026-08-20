import { catalogSearchCategoryCacheKey, createCatalogSearch } from '../src/catalog/search.mjs';
import { digikeyKeywordSearchRequest } from '../src/integrations/digikey/client.mjs';
import { normDigiKey } from '../src/integrations/digikey/normalize.mjs';
import { applyMarkupToPublicProducts, getMarkupPercentage, getPricingCurrency } from '../src/pricing/markup.mjs';
import { localizeCatalogSearchResult } from '../src/catalog/localization.mjs';
import { enqueueDigiKeyProductTranslations, enqueueDigiKeySearchTranslationTerms } from '../src/catalog/translation-store.mjs';
import { projectDigiKeyRussian, projectDigiKeySearchRussian } from '../src/catalog/ru-overlay.mjs';
import { createSearchCategoryCache } from '../src/catalog/search-category-cache.mjs';

function list(value) {
  return Array.isArray(value) ? value : value == null || value === '' ? [] : String(value).split(',');
}

function parameters(query) {
  return Object.entries(query)
    .filter(([key]) => /^p_\d+$/.test(key))
    .map(([key, value]) => ({ parameterId: Number(key.slice(2)), valueIds: list(value) }));
}

export function resolveCategoryBrowseKeyword(db, categoryId) {
  const id = String(categoryId || '').trim();
  if (!id) return '';
  const row = db.prepare('SELECT name FROM catalog_categories WHERE id = ?').get(id);
  return String(row?.name || '').trim().slice(0, 250);
}

function localCategoryLookup(db) {
  // Search only needs the local navigation slug.  Its display labels come
  // from the original DigiKey response and the translation store below.
  const byId = db.prepare('SELECT slug FROM catalog_categories WHERE id = ?');
  return (id) => id == null ? null : byId.get(id);
}

function withCategorySlugs(result, resolveCategory) {
  return {
    ...result,
    categories: (result.categories || []).map((item) => ({
      ...item,
      slug: item?.category?.id ? resolveCategory(item.category.id)?.slug : undefined
    }))
  };
}

/**
 * Presentation-only Russian search projection.
 *
 * `original` must always remain the upstream English response: queue identity
 * and translation-term lookup both include a source-text hash.  Curated exact
 * labels are intentionally applied only after the Azure-term projection, so
 * they never change an English source before that lookup.
 */
export function projectRussianCatalogSearchResult(db, original) {
  const azureProjection = projectDigiKeySearchRussian(db, original);
  return localizeCatalogSearchResult(azureProjection, () => null);
}

export default function mountCatalogSearch(app, { keys, db }) {
  const categoryCache = createSearchCategoryCache(db);
  const searchCatalog = createCatalogSearch({
    searchDigiKey: async (request) => {
      const result = await digikeyKeywordSearchRequest({
        clientId: keys.digikeyClientId,
        clientSecret: keys.digikeyClientSecret,
        request
      });
      return result.data;
    },
    normalizeProduct: normDigiKey,
    priceProducts: (rows) => applyMarkupToPublicProducts(rows, getMarkupPercentage(db), getPricingCurrency(db)),
    readCategoryCache: Object.assign((cacheKey) => categoryCache.read(cacheKey), {
      getJob: (key) => categoryCache.getJob(key),
      saveJob: (key, value) => categoryCache.saveJob(key, value),
      claim: (key, seed) => categoryCache.claim(key, seed),
      renew: (key, token) => categoryCache.renew(key, token),
      release: (key, token) => categoryCache.release(key, token),
      reserve: () => categoryCache.reserve()
    }),
    writeCategoryCache: (cacheKey, value) => categoryCache.write(cacheKey, value)
  });
  const resumePendingCategoryJobs = () => searchCatalog.resumeCategoryDiscoveries(categoryCache.listRunnable(2));
  resumePendingCategoryJobs();
  const categoryResumeTimer = setInterval(resumePendingCategoryJobs, 15_000);
  categoryResumeTimer.unref?.();

  app.get('/api/catalog/search/category-status', (req, res) => {
    const query = String(req.query.q || '').trim();
    if (!query) return res.status(400).json({ ok: false, code: 'bad_catalog_query' });
    const cacheKey = catalogSearchCategoryCacheKey({ query });
    const cached = categoryCache.read(cacheKey);
    const job = categoryCache.getJob(cacheKey);
    const discovery = cached?.meta ? { ...cached.meta } : job ? {
      source: 'background_product_scan', complete: job.state === 'complete', pending: job.state === 'pending'
    } : null;
    if (discovery && job) Object.assign(discovery, {
      complete: job.state === 'complete',
      pending: job.state === 'pending' || job.state === 'rate_limited',
      reason: job.lastError || (job.state === 'pending' ? 'background_pending' : job.state),
      scannedProducts: job.scannedProducts, nextOffset: job.nextOffset, totalProducts: job.totalProducts,
      retryAt: job.retryAt, attempts: job.attempts, cacheHit: true
    });
    const categories = (cached?.categories || []).map((entry) => discovery?.complete ? entry : {
      ...entry, category: entry?.category ? { ...entry.category, count: null } : entry?.category
    });
    return res.json({
      ok: true,
      categories,
      categoryDiscovery: discovery
    });
  });

  app.get('/api/catalog/search', async (req, res) => {
    if (!keys.digikeyClientId || !keys.digikeyClientSecret) {
      return res.status(503).json({ ok: false, code: 'digikey_not_configured' });
    }
    try {
      const result = await searchCatalog({
        query: req.query.q, page: req.query.page, pageSize: req.query.pageSize,
        categoryId: req.query.category,
        categoryKeyword: req.query.q ? '' : resolveCategoryBrowseKeyword(db, req.query.category),
        manufacturerIds: list(req.query.manufacturer),
        packagingIds: list(req.query.packaging), statusIds: list(req.query.status),
        seriesIds: list(req.query.series), searchOptions: list(req.query.option),
        parameterCategoryId: req.query.parameterCategory, parameters: parameters(req.query),
        sortField: req.query.sort, sortOrder: req.query.order
      });
      // Keep this response intact until all stable identities have been
      // enqueued. `localizeCatalogSearchResult` is a curated RU fallback and
      // must not change source text before translation-store lookup.
      const original = result;
      for (const product of original.rows || []) enqueueDigiKeyProductTranslations(db, product);
      enqueueDigiKeySearchTranslationTerms(db, original);
      res.setHeader('Cache-Control', 'private, max-age=30, stale-while-revalidate=120');
      const localizeCategory = localCategoryLookup(db);
      const russian = String(req.query.locale || '').toLowerCase() === 'ru';
      const localized = russian ? projectRussianCatalogSearchResult(db, original) : original;
      const response = withCategorySlugs(localized, localizeCategory);
      if (russian) response.rows = (original.rows || []).map((product) => projectDigiKeyRussian(db, product));
      return res.json({ ok: true, ...response });
    } catch (error) {
      const status = error instanceof RangeError ? 400 : 502;
      return res.status(status).json({ ok: false, code: status === 400 ? 'bad_catalog_query' : 'digikey_unavailable', error: error.message });
    }
  });
}

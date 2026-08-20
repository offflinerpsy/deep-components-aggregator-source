/**
 * Catalog API – DigiKey category tree navigation.
 * Category slugs and source names remain immutable. Russian presentation is
 * resolved from the shared translation memory, never catalog_categories.name_ru.
 */

import Database from 'better-sqlite3';
import path from 'node:path';
import { readDigiKeyCategoryRussian } from '../src/catalog/translation-store.mjs';

const DB_PATH = path.join(process.env.DATA_DIR || './var', 'db', 'deepagg.sqlite');

function getDb() {
  return new Database(DB_PATH, { readonly: true });
}

const categoryFields = 'id, name, slug, parent_id, path, is_root, is_leaf, icon_url';

function publicCategory(db, row, locale) {
  if (!row) return row;
  if (locale !== 'ru') return row;
  const localized = readDigiKeyCategoryRussian(db, row);
  return localized !== row.name ? { ...row, name: localized, source_name: row.name } : row;
}

const localeOf = (req) => String(req.query?.locale || '').toLowerCase() === 'ru' ? 'ru' : 'en';

export function createCatalogHandlers({ openDb = getDb, closeDb = true } = {}) {
  const withDb = (handler) => (req, res) => {
    const db = openDb();
    try { return handler(db, req, res, localeOf(req)); } finally { if (closeDb) db.close(); }
  };
  const mapCategories = (db, rows, locale) => rows.map((row) => publicCategory(db, row, locale));
  const listRootCategories = withDb((db, _req, res, locale) => {
    const categories = mapCategories(db, db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE is_root = 1 ORDER BY name ASC`).all(), locale);
    res.json({ ok: true, count: categories.length, categories });
  });
  const getCategoryBySlug = withDb((db, req, res, locale) => {
    const category = db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE slug = ?`).get(req.params.slug);
    if (!category) return res.status(404).json({ ok: false, error: 'Category not found' });
    if (category.is_leaf) return res.json({ ok: true, category: publicCategory(db, category, locale), subcategories: [] });
    const subcategories = mapCategories(db, db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE parent_id = ? ORDER BY name ASC`).all(category.id), locale);
    return res.json({ ok: true, category: publicCategory(db, category, locale), subcategories });
  });
  const getCategoryById = withDb((db, req, res, locale) => {
    const category = db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE id = ?`).get(req.params.id);
    if (!category) return res.status(404).json({ ok: false, error: 'Category not found' });
    return res.json({ ok: true, category: publicCategory(db, category, locale) });
  });
  const getCategoryChildrenById = withDb((db, req, res, locale) => {
    const category = db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE id = ?`).get(req.params.id);
    if (!category) return res.status(404).json({ ok: false, error: 'Category not found' });
    const subcategories = mapCategories(db, db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE parent_id = ? ORDER BY name ASC`).all(category.id), locale);
    return res.json({ ok: true, category: publicCategory(db, category, locale), subcategories });
  });
  const getBreadcrumb = withDb((db, req, res, locale) => {
    const category = db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE slug = ?`).get(req.params.slug);
    if (!category) return res.status(404).json({ ok: false, error: 'Category not found' });
    const breadcrumb = [category];
    let currentParentId = category.parent_id;
    while (currentParentId) {
      const parent = db.prepare(`SELECT ${categoryFields} FROM catalog_categories WHERE id = ?`).get(currentParentId);
      if (!parent) break;
      breadcrumb.unshift(parent);
      currentParentId = parent.parent_id;
    }
    return res.json({ ok: true, breadcrumb: mapCategories(db, breadcrumb, locale) });
  });
  return { listRootCategories, getCategoryBySlug, getCategoryById, getCategoryChildrenById, getBreadcrumb };
}

export const { listRootCategories, getCategoryBySlug, getCategoryById, getCategoryChildrenById, getBreadcrumb } = createCatalogHandlers();

export default function mountCatalogRoutes(app) {
  app.get('/api/catalog/categories', listRootCategories);
  app.get('/api/catalog/category-id/:id', getCategoryById);
  app.get('/api/catalog/category-id/:id/children', getCategoryChildrenById);
  app.get('/api/catalog/categories/:slug', getCategoryBySlug);
  app.get('/api/catalog/breadcrumb/:slug', getBreadcrumb);
}

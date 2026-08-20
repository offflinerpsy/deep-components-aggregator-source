import {
  digestSource,
  digiKeyCategoryIdentity,
  digiKeyParameterIdentity,
  digiKeyParameterValueIdentity,
  digiKeyProductOverlayIdentity
} from './translation-identity.mjs';
import { deterministicRussian, isProtectedValue } from './translation-rules.mjs';
import { readFileSync } from 'node:fs';

const SOURCE = 'digikey';
const LOCALE = 'ru';
const TEXT = (value) => String(value ?? '').trim();
const now = () => Date.now();
const LEGACY_NON_TRANSLATABLE_SPEC_LABELS = new Set([
  'Manufacturer', 'Manufacturer Part Number', 'DigiKey Part Number', 'Product URL',
  'Series', 'Base Product Number', 'Other Names', 'Export Control Class Number',
  'HTSUS Code', 'Manufacturer Public Quantity', 'Manufacturer Lead Weeks',
  'Last Buy Date', 'Minimum Order Quantity', 'Standard Packaging'
]);
const curatedCategoryTranslations = JSON.parse(readFileSync(new URL('../../scripts/catalog-translations.json', import.meta.url), 'utf8')).exact || {};

function hasApprovedTerm(db, identity) {
  return Boolean(db.prepare(`SELECT 1 FROM translation_terms
    WHERE source = ? AND term_kind = ? AND stable_key = ? AND locale = ? AND source_hash = ?
      AND review_status = 'approved' LIMIT 1`)
    .get(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash));
}

function hasQueuedTerm(db, identity) {
  return Boolean(db.prepare(`SELECT 1 FROM translation_queue
    WHERE source = ? AND term_kind = ? AND stable_key = ? AND locale = ? AND source_hash = ?
      AND state IN ('pending', 'in_review') LIMIT 1`)
    .get(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash));
}

function hasApprovedOverlay(db, productKey, fieldPath, sourceHash) {
  return Boolean(db.prepare(`SELECT 1 FROM product_translation_overlay
    WHERE source = ? AND product_key = ? AND field_path = ? AND locale = ? AND source_hash = ?
      AND review_status = 'approved' LIMIT 1`)
    .get(SOURCE, productKey, fieldPath, LOCALE, sourceHash));
}

function enqueue(db, entry) {
  if (!TEXT(entry.source_text)) return false;
  const inserted = db.prepare(`INSERT INTO translation_queue
    (source, product_key, field_path, term_kind, locale, stable_key, source_text, source_hash, context_json, priority, state, requested_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    ON CONFLICT(source, product_key, field_path, locale, source_hash, term_kind) DO NOTHING`)
    .run(entry.source, entry.product_key ?? null, entry.field_path, entry.term_kind, LOCALE, entry.stable_key ?? null,
      entry.source_text, entry.source_hash, entry.context_json || '{}', entry.priority ?? 0, now());
  return inserted.changes > 0;
}

function saveDeterministicTerm(db, identity, translated) {
  const timestamp = now();
  db.prepare(`INSERT INTO translation_terms
    (source, term_kind, stable_key, locale, source_text, source_hash, context_json, translated_text, origin, review_status, reviewed_by, reviewed_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'approved', 'deterministic-rule', ?, ?, ?)
    ON CONFLICT(source, term_kind, stable_key, locale, source_hash) DO NOTHING`)
    .run(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_text, identity.source_hash,
      identity.context_json || '{}', translated, timestamp, timestamp, timestamp);
}

function enqueueTerm(db, identity, fieldPath, priority = 0) {
  const deterministic = deterministicRussian(identity.source_text);
  if (deterministic) {
    saveDeterministicTerm(db, identity, deterministic);
    return false;
  }
  // IDs, numeric quantities/units and obvious component codes are source data,
  // not natural-language controlled values.
  if (identity.term_kind === 'spec_value' && isProtectedValue(identity.source_text)) return false;
  if (hasApprovedTerm(db, identity)) return false;
  // The queue uniqueness includes field_path for diagnostics.  Reusable terms
  // must nevertheless have only one outstanding Azure request across all
  // product, search and category-tree entry points.
  if (hasQueuedTerm(db, identity)) return false;
  return enqueue(db, { ...identity, product_key: null, field_path: fieldPath, priority });
}

/** Queue one local DigiKey category using its stable category ID. */
export function enqueueDigiKeyCategoryTranslation(db, category, { fieldPath = 'catalog.category.name', priority = 50 } = {}) {
  if (!db || !TEXT(category?.name)) return false;
  return enqueueTerm(db, digiKeyCategoryIdentity(category), fieldPath, priority);
}

/**
 * Queue every locally-known catalog category once.  This intentionally reads
 * only catalog_categories; it never calls DigiKey or creates catalog data.
 */
export function bootstrapDigiKeyCategoryTranslations(db) {
  const categories = db.prepare('SELECT id, name FROM catalog_categories ORDER BY id ASC').all();
  let previouslyTranslated = 0;
  let cacheHits = 0;
  let queued = 0;
  let alreadyQueued = 0;
  const queueCheck = db.prepare(`SELECT 1 FROM translation_queue
    WHERE source = ? AND term_kind = 'category' AND stable_key = ? AND locale = ? AND source_hash = ?
      AND state IN ('pending', 'in_review') LIMIT 1`);

  for (const category of categories) {
    const identity = digiKeyCategoryIdentity(category);
    if (hasApprovedTerm(db, identity)) {
      previouslyTranslated += 1;
      cacheHits += 1;
      continue;
    }
    if (queueCheck.get(identity.source, identity.stable_key, LOCALE, identity.source_hash)) {
      alreadyQueued += 1;
      continue;
    }
    queued += Number(enqueueDigiKeyCategoryTranslation(db, category));
  }
  return { total: categories.length, previously_translated: previouslyTranslated, queued, cache_hits: cacheHits, already_queued: alreadyQueued };
}

function enqueueOverlay(db, productKey, fieldPath, sourceText, context = {}, priority = 0, { protectSource = true } = {}) {
  const source = TEXT(sourceText);
  const sourceHash = digestSource(source);
  if (!source || (protectSource && isProtectedValue(source)) || hasApprovedOverlay(db, productKey, fieldPath, sourceHash)) return false;
  return enqueue(db, {
    source: SOURCE, product_key: productKey, field_path: fieldPath, term_kind: 'product_overlay', locale: LOCALE,
    stable_key: null, source_text: source, source_hash: sourceHash, context_json: JSON.stringify(context), priority
  });
}

/** Queue absent DigiKey translations only. Never invokes Azure. */
export function enqueueDigiKeyProductTranslations(db, product) {
  if (!db || product?.source !== SOURCE) return { queued: 0 };
  const overlay = digiKeyProductOverlayIdentity(product);
  if (!overlay.product_key) return { queued: 0 };
  let queued = 0;
  if (product.category?.name) queued += Number(enqueueTerm(db, digiKeyCategoryIdentity(product.category), 'category.name', 50));
  for (const parameter of Array.isArray(product.technical_specs_meta) ? product.technical_specs_meta : []) {
    if (parameter?.name) queued += Number(enqueueTerm(db, digiKeyParameterIdentity(parameter), `technical_specs.${parameter.name}.label`, 30));
    if (parameter?.value && parameter?.value_id) queued += Number(enqueueTerm(db, digiKeyParameterValueIdentity(parameter), `technical_specs.${parameter.name}.value`, 20));
    if (parameter?.value && !parameter?.value_id) {
      queued += Number(enqueueOverlay(db, overlay.product_key, `technical_specs_meta.parameter:${parameter.parameter_id || digestSource(parameter.name)}.value`, parameter.value,
        { parameter_id: parameter.parameter_id || null, parameter_name: parameter.name || null }, 10));
    }
  }
  // Some historical DigiKey detail responses contain useful legacy fields but
  // omit Parameters[] entirely. Keep them product-scoped: without a real
  // ParameterId/ValueId they must never become reusable global terms.
  if (!Array.isArray(product.technical_specs_meta) || product.technical_specs_meta.length === 0) {
    for (const [name, value] of Object.entries(product.technical_specs || {})) {
      if (LEGACY_NON_TRANSLATABLE_SPEC_LABELS.has(name)) continue;
      const base = `technical_specs.legacy:${digestSource(name)}`;
      if (!deterministicRussian(name)) {
        queued += Number(enqueueOverlay(db, overlay.product_key, `${base}.label`, name, { kind: 'legacy_spec_label' }, 15));
      }
      if (deterministicRussian(value) || isProtectedValue(value)) continue;
      queued += Number(enqueueOverlay(db, overlay.product_key, `${base}.value`, value, { kind: 'legacy_spec_value', label: name }, 10));
    }
  }
  const protectedProduct = {
    manufacturer: product.manufacturer, mpn: product.mpn, raw_id: product.raw_id,
    product_url: product.product_url, datasheets: product.datasheets, other_names: product.other_names
  };
  queued += Number(enqueueOverlay(db, overlay.product_key, 'title', product.title, { kind: 'title', product: protectedProduct }, 100, { protectSource: false }));
  queued += Number(enqueueOverlay(db, overlay.product_key, 'description_short', product.description_short, { kind: 'description_short', product: protectedProduct }, 90, { protectSource: false }));
  queued += Number(enqueueOverlay(db, overlay.product_key, 'description', product.description, { kind: 'description', product: protectedProduct }, 90, { protectSource: false }));
  return { queued, product_key: overlay.product_key };
}

/** Queue missing reusable terms exposed by a DigiKey V4 search response. */
export function enqueueDigiKeySearchTranslationTerms(db, result) {
  if (!db || !result) return { queued: 0 };
  let queued = 0;
  const categories = result.categories || [];
  for (const item of categories) {
    if (item?.root?.name) queued += Number(enqueueTerm(db, digiKeyCategoryIdentity(item.root), 'search.category.root', 50));
    if (item?.category?.name) queued += Number(enqueueTerm(db, digiKeyCategoryIdentity(item.category), 'search.category', 50));
  }
  for (const parameter of result.facets?.parameters || []) {
    const base = { name: parameter.name, parameter_id: parameter.parameterId, parameter_type: parameter.type, category_id: parameter.category?.id };
    if (base.name) queued += Number(enqueueTerm(db, digiKeyParameterIdentity(base), 'search.facet.parameter.label', 30));
    if (parameter.category?.name) queued += Number(enqueueTerm(db, digiKeyCategoryIdentity({ id: parameter.category.id, name: parameter.category.name }), 'search.facet.parameter.category', 30));
    for (const value of parameter.values || []) {
      if (!value?.label) continue;
      const identity = digiKeyParameterValueIdentity({ ...base, value: value.label, value_id: value.id });
      queued += Number(enqueueTerm(db, identity, 'search.facet.parameter.value', 20));
    }
  }
  return { queued };
}

export function readApprovedTerm(db, identity) {
  return db.prepare(`SELECT translated_text FROM translation_terms
    WHERE source = ? AND term_kind = ? AND stable_key = ? AND locale = ? AND source_hash = ?
      AND review_status = 'approved'
    ORDER BY CASE origin WHEN 'manual' THEN 0 ELSE 1 END, updated_at DESC LIMIT 1`)
    .get(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash)?.translated_text || null;
}

/** Exact curated fallback only; partial/word-by-word catalog localization is excluded. */
export function curatedCategoryRussian(sourceText) {
  return curatedCategoryTranslations[TEXT(sourceText)] || null;
}

/**
 * Category-tree RU precedence: manually approved memory, approved Azure
 * memory, an exact curated fallback, then the original English name.
 */
export function readDigiKeyCategoryRussian(db, category) {
  const identity = digiKeyCategoryIdentity(category);
  const select = db.prepare(`SELECT translated_text FROM translation_terms
    WHERE source = ? AND term_kind = ? AND stable_key = ? AND locale = ? AND source_hash = ?
      AND review_status = 'approved' AND origin = ?
    ORDER BY updated_at DESC LIMIT 1`);
  const manual = select.get(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash, 'manual')?.translated_text;
  if (manual) return manual;
  const azure = select.get(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash, 'azure')?.translated_text;
  return azure || curatedCategoryRussian(identity.source_text) || identity.source_text;
}

export function readApprovedOverlay(db, productKey, fieldPath, sourceText) {
  return db.prepare(`SELECT translated_text FROM product_translation_overlay
    WHERE source = ? AND product_key = ? AND field_path = ? AND locale = ? AND source_hash = ?
      AND review_status = 'approved'
    ORDER BY CASE origin WHEN 'manual' THEN 0 ELSE 1 END, updated_at DESC LIMIT 1`)
    .get(SOURCE, productKey, fieldPath, LOCALE, digestSource(sourceText))?.translated_text || null;
}

export function pendingTranslationQueue(db, { limit = 10, maxAttempts = 3 } = {}) {
  return db.prepare(`SELECT * FROM translation_queue
    WHERE state = 'pending' AND attempt_count < ? AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
    ORDER BY priority DESC, requested_at ASC LIMIT ?`).all(maxAttempts, now(), limit);
}

export function saveAzureTranslation(db, row, translatedText) {
  const timestamp = now();
  if (row.term_kind === 'product_overlay') {
    db.prepare(`INSERT INTO product_translation_overlay
      (source, product_key, field_path, locale, source_text, source_hash, translated_text, origin, review_status, reviewed_by, reviewed_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'azure', 'approved', 'azure-worker', ?, ?, ?)
      ON CONFLICT(source, product_key, field_path, locale, source_hash) DO UPDATE SET
        translated_text = excluded.translated_text, origin = excluded.origin, review_status = excluded.review_status,
        reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, updated_at = excluded.updated_at
      WHERE product_translation_overlay.origin <> 'manual' AND product_translation_overlay.review_status <> 'approved'`)
      .run(row.source, row.product_key, row.field_path, row.locale, row.source_text, row.source_hash, translatedText, timestamp, timestamp, timestamp);
  } else {
    db.prepare(`INSERT INTO translation_terms
      (source, term_kind, stable_key, locale, source_text, source_hash, context_json, translated_text, origin, review_status, reviewed_by, reviewed_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'azure', 'approved', 'azure-worker', ?, ?, ?)
      ON CONFLICT(source, term_kind, stable_key, locale, source_hash) DO UPDATE SET
        translated_text = excluded.translated_text, origin = excluded.origin, review_status = excluded.review_status,
        reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, updated_at = excluded.updated_at
      WHERE translation_terms.origin <> 'manual' AND translation_terms.review_status <> 'approved'`)
      .run(row.source, row.term_kind, row.stable_key, row.locale, row.source_text, row.source_hash, row.context_json || '{}', translatedText, timestamp, timestamp, timestamp);
  }
  db.prepare(`UPDATE translation_queue SET state = 'resolved', resolved_at = ?, resolution_note = 'azure', last_error = NULL WHERE id = ?`).run(timestamp, row.id);
}

export function resolveQueueFromCache(db, row) {
  const found = row.term_kind === 'product_overlay'
    ? readApprovedOverlay(db, row.product_key, row.field_path, row.source_text)
    : readApprovedTerm(db, { source: row.source, term_kind: row.term_kind, stable_key: row.stable_key, source_hash: row.source_hash });
  if (!found) return false;
  db.prepare(`UPDATE translation_queue SET state = 'resolved', resolved_at = ?, resolution_note = 'cache' WHERE id = ?`).run(now(), row.id);
  return true;
}

export function deferOrRejectQueueRow(db, row, message, { transient = false, maxAttempts = 3 } = {}) {
  const attempts = Number(row.attempt_count || 0) + 1;
  const boundedError = TEXT(message).slice(0, 500) || 'translation failed';
  if (transient && attempts < maxAttempts) {
    db.prepare(`UPDATE translation_queue SET attempt_count = ?, next_attempt_at = ?, last_error = ? WHERE id = ?`)
      .run(attempts, now() + (1000 * 60 * (2 ** (attempts - 1))), boundedError, row.id);
  } else {
    db.prepare(`UPDATE translation_queue SET state = 'rejected', resolved_at = ?, attempt_count = ?, last_error = ?, resolution_note = 'review_required' WHERE id = ?`)
      .run(now(), attempts, boundedError, row.id);
  }
}

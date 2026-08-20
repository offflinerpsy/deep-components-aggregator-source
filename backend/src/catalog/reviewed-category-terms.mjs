import { readFileSync } from 'node:fs';

import { digiKeyCategoryIdentity } from './translation-identity.mjs';

const reviewUrl = new URL('../../scripts/reviewed-category-terms.v1.json', import.meta.url);
const review = JSON.parse(readFileSync(reviewUrl, 'utf8'));

const LOCALE = 'ru';
const REVIEW_ID = String(review.review_id || 'catalog-ru-terminology-v1').trim();
const REVIEWER = String(review.reviewed_by || 'catalog-ru-terminology-v1').trim();
const TEXT = (value) => String(value ?? '').trim();
const MANAGED_REVIEWERS = new Set([REVIEWER, 'category-fallbacks', 'deterministic-rule']);

export const REVIEWED_CATEGORY_TERMS = Object.freeze({ ...(review.exact || {}) });
export const REVIEWED_CATEGORY_TERMS_BY_CATEGORY = Object.freeze({ ...(review.by_category || {}) });
export const REVIEWED_CATEGORY_TERMS_META = Object.freeze({
  schema_version: review.schema_version,
  review_id: REVIEW_ID,
  reviewed_at: review.reviewed_at,
  reviewed_by: REVIEWER,
  policy: review.policy,
  sources: review.sources
});

/**
 * Promote the reviewed Russian category glossary into translation_terms.
 *
 * Exact category IDs and source hashes remain authoritative. Existing owner
 * manual/approved terms are never overwritten; this managed review may replace
 * Azure output and older managed fallbacks. Matching pending queue rows are
 * resolved without another Azure request.
 */
export function applyReviewedDigiKeyCategoryTerms(db) {
  if (!db) throw new TypeError('Database handle is required');

  const categoriesByName = new Map();
  for (const row of db.prepare('SELECT id, name FROM catalog_categories ORDER BY id ASC').all()) {
    const sourceName = TEXT(row.name);
    if (!sourceName) continue;
    const rows = categoriesByName.get(sourceName) || [];
    rows.push(row);
    categoriesByName.set(sourceName, rows);
  }

  const selectTerm = db.prepare(`SELECT id, translated_text, origin, review_status, reviewed_by
    FROM translation_terms
    WHERE source = ? AND term_kind = ? AND stable_key = ? AND locale = ? AND source_hash = ?
    LIMIT 1`);
  const insertTerm = db.prepare(`INSERT INTO translation_terms
    (source, term_kind, stable_key, locale, source_text, source_hash, context_json,
      translated_text, glossary_version, origin, review_status, reviewed_by,
      reviewed_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'approved', ?, ?, ?, ?)`);
  const updateTerm = db.prepare(`UPDATE translation_terms SET
      source_text = ?, source_hash = ?, context_json = ?, translated_text = ?,
      glossary_version = ?, origin = 'manual', review_status = 'approved',
      reviewed_by = ?, reviewed_at = ?, updated_at = ?
    WHERE id = ?`);
  const resolveQueue = db.prepare(`UPDATE translation_queue SET
      state = 'resolved', resolved_at = ?, resolution_note = ?, last_error = NULL
    WHERE source = ? AND term_kind = ? AND stable_key = ? AND locale = ?
      AND source_hash = ? AND state IN ('pending', 'in_review')`);

  const stats = {
    review_id: REVIEW_ID,
    reviewed_source_names: Object.keys(REVIEWED_CATEGORY_TERMS).length,
    reviewed_category_overrides: Object.keys(REVIEWED_CATEGORY_TERMS_BY_CATEGORY).length,
    matched_source_names: 0,
    matched_category_rows: 0,
    inserted: 0,
    updated: 0,
    unchanged: 0,
    manual_preserved: 0,
    queue_resolved: 0,
    missing_source_names: []
  };

  const apply = db.transaction(() => {
    const timestamp = Date.now();
    const applyOne = (category, translatedTextRaw) => {
      const translatedText = TEXT(translatedTextRaw);
      if (!translatedText) throw new Error(`Reviewed category label is empty for category:${category.id}`);
      stats.matched_category_rows += 1;
      const identity = digiKeyCategoryIdentity(category);
      const existing = selectTerm.get(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash);
      const existingReviewer = TEXT(existing?.reviewed_by);
      const isApprovedManual = existing?.origin === 'manual' && existing?.review_status === 'approved';
      const isUnmanagedManual = isApprovedManual && !MANAGED_REVIEWERS.has(existingReviewer);
      let resolutionReviewer = REVIEWER;
      if (isApprovedManual && TEXT(existing.translated_text) === translatedText) {
        resolutionReviewer = existingReviewer || 'existing-manual';
        stats.unchanged += 1;
      } else if (isUnmanagedManual) {
        resolutionReviewer = existingReviewer || 'owner';
        stats.manual_preserved += 1;
      } else if (existing) {
        updateTerm.run(identity.source_text, identity.source_hash, identity.context_json || '{}', translatedText, REVIEW_ID, REVIEWER, timestamp, timestamp, existing.id);
        stats.updated += 1;
      } else {
        insertTerm.run(identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_text, identity.source_hash, identity.context_json || '{}', translatedText, REVIEW_ID, REVIEWER, timestamp, timestamp, timestamp);
        stats.inserted += 1;
      }
      const resolution = resolveQueue.run(timestamp, `manual:${resolutionReviewer}`, identity.source, identity.term_kind, identity.stable_key, LOCALE, identity.source_hash);
      stats.queue_resolved += resolution.changes;
    };
    const overrides = REVIEWED_CATEGORY_TERMS_BY_CATEGORY;
    for (const [sourceName, translatedTextRaw] of Object.entries(REVIEWED_CATEGORY_TERMS)) {
      const categories = categoriesByName.get(TEXT(sourceName)) || [];
      if (!categories.length) {
        stats.missing_source_names.push(sourceName);
        continue;
      }
      stats.matched_source_names += 1;

      for (const category of categories) {
        if (!Object.hasOwn(overrides, `category:${category.id}`)) applyOne(category, translatedTextRaw);
      }
    }
    for (const [stableKey, override] of Object.entries(overrides)) {
      const id = Number.parseInt(String(stableKey).replace(/^category:/, ''), 10);
      const category = db.prepare('SELECT id, name FROM catalog_categories WHERE id = ?').get(id);
      if (!category) {
        stats.missing_source_names.push(stableKey);
        continue;
      }
      if (TEXT(override?.source_en) && TEXT(override.source_en) !== TEXT(category.name)) {
        throw new Error(`Reviewed category override source mismatch for ${stableKey}`);
      }
      applyOne(category, override?.ru);
    }
  });

  apply();
  stats.missing_source_names.sort((left, right) => left.localeCompare(right, 'en'));
  return stats;
}

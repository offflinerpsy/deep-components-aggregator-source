import { readFileSync } from 'node:fs';

import { digiKeyCategoryIdentity } from './translation-identity.mjs';

const readJson = (relativePath) => JSON.parse(
  readFileSync(new URL(relativePath, import.meta.url), 'utf8')
);

const baseReview = readJson('../../scripts/reviewed-category-terms.v1.json');
const correctionsAM = readJson('../../scripts/reviewed-category-corrections.v2.a-m.json');
const correctionsNZ = readJson('../../scripts/reviewed-category-corrections.v2.n-z.json');
const correctionsSupplemental = readJson('../../scripts/reviewed-category-corrections.v2.supplemental.json');

const LOCALE = 'ru';
const REVIEW_ID = 'CATALOG-RU-TERMINOLOGY-CORRECTIONS-V2-20260817';
const REVIEWER = 'catalog-ru-terminology-v2';
const TEXT = (value) => String(value ?? '').trim();
const MANAGED_REVIEWERS = new Set([
  REVIEWER,
  TEXT(baseReview.reviewed_by),
  'category-fallbacks',
  'deterministic-rule'
]);
const CONTEXT_OVERRIDES = new Set(Object.keys(baseReview.by_category || {}));

export const REVIEWED_CATEGORY_CORRECTIONS = Object.freeze({
  ...correctionsAM,
  ...correctionsNZ,
  ...correctionsSupplemental
});

export const REVIEWED_CATEGORY_CORRECTIONS_META = Object.freeze({
  schema_version: 2,
  review_id: REVIEW_ID,
  reviewed_at: '2026-08-17',
  reviewed_by: REVIEWER,
  correction_count: Object.keys(REVIEWED_CATEGORY_CORRECTIONS).length
});

/**
 * Apply exact v2 corrections after the complete v1 glossary.
 *
 * This is a data-only repair layer. It replaces Azure output and v1-managed
 * manual terms, preserves owner-created manual terms, skips category-ID
 * overrides whose meaning depends on their branch, and resolves matching queue
 * rows without another Azure request.
 */
export function applyReviewedDigiKeyCategoryCorrections(db) {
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
    corrections: Object.keys(REVIEWED_CATEGORY_CORRECTIONS).length,
    matched_source_names: 0,
    matched_category_rows: 0,
    inserted: 0,
    updated: 0,
    unchanged: 0,
    owner_manual_preserved: 0,
    context_overrides_preserved: 0,
    queue_resolved: 0,
    missing_source_names: []
  };

  const apply = db.transaction(() => {
    const timestamp = Date.now();

    for (const [sourceNameRaw, translatedTextRaw] of Object.entries(REVIEWED_CATEGORY_CORRECTIONS)) {
      const sourceName = TEXT(sourceNameRaw);
      const translatedText = TEXT(translatedTextRaw);
      if (!sourceName || !translatedText) throw new Error(`Invalid reviewed correction: ${sourceNameRaw}`);

      const categories = categoriesByName.get(sourceName) || [];
      if (!categories.length) {
        stats.missing_source_names.push(sourceName);
        continue;
      }
      stats.matched_source_names += 1;

      for (const category of categories) {
        const identity = digiKeyCategoryIdentity(category);
        if (CONTEXT_OVERRIDES.has(identity.stable_key)) {
          stats.context_overrides_preserved += 1;
          continue;
        }

        stats.matched_category_rows += 1;
        const existing = selectTerm.get(
          identity.source,
          identity.term_kind,
          identity.stable_key,
          LOCALE,
          identity.source_hash
        );
        const existingReviewer = TEXT(existing?.reviewed_by);
        const approvedManual = existing?.origin === 'manual' && existing?.review_status === 'approved';
        const ownerManual = approvedManual && !MANAGED_REVIEWERS.has(existingReviewer);
        let resolutionReviewer = REVIEWER;

        if (approvedManual && TEXT(existing.translated_text) === translatedText) {
          resolutionReviewer = existingReviewer || REVIEWER;
          stats.unchanged += 1;
        } else if (ownerManual) {
          resolutionReviewer = existingReviewer || 'owner';
          stats.owner_manual_preserved += 1;
        } else if (existing) {
          updateTerm.run(
            identity.source_text,
            identity.source_hash,
            identity.context_json || '{}',
            translatedText,
            REVIEW_ID,
            REVIEWER,
            timestamp,
            timestamp,
            existing.id
          );
          stats.updated += 1;
        } else {
          insertTerm.run(
            identity.source,
            identity.term_kind,
            identity.stable_key,
            LOCALE,
            identity.source_text,
            identity.source_hash,
            identity.context_json || '{}',
            translatedText,
            REVIEW_ID,
            REVIEWER,
            timestamp,
            timestamp,
            timestamp
          );
          stats.inserted += 1;
        }

        const resolution = resolveQueue.run(
          timestamp,
          `manual:${resolutionReviewer}`,
          identity.source,
          identity.term_kind,
          identity.stable_key,
          LOCALE,
          identity.source_hash
        );
        stats.queue_resolved += resolution.changes;
      }
    }
  });

  apply();
  stats.missing_source_names.sort((left, right) => left.localeCompare(right, 'en'));
  return stats;
}

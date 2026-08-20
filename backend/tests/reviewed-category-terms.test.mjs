import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';

import {
  applyReviewedDigiKeyCategoryTerms,
  REVIEWED_CATEGORY_TERMS,
  REVIEWED_CATEGORY_TERMS_BY_CATEGORY
} from '../src/catalog/reviewed-category-terms.mjs';
import { digiKeyCategoryIdentity } from '../src/catalog/translation-identity.mjs';
import { ensureTranslationSchema } from '../src/db/translation-schema.mjs';

function createDb(categories) {
  const db = new Database(':memory:');
  ensureTranslationSchema(db);
  db.exec('CREATE TABLE catalog_categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO catalog_categories (id, name) VALUES (?, ?)');
  for (const category of categories) insert.run(category.id, category.name);
  return db;
}

function insertTerm(db, identity, translatedText, { origin, reviewStatus = 'approved', reviewedBy } = {}) {
  const timestamp = Date.now();
  db.prepare(`INSERT INTO translation_terms
    (source, term_kind, stable_key, locale, source_text, source_hash, context_json,
      translated_text, glossary_version, origin, review_status, reviewed_by,
      reviewed_at, created_at, updated_at)
    VALUES (?, ?, ?, 'ru', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`)
    .run(
      identity.source,
      identity.term_kind,
      identity.stable_key,
      identity.source_text,
      identity.source_hash,
      identity.context_json || '{}',
      translatedText,
      origin,
      reviewStatus,
      reviewedBy,
      timestamp,
      timestamp,
      timestamp
    );
}

function insertPendingQueueRow(db, identity) {
  db.prepare(`INSERT INTO translation_queue
    (source, product_key, field_path, term_kind, locale, stable_key, source_text,
      source_hash, context_json, priority, state, requested_at)
    VALUES (?, NULL, 'catalog.category.name', ?, 'ru', ?, ?, ?, ?, 50, 'pending', ?)`)
    .run(
      identity.source,
      identity.term_kind,
      identity.stable_key,
      identity.source_text,
      identity.source_hash,
      identity.context_json || '{}',
      Date.now()
    );
}

test('reviewed glossary covers the complete production taxonomy vocabulary with valid exact overrides', () => {
  const entries = Object.entries(REVIEWED_CATEGORY_TERMS);
  assert.ok(entries.length >= 1100, 'full production vocabulary must remain covered');
  assert.ok(entries.every(([source, translated]) => source.trim() && translated.trim()));
  assert.ok(Object.entries(REVIEWED_CATEGORY_TERMS_BY_CATEGORY).every(([stableKey, override]) =>
    /^category:\d+$/.test(stableKey) && override?.source_en?.trim() && override?.ru?.trim()
  ));
});

test('reviewed term replaces Azure output and resolves the matching queue row', () => {
  const sourceName = 'Anti-Static, ESD, Clean Room Products';
  const db = createDb([{ id: 1, name: sourceName }]);
  try {
    const identity = digiKeyCategoryIdentity({ id: 1, name: sourceName });
    insertTerm(db, identity, 'Антистатика и чистые комнаты', { origin: 'azure', reviewedBy: 'azure-worker' });
    insertPendingQueueRow(db, identity);

    const result = applyReviewedDigiKeyCategoryTerms(db);
    const stored = db.prepare(`SELECT translated_text, origin, review_status, reviewed_by
      FROM translation_terms WHERE stable_key = ?`).get(identity.stable_key);
    const queue = db.prepare('SELECT state, resolution_note FROM translation_queue WHERE stable_key = ?').get(identity.stable_key);

    assert.equal(stored.translated_text, 'Антистатическая защита (ESD) и чистые помещения');
    assert.equal(stored.origin, 'manual');
    assert.equal(stored.review_status, 'approved');
    assert.equal(stored.reviewed_by, 'catalog-ru-terminology-v1');
    assert.equal(queue.state, 'resolved');
    assert.equal(queue.resolution_note, 'manual:catalog-ru-terminology-v1');
    assert.equal(result.updated, 1);
    assert.equal(result.queue_resolved, 1);
  } finally {
    db.close();
  }
});

test('an existing owner manual/approved term is preserved', () => {
  const sourceName = 'Cables, Wires - Management';
  const db = createDb([{ id: 2, name: sourceName }]);
  try {
    const identity = digiKeyCategoryIdentity({ id: 2, name: sourceName });
    insertTerm(db, identity, 'Кабельные трассы и аксессуары', { origin: 'manual', reviewedBy: 'owner' });
    insertPendingQueueRow(db, identity);

    const result = applyReviewedDigiKeyCategoryTerms(db);
    const stored = db.prepare(`SELECT translated_text, origin, reviewed_by
      FROM translation_terms WHERE stable_key = ?`).get(identity.stable_key);
    const queue = db.prepare('SELECT state, resolution_note FROM translation_queue WHERE stable_key = ?').get(identity.stable_key);

    assert.equal(stored.translated_text, 'Кабельные трассы и аксессуары');
    assert.equal(stored.origin, 'manual');
    assert.equal(stored.reviewed_by, 'owner');
    assert.equal(queue.state, 'resolved');
    assert.equal(queue.resolution_note, 'manual:owner');
    assert.equal(result.manual_preserved, 1);
    assert.equal(result.queue_resolved, 1);
  } finally {
    db.close();
  }
});

test('duplicate source names receive independent category-ID terms and reruns are idempotent', () => {
  const sourceName = 'Accessories';
  const db = createDb([
    { id: 10, name: sourceName },
    { id: 11, name: sourceName }
  ]);
  try {
    assert.equal(REVIEWED_CATEGORY_TERMS[sourceName], 'Аксессуары');

    const first = applyReviewedDigiKeyCategoryTerms(db);
    const second = applyReviewedDigiKeyCategoryTerms(db);
    const stored = db.prepare(`SELECT stable_key, translated_text, origin
      FROM translation_terms WHERE source_text = ? ORDER BY stable_key ASC`).all(sourceName);

    assert.deepEqual(stored.map((row) => row.stable_key), ['category:10', 'category:11']);
    assert.ok(stored.every((row) => row.translated_text === 'Аксессуары' && row.origin === 'manual'));
    assert.equal(first.inserted, 2);
    assert.equal(first.matched_category_rows, 2);
    assert.equal(second.inserted, 0);
    assert.equal(second.updated, 0);
    assert.equal(second.unchanged, 2);
  } finally {
    db.close();
  }
});

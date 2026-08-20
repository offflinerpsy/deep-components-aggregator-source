import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import express from 'express';
import request from 'supertest';

import { createCatalogHandlers } from '../api/catalog.mjs';
import { digestSource, digiKeyCategoryIdentity } from '../src/catalog/translation-identity.mjs';
import { bootstrapDigiKeyCategoryTranslations } from '../src/catalog/translation-store.mjs';
import { ensureTranslationSchema } from '../src/db/translation-schema.mjs';

function fixture() {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE catalog_categories (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_ru TEXT, slug TEXT NOT NULL,
    parent_id INTEGER, path TEXT, is_root INTEGER, is_leaf INTEGER, icon_url TEXT
  )`);
  ensureTranslationSchema(db);
  return db;
}

test('RU category route ignores stale catalog_categories.name_ru and prefers approved translation memory', async () => {
  const db = fixture();
  db.prepare(`INSERT INTO catalog_categories VALUES (1, 'Clean Room Supplies', 'BAD OLD VALUE', 'clean-room', NULL, '/clean-room', 1, 1, NULL)`).run();
  const identity = digiKeyCategoryIdentity({ id: 1, name: 'Clean Room Supplies' });
  db.prepare(`INSERT INTO translation_terms
    (source, term_kind, stable_key, locale, source_text, source_hash, context_json, translated_text, origin, review_status, created_at, updated_at)
    VALUES (?, ?, ?, 'ru', ?, ?, '{}', ?, 'manual', 'approved', 1, 1)`)
    .run(identity.source, identity.term_kind, identity.stable_key, identity.source_text, identity.source_hash, 'Материалы для чистых помещений');
  const app = express();
  const handlers = createCatalogHandlers({ openDb: () => db, closeDb: false });
  app.get('/api/catalog/categories', handlers.listRootCategories);
  const ru = await request(app).get('/api/catalog/categories?locale=ru').expect(200);
  assert.equal(ru.body.categories[0].name, 'Материалы для чистых помещений');
  assert.equal(ru.body.categories[0].source_name, 'Clean Room Supplies');
  const en = await request(app).get('/api/catalog/categories').expect(200);
  assert.equal(en.body.categories[0].name, 'Clean Room Supplies');
  assert.equal(en.body.categories[0].source_name, undefined);
  db.close();
});

test('category bootstrap is idempotent and queues only absent stable category identities', () => {
  const db = fixture();
  db.prepare(`INSERT INTO catalog_categories VALUES
    (7, 'Capacitors', 'bad', 'capacitors', NULL, '/capacitors', 1, 0, NULL),
    (8, 'Clean Room Supplies', 'also bad', 'clean-room', 7, '/capacitors/clean-room', 0, 1, NULL)`).run();
  const approved = digiKeyCategoryIdentity({ id: 7, name: 'Capacitors' });
  db.prepare(`INSERT INTO translation_terms
    (source, term_kind, stable_key, locale, source_text, source_hash, context_json, translated_text, origin, review_status, created_at, updated_at)
    VALUES (?, ?, ?, 'ru', ?, ?, '{}', ?, 'manual', 'approved', 1, 1)`)
    .run(approved.source, approved.term_kind, approved.stable_key, approved.source_text, approved.source_hash, 'Конденсаторы');
  const first = bootstrapDigiKeyCategoryTranslations(db);
  assert.deepEqual(first, { total: 2, previously_translated: 1, queued: 1, cache_hits: 1, already_queued: 0 });
  const queued = db.prepare(`SELECT source, term_kind, stable_key, source_text, source_hash FROM translation_queue`).get();
  assert.deepEqual(queued, {
    source: 'digikey', term_kind: 'category', stable_key: 'category:8', source_text: 'Clean Room Supplies', source_hash: digestSource('Clean Room Supplies')
  });
  assert.deepEqual(bootstrapDigiKeyCategoryTranslations(db), { total: 2, previously_translated: 1, queued: 0, cache_hits: 1, already_queued: 1 });
  db.close();
});

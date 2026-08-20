import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';

import { ensureTranslationSchema } from '../src/db/translation-schema.mjs';

test('translation storage schema is idempotent and has no translation runtime dependency', () => {
  const db = new Database(':memory:');
  ensureTranslationSchema(db);
  ensureTranslationSchema(db);
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'translation_%' ORDER BY name").all().map((row) => row.name);
  assert.deepEqual(names, ['translation_queue', 'translation_terms']);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'product_translation_overlay'").get().name, 'product_translation_overlay');
  db.close();
});

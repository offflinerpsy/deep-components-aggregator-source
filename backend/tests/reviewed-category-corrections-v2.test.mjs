import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';

import {
  applyReviewedDigiKeyCategoryCorrections,
  REVIEWED_CATEGORY_CORRECTIONS
} from '../src/catalog/reviewed-category-corrections.mjs';
import { applyReviewedDigiKeyCategoryTerms } from '../src/catalog/reviewed-category-terms.mjs';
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

function insertManualTerm(db, category, translatedText, reviewedBy = 'owner') {
  const identity = digiKeyCategoryIdentity(category);
  const timestamp = Date.now();
  db.prepare(`INSERT INTO translation_terms
    (source, term_kind, stable_key, locale, source_text, source_hash, context_json,
      translated_text, origin, review_status, reviewed_by, reviewed_at, created_at, updated_at)
    VALUES (?, ?, ?, 'ru', ?, ?, ?, ?, 'manual', 'approved', ?, ?, ?, ?)`)
    .run(
      identity.source,
      identity.term_kind,
      identity.stable_key,
      identity.source_text,
      identity.source_hash,
      identity.context_json || '{}',
      translatedText,
      reviewedBy,
      timestamp,
      timestamp,
      timestamp
    );
}

test('v2 correction corpus is bounded, exact and excludes known machine-garbage output', () => {
  const entries = Object.entries(REVIEWED_CATEGORY_CORRECTIONS);
  assert.ok(entries.length >= 400);
  assert.ok(entries.every(([source, translated]) => source.trim() && translated.trim()));

  const expected = {
    'Audio Transformers': 'Трансформаторы звуковой частоты',
    'Common Mode Chokes': 'Синфазные дроссели',
    'Flip Flops': 'Триггеры',
    'Function Generators': 'Генераторы сигналов',
    'Gate Drivers': 'Драйверы затворов',
    'Din Rail, Channel': 'Клеммные блоки для DIN-рейки',
    'Evaluation Boards': 'Отладочные платы',
    Nuts: 'Гайки',
    'SAW Filters': 'ПАВ-фильтры (SAW)',
    Supervisors: 'Супервизоры питания',
    'Test Leads': 'Измерительные провода',
    'Time Delay Relays': 'Реле времени',
    'Turret Connectors': 'Турельные контакты',
    Zener: 'Стабилитроны'
  };
  for (const [source, translated] of Object.entries(expected)) {
    assert.equal(REVIEWED_CATEGORY_CORRECTIONS[source], translated);
  }

  const forbidden = [
    'Шлёпанцы',
    'Водители ворот',
    'Ла-Манш',
    'Оценочные советы',
    'Орехи',
    'Обычные дроссели',
    'Руководители испытаний',
    'Торсион-Спрингс',
    'Разъёмы башен',
    'Ретрансляторы с задержкой времени'
  ];
  const values = entries.map(([, value]) => value);
  for (const phrase of forbidden) {
    assert.ok(!values.some((value) => value.includes(phrase)), `forbidden machine translation remains: ${phrase}`);
  }
});

test('v2 replaces v1-managed translations and reruns idempotently', () => {
  const categories = [
    { id: 10001, name: 'Flip Flops' },
    { id: 10002, name: 'Gate Drivers' },
    { id: 10003, name: 'Nuts' },
    { id: 10004, name: 'Test Leads' },
    { id: 10005, name: 'Time Delay Relays' },
    { id: 10006, name: 'Turret Connectors' }
  ];
  const db = createDb(categories);
  try {
    applyReviewedDigiKeyCategoryTerms(db);
    const first = applyReviewedDigiKeyCategoryCorrections(db);
    const second = applyReviewedDigiKeyCategoryCorrections(db);

    for (const category of categories) {
      const identity = digiKeyCategoryIdentity(category);
      const stored = db.prepare(`SELECT translated_text, origin, review_status, reviewed_by, glossary_version
        FROM translation_terms WHERE stable_key = ? AND source_hash = ?`)
        .get(identity.stable_key, identity.source_hash);
      assert.equal(stored.translated_text, REVIEWED_CATEGORY_CORRECTIONS[category.name]);
      assert.equal(stored.origin, 'manual');
      assert.equal(stored.review_status, 'approved');
      assert.equal(stored.reviewed_by, 'catalog-ru-terminology-v2');
      assert.equal(stored.glossary_version, 'CATALOG-RU-TERMINOLOGY-CORRECTIONS-V2-20260817');
    }

    assert.equal(first.updated, categories.length);
    assert.equal(second.updated, 0);
    assert.equal(second.unchanged, categories.length);
  } finally {
    db.close();
  }
});

test('owner manual terms and context-specific category-ID overrides are preserved', () => {
  const ownerCategory = { id: 10020, name: 'Flip Flops' };
  const contextualCategory = { id: 513, name: 'Thermocouples, Temperature Probes' };
  const db = createDb([ownerCategory, contextualCategory]);
  try {
    insertManualTerm(db, ownerCategory, 'Триггерные схемы', 'owner');
    applyReviewedDigiKeyCategoryTerms(db);

    const contextualIdentity = digiKeyCategoryIdentity(contextualCategory);
    const contextualBefore = db.prepare(`SELECT translated_text FROM translation_terms
      WHERE stable_key = ? AND source_hash = ?`)
      .get(contextualIdentity.stable_key, contextualIdentity.source_hash)?.translated_text;

    const result = applyReviewedDigiKeyCategoryCorrections(db);

    const ownerIdentity = digiKeyCategoryIdentity(ownerCategory);
    const ownerStored = db.prepare(`SELECT translated_text, reviewed_by FROM translation_terms
      WHERE stable_key = ? AND source_hash = ?`)
      .get(ownerIdentity.stable_key, ownerIdentity.source_hash);
    const contextualAfter = db.prepare(`SELECT translated_text, reviewed_by FROM translation_terms
      WHERE stable_key = ? AND source_hash = ?`)
      .get(contextualIdentity.stable_key, contextualIdentity.source_hash);

    assert.equal(ownerStored.translated_text, 'Триггерные схемы');
    assert.equal(ownerStored.reviewed_by, 'owner');
    assert.equal(result.owner_manual_preserved, 1);

    assert.equal(contextualBefore, 'Термопары и датчики температуры');
    assert.equal(contextualAfter.translated_text, contextualBefore);
    assert.equal(contextualAfter.reviewed_by, 'catalog-ru-terminology-v1');
    assert.equal(result.context_overrides_preserved, 1);
  } finally {
    db.close();
  }
});

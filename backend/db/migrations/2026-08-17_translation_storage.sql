-- Translation storage only. No translation API, worker, or public runtime read/write is introduced here.
-- Applied idempotently at startup by src/db/translation-schema.mjs.

CREATE TABLE IF NOT EXISTS translation_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  term_kind TEXT NOT NULL CHECK (term_kind IN ('spec_label', 'spec_value', 'category', 'status', 'packaging', 'field_label')),
  stable_key TEXT NOT NULL,
  locale TEXT NOT NULL,
  source_text TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  context_json TEXT NOT NULL DEFAULT '{}',
  translated_text TEXT NOT NULL,
  glossary_version TEXT,
  origin TEXT NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'import', 'azure', 'machine_draft')),
  review_status TEXT NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft', 'approved', 'rejected', 'superseded')),
  reviewed_by TEXT,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(source, term_kind, stable_key, locale, source_hash)
);
CREATE INDEX IF NOT EXISTS idx_translation_terms_lookup ON translation_terms(source, term_kind, stable_key, locale, review_status);

CREATE TABLE IF NOT EXISTS product_translation_overlay (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  product_key TEXT NOT NULL,
  field_path TEXT NOT NULL,
  locale TEXT NOT NULL,
  source_text TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  translated_text TEXT NOT NULL,
  glossary_version TEXT,
  origin TEXT NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual', 'import', 'azure', 'machine_draft')),
  review_status TEXT NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft', 'approved', 'rejected', 'superseded')),
  reviewed_by TEXT,
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(source, product_key, field_path, locale, source_hash)
);
CREATE INDEX IF NOT EXISTS idx_product_translation_overlay_lookup ON product_translation_overlay(source, product_key, field_path, locale, review_status);

CREATE TABLE IF NOT EXISTS translation_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  product_key TEXT,
  field_path TEXT NOT NULL,
  term_kind TEXT NOT NULL,
  locale TEXT NOT NULL,
  stable_key TEXT,
  source_text TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  context_json TEXT NOT NULL DEFAULT '{}',
  priority INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'in_review', 'resolved', 'rejected')),
  requested_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolution_note TEXT,
  UNIQUE(source, product_key, field_path, locale, source_hash, term_kind)
);
CREATE INDEX IF NOT EXISTS idx_translation_queue_pending ON translation_queue(state, priority DESC, requested_at ASC);

-- Existing databases receive these columns idempotently from ensureTranslationSchema().

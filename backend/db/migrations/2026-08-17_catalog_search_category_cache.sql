CREATE TABLE IF NOT EXISTS catalog_search_category_cache (
  cache_key TEXT PRIMARY KEY,
  categories_json TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_search_category_cache_expiry
  ON catalog_search_category_cache(expires_at);

export function ensureSearchCategoryCacheSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS catalog_search_category_cache (
      cache_key TEXT PRIMARY KEY,
      categories_json TEXT NOT NULL,
      metadata_json TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_catalog_search_category_cache_expiry
      ON catalog_search_category_cache(expires_at);
    CREATE TABLE IF NOT EXISTS catalog_search_category_jobs (
      cache_key TEXT PRIMARY KEY, state TEXT NOT NULL, next_offset INTEGER NOT NULL DEFAULT 0,
      scanned_products INTEGER NOT NULL DEFAULT 0, total_products INTEGER NOT NULL DEFAULT 0,
      seen_json TEXT NOT NULL DEFAULT '[]', lease_until INTEGER NOT NULL DEFAULT 0,
      lease_token TEXT,
      attempts INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0,
      last_error TEXT, updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS catalog_search_category_budget (
      bucket TEXT PRIMARY KEY, day TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
      recent_json TEXT NOT NULL DEFAULT '[]', updated_at INTEGER NOT NULL
    );
  `);
  const jobColumns = new Set(db.prepare('PRAGMA table_info(catalog_search_category_jobs)').all().map((column) => column.name));
  if (!jobColumns.has('attempts')) db.exec('ALTER TABLE catalog_search_category_jobs ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0');
  if (!jobColumns.has('retry_at')) db.exec('ALTER TABLE catalog_search_category_jobs ADD COLUMN retry_at INTEGER NOT NULL DEFAULT 0');
  if (!jobColumns.has('lease_token')) db.exec('ALTER TABLE catalog_search_category_jobs ADD COLUMN lease_token TEXT');
}

export function createSearchCategoryCache(db) {
  ensureSearchCategoryCacheSchema(db);
  const read = db.prepare(`
    SELECT categories_json, metadata_json, expires_at, updated_at
    FROM catalog_search_category_cache
    WHERE cache_key = ?
  `);
  const write = db.prepare(`
    INSERT INTO catalog_search_category_cache(cache_key, categories_json, metadata_json, expires_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      categories_json = excluded.categories_json,
      metadata_json = excluded.metadata_json,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at
  `);
  const getJob = db.prepare('SELECT * FROM catalog_search_category_jobs WHERE cache_key = ?');
  const saveJob = db.prepare(`INSERT INTO catalog_search_category_jobs(cache_key,state,next_offset,scanned_products,total_products,seen_json,lease_until,lease_token,attempts,retry_at,last_error,updated_at)
    VALUES(@cacheKey,@state,@nextOffset,@scannedProducts,@totalProducts,@seenJson,@leaseUntil,@leaseToken,@attempts,@retryAt,@lastError,@updatedAt)
    ON CONFLICT(cache_key) DO UPDATE SET state=@state,next_offset=@nextOffset,scanned_products=@scannedProducts,total_products=@totalProducts,seen_json=@seenJson,lease_until=@leaseUntil,lease_token=@leaseToken,attempts=@attempts,retry_at=@retryAt,last_error=@lastError,updated_at=@updatedAt`);
  const normalizeJob = (row) => row ? {
    cacheKey: row.cache_key,
    state: row.state,
    nextOffset: Number(row.next_offset) || 0,
    scannedProducts: Number(row.scanned_products) || 0,
    totalProducts: Number(row.total_products) || 0,
    seen: JSON.parse(row.seen_json || '[]'),
    leaseUntil: Number(row.lease_until) || 0,
    leaseToken: row.lease_token || null,
    attempts: Number(row.attempts) || 0,
    retryAt: Number(row.retry_at) || 0,
    lastError: row.last_error || null,
    updatedAt: Number(row.updated_at) || 0
  } : null;
  const reserveBudget = db.transaction(() => {
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const key = 'global';
    const row = db.prepare('SELECT * FROM catalog_search_category_budget WHERE bucket=?').get(key);
    const recent = row ? JSON.parse(row.recent_json || '[]').filter((time) => time > now - 60_000) : [];
    const used = row?.day === day ? Number(row.used) || 0 : 0;
    if (used >= 850 || recent.length >= 60) return false;
    recent.push(now);
    db.prepare(`INSERT INTO catalog_search_category_budget(bucket,day,used,recent_json,updated_at) VALUES(?,?,?,?,?)
      ON CONFLICT(bucket) DO UPDATE SET day=excluded.day,used=excluded.used,recent_json=excluded.recent_json,updated_at=excluded.updated_at`)
      .run(key, day, used + 1, JSON.stringify(recent), now);
    return true;
  });
  return {
    read(cacheKey) {
      const row = read.get(cacheKey);
      if (!row) return null;
      try {
        return {
          categories: JSON.parse(row.categories_json),
          meta: JSON.parse(row.metadata_json),
          expiresAt: Number(row.expires_at),
          updatedAt: Number(row.updated_at) || 0
        };
      } catch {
        return null;
      }
    },
    write(cacheKey, value) {
      write.run(cacheKey, JSON.stringify(value.categories), JSON.stringify(value.meta), value.expiresAt, Date.now());
    },
    getJob(cacheKey) {
      return normalizeJob(getJob.get(cacheKey));
    },
    saveJob(cacheKey, value) {
      const current = normalizeJob(getJob.get(cacheKey)) || {};
      const merged = { ...current, ...value };
      saveJob.run({ cacheKey, state: merged.state || 'pending', nextOffset: Number(merged.nextOffset) || 0,
        scannedProducts: Number(merged.scannedProducts) || 0, totalProducts: Number(merged.totalProducts) || 0,
        seenJson: JSON.stringify(merged.seen || []), leaseUntil: Number(merged.leaseUntil) || 0,
        leaseToken: merged.leaseToken || null,
        attempts: Number(merged.attempts) || 0, retryAt: Number(merged.retryAt) || 0,
        lastError: merged.lastError || null, updatedAt: Date.now() });
    },
    claim(cacheKey, seed = {}, leaseMs = 30_000) {
      const now = Date.now();
      if (!getJob.get(cacheKey)) this.saveJob(cacheKey, { state: 'pending', ...seed, leaseUntil: 0 });
      const leaseToken = `${now}-${Math.random().toString(36).slice(2)}`;
      const result = db.prepare(`UPDATE catalog_search_category_jobs
        SET lease_until=?, lease_token=?, updated_at=? WHERE cache_key=? AND lease_until<=?`)
        .run(now + leaseMs, leaseToken, now, cacheKey, now);
      return result.changes === 1 ? leaseToken : null;
    },
    renew(cacheKey, leaseToken, leaseMs = 30_000) {
      const now = Date.now();
      db.prepare('UPDATE catalog_search_category_jobs SET lease_until=?,updated_at=? WHERE cache_key=? AND lease_token=?')
        .run(now + leaseMs, now, cacheKey, leaseToken);
    },
    listRunnable(limit = 4) {
      const now = Date.now();
      return db.prepare(`SELECT * FROM catalog_search_category_jobs
        WHERE state IN ('pending','rate_limited') AND lease_until<=? AND retry_at<=?
        ORDER BY updated_at ASC LIMIT ?`).all(now, now, Math.max(1, Number(limit) || 4)).map(normalizeJob);
    },
    release(cacheKey, leaseToken) {
      db.prepare('UPDATE catalog_search_category_jobs SET lease_until=0,lease_token=NULL,updated_at=? WHERE cache_key=? AND lease_token=?')
        .run(Date.now(), cacheKey, leaseToken);
    },
    reserve: reserveBudget
  };
}

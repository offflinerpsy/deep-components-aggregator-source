import dotenv from 'dotenv';
dotenv.config({ path: '.env', override: false });

import { openDb } from '../src/db/sql.mjs';
import { translateAzureTexts, isAzureTranslatorConfigured } from '../src/integrations/azure/translator.mjs';
import { maskProtectedText, restoreAndValidateTranslation } from '../src/catalog/translation-rules.mjs';
import { deferOrRejectQueueRow, pendingTranslationQueue, resolveQueueFromCache, saveAzureTranslation } from '../src/catalog/translation-store.mjs';

const batchSize = Math.min(25, Math.max(1, Number(process.env.TRANSLATION_WORKER_BATCH_SIZE || 10)));
const maxChars = Math.min(50000, Math.max(100, Number(process.env.TRANSLATION_WORKER_MAX_SOURCE_CHARS || 10000)));
const maxAttempts = Math.min(10, Math.max(1, Number(process.env.TRANSLATION_WORKER_MAX_ATTEMPTS || 3)));
const db = openDb();
const rows = pendingTranslationQueue(db, { limit: batchSize, maxAttempts });
const candidates = [];
let sourceCharacters = 0;
for (const row of rows) {
  if (resolveQueueFromCache(db, row)) continue;
  if (sourceCharacters + row.source_text.length > maxChars) continue;
  candidates.push(row);
  sourceCharacters += row.source_text.length;
}

if (!candidates.length) {
  console.log('translation-worker: no pending translations');
  db.close();
  process.exit(0);
}
if (!isAzureTranslatorConfigured()) {
  console.error('translation-worker: Azure Translator is not configured');
  for (const row of candidates) deferOrRejectQueueRow(db, row, 'Azure Translator is not configured', { transient: false, maxAttempts });
  db.close();
  process.exitCode = 2;
} else {
  try {
    const protectedPayload = candidates.map((row) => {
      const context = (() => { try { return JSON.parse(row.context_json || '{}'); } catch { return {}; } })();
      const product = context.product || {};
      const masked = row.term_kind === 'product_overlay' ? maskProtectedText(row.source_text, product) : { masked: row.source_text, replacements: [] };
      return { row, ...masked };
    });
    const translated = await translateAzureTexts(protectedPayload.map((item) => item.masked), { maxBatchItems: batchSize, maxBatchChars: maxChars });
    for (let index = 0; index < protectedPayload.length; index += 1) {
      const item = protectedPayload[index];
      const value = restoreAndValidateTranslation(translated[index], item.row.source_text, item.replacements);
      if (!value) deferOrRejectQueueRow(db, item.row, 'translation integrity validation failed', { transient: false, maxAttempts });
      else saveAzureTranslation(db, item.row, value);
    }
    console.log(`translation-worker: resolved ${protectedPayload.length} row(s)`);
  } catch (error) {
    const transient = error?.status === 429 || (error?.status >= 500 && error?.status <= 599) || /timeout/i.test(error?.message || '');
    for (const row of candidates) deferOrRejectQueueRow(db, row, error?.message || 'Azure Translator error', { transient, maxAttempts });
    console.error(`translation-worker: batch failed (${transient ? 'retryable' : 'rejected'})`);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

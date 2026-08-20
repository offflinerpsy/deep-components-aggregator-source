/**
 * A pre-metadata DigiKey detail cache cannot be used for a localized product
 * response: its legacy `technical_specs` map has no ParameterId/ValueId keys
 * from which the translation store can resolve specification terms.
 */
export function isLegacyDigiKeyProductCache(product) {
  if (!product || product.source !== 'digikey') return false;
  if (!product.technical_specs || typeof product.technical_specs !== 'object') return false;
  if (Object.keys(product.technical_specs).length === 0) return false;
  if (product.technical_specs_metadata_checked_at) return false;
  return !Array.isArray(product.technical_specs_meta) || product.technical_specs_meta.length === 0;
}

/**
 * Refresh exactly one stale DigiKey cache record as part of an ordinary product
 * request. The caller supplies the existing client/cache dependencies so this
 * module neither performs network I/O nor changes cache policy by itself.
 */
export async function refreshLegacyDigiKeyProductCache({
  mpn,
  fetchDigiKeyProduct,
  normalizeProduct,
  toPublicProduct,
  writeCache,
  enqueueTranslations
}) {
  const result = await fetchDigiKeyProduct(mpn);
  const rawProduct = result?.data?.Product || result?.data?.Products?.[0] || result?.data;
  const normalized = normalizeProduct(rawProduct);
  if (!normalized) throw new Error('DigiKey product detail refresh returned no product');
  const expected = String(mpn || '').trim().toUpperCase();
  const received = String(normalized.mpn || '').trim().toUpperCase();
  if (!expected || received !== expected) {
    throw new Error(`DigiKey product detail refresh did not match requested MPN: ${mpn}`);
  }
  if (!Array.isArray(normalized.technical_specs_meta) || normalized.technical_specs_meta.length === 0) {
    throw new Error(`DigiKey product detail refresh returned no parameter metadata: ${mpn}`);
  }

  const product = toPublicProduct(normalized);
  if (!product) throw new Error('DigiKey product detail refresh could not be normalized');

  writeCache(product);
  enqueueTranslations(product);
  return product;
}

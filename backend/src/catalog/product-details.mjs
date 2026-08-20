const text = (value) => String(value ?? '').trim();

export function pickExactDigiKeyCandidate(response, partNumber) {
  const products = Array.isArray(response?.ExactMatches) && response.ExactMatches.length
    ? response.ExactMatches
    : Array.isArray(response?.Products) ? response.Products : [];
  const lookup = text(partNumber).toUpperCase();
  return products.find((product) => text(product?.ManufacturerProductNumber).toUpperCase() === lookup)
    || products.find((product) => (product?.ProductVariations || []).some((variation) => text(variation?.DigiKeyProductNumber).toUpperCase() === lookup))
    || products[0]
    || null;
}

export function primaryDigiKeyProductNumber(product) {
  return text(product?.ProductVariations?.[0]?.DigiKeyProductNumber);
}

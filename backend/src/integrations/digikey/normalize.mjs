/**
 * DigiKey data normalizer
 * Converts DigiKey API response to unified format
 */

import { toRub } from '../../currency/cbr.mjs';

const clean = (value) => {
  if (value === null || value === undefined) {
    return '';
  }
  const text = String(value).trim();
  if (!text || text === '-' || text === 'N/A') {
    return '';
  }
  return text;
};

const truncate = (value, limit = 200) => {
  const text = clean(value);
  if (!text) {
    return '';
  }
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
};

const optionalText = (value) => {
  const normalized = clean(value);
  return normalized || null;
};

function normalizeParameter(param) {
  const name = clean(param?.ParameterText || param?.Parameter);
  const value = clean(param?.ValueText || param?.Value);
  if (!name || !value) return null;

  // V4 currently returns ParameterId, ParameterText, ParameterType, ValueId and
  // ValueText. Keep optional fields too so future V4 additions are not discarded.
  return {
    name,
    value,
    parameter_id: optionalText(param?.ParameterId),
    parameter_type: optionalText(param?.ParameterType),
    value_id: optionalText(param?.ValueId),
    value_type: optionalText(param?.ValueType),
    unit: optionalText(param?.Unit ?? param?.Units ?? param?.UnitText),
    unit_id: optionalText(param?.UnitId ?? param?.UnitsId),
    category_id: optionalText(param?.CategoryId ?? param?.Category?.Id),
    category_name: optionalText(param?.CategoryName ?? param?.Category?.Name)
  };
}

const pickBestPricing = (priceTiers) => {
  const tiers = priceTiers.filter((tier) => Number.isFinite(tier.price));
  if (tiers.length === 0) {
    return null;
  }
  const sorted = tiers.slice().sort((a, b) => {
    const priceA = Number.isFinite(a.price_rub) ? a.price_rub : a.price;
    const priceB = Number.isFinite(b.price_rub) ? b.price_rub : b.price;
    return priceA - priceB;
  });
  return sorted[0];
};

/**
 * Normalize DigiKey product to unified format
 * @param {Object} product - DigiKey product object
 * @returns {Object} - Normalized product
 */
export function normDigiKey(product) {
  if (!product) return null;

  // Extract technical specifications from Parameters
  const technical_specs = {};

  const technical_specs_meta = Array.isArray(product.Parameters)
    ? product.Parameters.map(normalizeParameter).filter(Boolean)
    : [];
  for (const parameter of technical_specs_meta) {
    // Backward-compatible legacy shape: existing consumers retain the same map.
    technical_specs[parameter.name] = parameter.value;
  }

  // Add main product fields as specs
  const mainFields = {
    'Manufacturer': product.Manufacturer?.Name,
    'Product Category': product.Category?.Name,
    'Description': product.Description?.ProductDescription || product.Description,
    'Detailed Description': product.Description?.DetailedDescription || product.DetailedDescription,
    'DigiKey Part Number': product.DigiKeyPartNumber || product.ProductVariations?.[0]?.DigiKeyProductNumber,
    'Manufacturer Part Number': product.ManufacturerProductNumber,
    'Packaging': product.Packaging?.Name || product.ProductVariations?.[0]?.PackageType?.Name,
    'Series': product.Series?.Name,
    'Lead Status': product.LeadStatus,
    'RoHS Status': product.RoHSStatus || product.Classifications?.RohsStatus,
    'Part Status': product.ProductStatus?.Status,
    'Base Product Number': product.BaseProductNumber?.Name,
    'Manufacturer Lead Weeks': product.ManufacturerLeadWeeks,
    'Manufacturer Public Quantity': product.ManufacturerPublicQuantity,
    'Last Buy Date': product.DateLastBuyChance,
    'Normally Stocking': product.NormallyStocking,
    'Back Order Not Allowed': product.BackOrderNotAllowed,
    'End Of Life': product.EndOfLife,
    'Discontinued': product.Discontinued,
    'NCNR': product.Ncnr,
    'REACH Status': product.Classifications?.ReachStatus,
    'Moisture Sensitivity Level': product.Classifications?.MoistureSensitivityLevel,
    'Export Control Class Number': product.Classifications?.ExportControlClassNumber,
    'HTSUS Code': product.Classifications?.HtsusCode,
    'Other Names': Array.isArray(product.OtherNames) ? product.OtherNames.join(', ') : product.OtherNames,
    'Minimum Order Quantity': product.MinimumOrderQuantity || product.ProductVariations?.[0]?.MinimumOrderQuantity,
    'Standard Packaging': product.StandardPackage || product.ProductVariations?.[0]?.StandardPackage,
    'Product URL': product.ProductUrl
  };

  for (const [key, value] of Object.entries(mainFields)) {
    const val = clean(value);
    if (val && !technical_specs[key]) {
      technical_specs[key] = val;
    }
  }

  // Extract images
  const images = [];
  if (product.PrimaryPhoto || product.PhotoUrl) {
    images.push(product.PrimaryPhoto || product.PhotoUrl);
  }
  if (product.MediaLinks && Array.isArray(product.MediaLinks)) {
    product.MediaLinks.forEach(media => {
      if (media.MediaType === 'Image' && media.Url) {
        images.push(media.Url);
      }
    });
  }

  // Extract datasheets
  const datasheets = [];
  if (product.PrimaryDatasheet || product.DatasheetUrl) {
    datasheets.push(product.PrimaryDatasheet || product.DatasheetUrl);
  }
  if (product.MediaLinks && Array.isArray(product.MediaLinks)) {
    product.MediaLinks.forEach(media => {
      if (media.MediaType === 'Datasheet' && media.Url) {
        datasheets.push(media.Url);
      }
    });
  }

  // Extract pricing - DigiKey API v4 has pricing in ProductVariations[].StandardPricing
  const pricing = [];

  // Try ProductVariations first (Product Information V4 search response)
  if (product.ProductVariations && Array.isArray(product.ProductVariations)) {
    const firstVariation = product.ProductVariations[0];
    if (firstVariation && firstVariation.StandardPricing && Array.isArray(firstVariation.StandardPricing)) {
      firstVariation.StandardPricing.forEach(price => {
        const currency = price.Currency || 'USD';
        const unitPrice = price.UnitPrice;
        pricing.push({
          qty: price.BreakQuantity || 1,
          price: unitPrice,
          currency: currency,
          price_rub: toRub(unitPrice, currency)
        });
      });
    }
  }

  // Fallback: try root-level StandardPricing (older API or different endpoint)
  if (pricing.length === 0 && product.StandardPricing && Array.isArray(product.StandardPricing)) {
    product.StandardPricing.forEach(price => {
      const currency = price.Currency || 'USD';
      const unitPrice = price.UnitPrice;
      pricing.push({
        qty: price.BreakQuantity || 1,
        price: unitPrice,
        currency: currency,
        price_rub: toRub(unitPrice, currency)
      });
    });
  }

  const resolvedId = product.DigiKeyProductNumber
    || product.DigiKeyPartNumber
    || product.ProductVariations?.[0]?.DigiKeyProductNumber
    || product.ProductVariations?.[0]?.DigiKeyPartNumber
    || product.ProductVariations?.[0]?.ProductNumber
    || null;

  // DigiKey's root QuantityAvailable is the product-level quantity. A package
  // variation is only a fallback when that field is omitted; QuantityOnOrder
  // is incoming supply, not current availability.
  const rawStock = product.QuantityAvailable ?? product.ProductVariations?.[0]?.QuantityAvailable;
  const resolvedStock = rawStock === null || rawStock === undefined || rawStock === ''
    ? null
    : Number(rawStock);

  const bestPrice = pickBestPricing(pricing);

  return {
    source: 'digikey',
    mpn: clean(product.ManufacturerProductNumber),
    manufacturer: clean(product.Manufacturer?.Name),
    title: clean(product.Description?.ProductDescription || product.Description) || clean(product.ProductDescription) || clean(product.Description?.DetailedDescription) || clean(product.DetailedDescription) || clean(product.ManufacturerProductNumber),
    description_short: truncate(product.Description?.DetailedDescription || product.DetailedDescription || product.Description?.ProductDescription || product.ProductDescription),
    description: clean(product.Description?.DetailedDescription || product.DetailedDescription || product.Description?.ProductDescription || product.ProductDescription),
    package: clean(product.Packaging?.Name || product.ProductVariations?.[0]?.PackageType?.Name),
    packaging: clean(product.StandardPackage || product.ProductVariations?.[0]?.StandardPackage),
    regions: ['US', 'GLOBAL'],
    stock: Number.isFinite(resolvedStock) && resolvedStock >= 0 ? resolvedStock : null,
    min_price: bestPrice ? bestPrice.price : null,
    min_currency: bestPrice ? bestPrice.currency : null,
    min_price_rub: bestPrice && Number.isFinite(bestPrice.price_rub) ? bestPrice.price_rub : null,
    image_url: images[0] || null,
    datasheet_url: datasheets[0] || product?.PrimaryDatasheet || null,
    product_url: clean(product?.ProductUrl || ''),
    price_breaks: pricing,
    raw_id: resolvedId || null,
    images: images.filter(Boolean),
    datasheets: [...new Set(datasheets.filter(Boolean))],
    video_url: clean(product.PrimaryVideoUrl) || null,
    product_status: clean(product.ProductStatus?.Status) || null,
    category: product.Category ? {
      id: product.Category.CategoryId ?? null,
      parent_id: product.Category.ParentId ?? null,
      name: clean(product.Category.Name),
      product_count: Number(product.Category.ProductCount) || null,
      image_url: clean(product.Category.ImageUrl) || null,
      seo_description: clean(product.Category.SeoDescription) || null
    } : null,
    series: product.Series ? { id: product.Series.Id ?? null, name: clean(product.Series.Name) } : null,
    classifications: product.Classifications || null,
    other_names: Array.isArray(product.OtherNames) ? product.OtherNames.filter(Boolean) : [],
    variations: Array.isArray(product.ProductVariations) ? product.ProductVariations.map((variation) => ({
      digikey_part_number: clean(variation.DigiKeyProductNumber),
      package_type: clean(variation.PackageType?.Name),
      quantity_available: Number(variation.QuantityAvailableforPackageType) || 0,
      minimum_order_quantity: Number(variation.MinimumOrderQuantity) || 1,
      standard_package: Number(variation.StandardPackage) || null,
      marketplace: Boolean(variation.MarketPlace),
      tariff_active: Boolean(variation.TariffActive),
      supplier: clean(variation.Supplier?.Name),
      pricing: Array.isArray(variation.StandardPricing) ? variation.StandardPricing.map((price) => ({
        qty: price.BreakQuantity || 1,
        price: price.UnitPrice,
        currency: price.Currency || 'USD',
        price_rub: toRub(price.UnitPrice, price.Currency || 'USD')
      })) : []
    })) : [],
    technical_specs,
    // Ordered source metadata for the original DigiKey Parameters[] entries.
    // Do not use this as a replacement for technical_specs until consumers migrate.
    technical_specs_meta,
    pricing,
    availability: {
      inStock: Number.isFinite(resolvedStock) && resolvedStock >= 0 ? resolvedStock : null,
      leadTime: clean(product.ManufacturerLeadWeeks)
    }
  };
}

function finiteStock(value) {
  if (value === null || value === undefined || value === '') return null;
  const stock = Number(value);
  return Number.isFinite(stock) && stock >= 0 ? stock : null;
}

/**
 * Public product detail for the DigiKey-only runtime.
 * Stock is intentionally never aggregated: it remains the official quantity
 * returned for the resolved DigiKey product number.
 */
export function toDigiKeyPublicProduct(product, checkedAt = new Date().toISOString()) {
  if (!product || product.source !== 'digikey') return null;

  const digikeyStock = finiteStock(product.stock ?? product.availability?.inStock);
  const pricing = Array.isArray(product.pricing) ? product.pricing : [];
  const priceBreaks = pricing.map((tier) => ({
    qty: Number(tier?.qty) || 1,
    price: Number(tier?.price) || null,
    price_rub: Number(tier?.price_rub) || 0,
    currency: tier?.currency || 'USD'
  })).filter((tier) => tier.price_rub > 0);
  const bestPrice = priceBreaks.length ? Math.min(...priceBreaks.map((tier) => tier.price_rub)) : null;
  const warehouses = priceBreaks.length ? [{
    id: 'digikey',
    name: 'Поставка',
    stock: digikeyStock,
    minPrice: bestPrice,
    priceBreaks,
    eta: digikeyStock === 0 ? 'Уточняйте' : '7-14 дней'
  }] : [];

  return {
    catalog_details_v2: true,
    ...product,
    stock: digikeyStock,
    digikeyStock,
    stockSource: 'digikey',
    stockCheckedAt: checkedAt,
    totalStock: digikeyStock,
    warehouseCount: warehouses.length,
    minETA: digikeyStock === 0 ? 'Уточняйте' : '7-14 дней',
    bestPrice,
    priceBreaks,
    warehouses,
    availability: { inStock: digikeyStock }
  };
}

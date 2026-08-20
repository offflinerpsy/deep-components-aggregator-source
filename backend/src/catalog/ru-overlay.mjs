import { digestSource, digiKeyCategoryIdentity, digiKeyParameterIdentity, digiKeyParameterValueIdentity, digiKeyProductOverlayIdentity } from './translation-identity.mjs';
import { deterministicRussian } from './translation-rules.mjs';
import { readApprovedOverlay, readApprovedTerm } from './translation-store.mjs';

const TEXT = (value) => String(value ?? '').trim();

function term(db, identity, fallback) {
  return deterministicRussian(identity.source_text) || readApprovedTerm(db, identity) || fallback;
}

/** Returns a Russian presentation projection; raw DigiKey values are never mutated. */
export function projectDigiKeyRussian(db, product) {
  if (!db || product?.source !== 'digikey') return product;
  const productKey = digiKeyProductOverlayIdentity(product).product_key;
  const translatedMeta = (product.technical_specs_meta || []).map((parameter) => {
    const name = term(db, digiKeyParameterIdentity(parameter), parameter.name);
    const value = parameter.value_id
      ? term(db, digiKeyParameterValueIdentity(parameter), parameter.value)
      : (readApprovedOverlay(db, productKey, `technical_specs_meta.parameter:${parameter.parameter_id || digestSource(parameter.name)}.value`, parameter.value) || deterministicRussian(parameter.value) || parameter.value);
    return { ...parameter, name, value };
  });
  const specs = { ...(product.technical_specs || {}) };
  for (let index = 0; index < translatedMeta.length; index += 1) {
    const parameter = translatedMeta[index];
    const sourceParameter = product.technical_specs_meta[index];
    if (!TEXT(parameter.name) || !TEXT(parameter.value)) continue;
    // `technical_specs` remains a map for legacy consumers, but RU must not
    // duplicate each parameter under both its English and Russian labels.
    if (sourceParameter?.name && sourceParameter.name !== parameter.name && Object.hasOwn(specs, sourceParameter.name)) {
      delete specs[sourceParameter.name];
    }
    specs[parameter.name] = parameter.value;
  }
  if (!translatedMeta.length) {
    for (const [sourceName, sourceValue] of Object.entries(product.technical_specs || {})) {
      const base = `technical_specs.legacy:${digestSource(sourceName)}`;
      const name = deterministicRussian(sourceName)
        || readApprovedOverlay(db, productKey, `${base}.label`, sourceName)
        || sourceName;
      const value = deterministicRussian(sourceValue)
        || readApprovedOverlay(db, productKey, `${base}.value`, sourceValue)
        || sourceValue;
      if (name !== sourceName && Object.hasOwn(specs, sourceName)) delete specs[sourceName];
      specs[name] = value;
    }
  }
  const category = product.category ? { ...product.category, name: term(db, digiKeyCategoryIdentity(product.category), product.category.name) } : product.category;
  return {
    ...product,
    title: readApprovedOverlay(db, productKey, 'title', product.title) || deterministicRussian(product.title) || product.title,
    description_short: readApprovedOverlay(db, productKey, 'description_short', product.description_short) || deterministicRussian(product.description_short) || product.description_short,
    description: readApprovedOverlay(db, productKey, 'description', product.description) || deterministicRussian(product.description) || product.description,
    category,
    technical_specs: specs,
    technical_specs_meta: translatedMeta,
    source_locale: 'en',
    locale: 'ru'
  };
}

function localizedCategory(db, category) {
  if (!category?.name) return category;
  return { ...category, name: term(db, digiKeyCategoryIdentity(category), category.name) };
}

/** Russian projection of search taxonomy/facets using the same stable cache keys. */
export function projectDigiKeySearchRussian(db, result) {
  if (!db || !result) return result;
  const facets = result.facets || {};
  return {
    ...result,
    categories: (result.categories || []).map((item) => ({ ...item, root: localizedCategory(db, item.root), category: localizedCategory(db, item.category) })),
    facets: {
      ...facets,
      parameters: (facets.parameters || []).map((parameter) => {
        const base = { name: parameter.name, parameter_id: parameter.parameterId, parameter_type: parameter.type, category_id: parameter.category?.id };
        const name = term(db, digiKeyParameterIdentity(base), parameter.name);
        const values = (parameter.values || []).map((value) => {
          const identity = digiKeyParameterValueIdentity({ ...base, value: value.label, value_id: value.id });
          return { ...value, label: term(db, identity, value.label) };
        });
        return { ...parameter, name, category: localizedCategory(db, parameter.category), values };
      })
    }
  };
}

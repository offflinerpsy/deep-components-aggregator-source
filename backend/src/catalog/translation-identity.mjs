import { createHash } from 'node:crypto';

const text = (value) => String(value ?? '').trim();

export function digestSource(value) {
  return createHash('sha256').update(text(value), 'utf8').digest('hex');
}

export function digiKeyParameterIdentity(parameter = {}) {
  const parameterId = text(parameter.parameter_id);
  const valueId = text(parameter.value_id);
  return {
    source: 'digikey',
    term_kind: 'spec_label',
    stable_key: parameterId ? `parameter:${parameterId}` : `parameter-name:${digestSource(parameter.name)}`,
    source_text: text(parameter.name),
    source_hash: digestSource(parameter.name),
    context_json: JSON.stringify({
      parameter_id: parameterId || null,
      parameter_type: text(parameter.parameter_type) || null,
      category_id: text(parameter.category_id) || null
    })
  };
}

export function digiKeyParameterValueIdentity(parameter = {}) {
  const parameterId = text(parameter.parameter_id);
  const valueId = text(parameter.value_id);
  const valueText = text(parameter.value);
  return {
    source: 'digikey',
    term_kind: 'spec_value',
    stable_key: parameterId && valueId
      ? `parameter:${parameterId}:value:${valueId}`
      : `parameter:${parameterId || 'unknown'}:value-text:${digestSource(valueText)}`,
    source_text: valueText,
    source_hash: digestSource(valueText),
    context_json: JSON.stringify({
      parameter_id: parameterId || null,
      value_id: valueId || null,
      parameter_type: text(parameter.parameter_type) || null,
      unit: text(parameter.unit) || null,
      category_id: text(parameter.category_id) || null
    })
  };
}

export function digiKeyCategoryIdentity(category = {}) {
  const categoryId = text(category.id ?? category.category_id);
  const name = text(category.name);
  return {
    source: 'digikey',
    term_kind: 'category',
    stable_key: categoryId ? `category:${categoryId}` : `category-name:${digestSource(name)}`,
    source_text: name,
    source_hash: digestSource(name),
    context_json: JSON.stringify({ category_id: categoryId || null })
  };
}

export function digiKeyProductOverlayIdentity(product = {}) {
  const rawId = text(product.raw_id);
  const mpn = text(product.mpn);
  return {
    source: 'digikey',
    product_key: rawId ? `dkpn:${rawId}` : `mpn:${mpn}`,
    source_hash: digestSource(JSON.stringify({
      raw_id: rawId || null,
      mpn: mpn || null,
      manufacturer: text(product.manufacturer) || null,
      category_id: product.category?.id ?? null,
      technical_specs_meta: product.technical_specs_meta ?? []
    }))
  };
}

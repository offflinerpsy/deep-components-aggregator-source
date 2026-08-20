const TEXT = (value) => String(value ?? '').trim();
const UI_LABELS = {
  Manufacturer: 'Производитель',
  'Manufacturer Part Number': 'Артикул производителя',
  'DigiKey Part Number': 'Артикул DigiKey',
  'Product Category': 'Категория товара',
  Description: 'Описание',
  'Detailed Description': 'Подробное описание',
  'Product URL': 'Ссылка на товар',
  'Base Product Number': 'Базовый номер изделия',
  'Manufacturer Lead Weeks': 'Срок поставки производителя, недель',
  'Manufacturer Public Quantity': 'Публичное количество производителя',
  'Last Buy Date': 'Дата последней покупки',
  'Normally Stocking': 'Обычно в наличии',
  'Back Order Not Allowed': 'Заказ в ожидании недоступен',
  'End Of Life': 'Снятие с производства',
  Discontinued: 'Снят с производства',
  NCNR: 'Без отмены и возврата',
  'Moisture Sensitivity Level': 'Уровень чувствительности к влаге',
  'Other Names': 'Другие обозначения',
  'Minimum Order Quantity': 'Минимальный объём заказа',
  'Standard Packaging': 'Стандартная упаковка',
  'RoHS Status': 'Статус RoHS',
  'REACH Status': 'Статус REACH',
  'Export Control Class Number': 'Код экспортного контроля',
  'HTSUS Code': 'Код HTSUS',
  Packaging: 'Упаковка',
  Series: 'Серия',
  'Part Status': 'Статус товара'
};
const DETERMINISTIC_VALUES = { Yes: 'Да', No: 'Нет', true: 'Да', false: 'Нет', Active: 'Выпускается', Obsolete: 'Снят с производства', Discontinued: 'Снят с производства', 'Not For New Designs': 'Не для новых разработок', Bulk: 'Россыпью', Tray: 'Лоток', Tube: 'Туба', Box: 'Коробка', MICROPHONE: 'Микрофон', 'Microphone ()': 'Микрофон' };
const URL_PATTERN = /(?:https?:\/\/|www\.)\S+/i;
const CODE_PATTERN = /(?:\b[A-Z]{2,}\d[A-Z\d._/-]*\b|\b\d+(?:\.\d+){1,}\b)/;
const NUMERIC_OR_UNIT = /^[\d\s.,:+\-–—×x/%°Ωµ]+(?:[A-Za-zΩµ]+)?$/;

export function deterministicRussian(value) {
  const source = TEXT(value);
  return UI_LABELS[source] || DETERMINISTIC_VALUES[source] || null;
}

export function isProtectedValue(value) {
  const source = TEXT(value);
  if (!source) return true;
  return URL_PATTERN.test(source) || NUMERIC_OR_UNIT.test(source) || /^\$?\d+(?:[.,]\d+)?$/.test(source) || /^[A-Z]{2,}[A-Z\d._/-]*$/.test(source);
}

export function maskProtectedText(source, product = {}) {
  const protectedValues = new Set([product.manufacturer, product.mpn, product.raw_id, product.product_url, ...(product.datasheets || []), ...(product.other_names || [])].map(TEXT).filter((value) => value && (URL_PATTERN.test(value) || CODE_PATTERN.test(value) || value.length >= 4)));
  let masked = TEXT(source);
  const replacements = [];
  [...protectedValues].sort((a, b) => b.length - a.length).forEach((value, index) => {
    if (!masked.includes(value)) return;
    const token = `__DKPROTECT_${index}__`;
    masked = masked.split(value).join(token);
    replacements.push([token, value]);
  });
  return { masked, replacements };
}

export function restoreAndValidateTranslation(translated, source, replacements = []) {
  let restored = TEXT(translated);
  for (const [token, value] of replacements) restored = restored.split(token).join(value);
  if (!restored || /__DKPROTECT_\d+__/.test(restored)) return null;
  if (replacements.some(([, value]) => !restored.includes(value))) return null;
  const sourceNumbers = TEXT(source).match(/\d+(?:[.,]\d+)?/g) || [];
  if (sourceNumbers.some((value) => !restored.includes(value))) return null;
  return /[А-Яа-яЁё]/.test(restored) ? restored : null;
}

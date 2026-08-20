import { readFileSync } from 'node:fs';

const translationsUrl = new URL('../../scripts/catalog-translations.json', import.meta.url);
const exactTranslations = JSON.parse(readFileSync(translationsUrl, 'utf8')).exact || {};

const facetTranslations = {
  Active: 'Выпускается',
  Obsolete: 'Снят с производства',
  Discontinued: 'Снят с производства',
  'Not For New Designs': 'Не для новых разработок',
  'Last Time Buy': 'Последняя возможность покупки',
  Bag: 'Пакет', Box: 'Коробка', Bulk: 'Россыпью', Tray: 'Лоток', Tube: 'Туба',
  'Cut Tape (CT)': 'Отрезная лента', 'Tape & Reel (TR)': 'Лента на катушке', 'Digi-Reel®': 'Digi-Reel', 'Digi-Reel': 'Digi-Reel',
  Type: 'Тип', Color: 'Цвет', 'Cord Type': 'Тип шнура', 'Cord Termination': 'Оконцевание шнура', 'Cord Length': 'Длина шнура',
  'Strap Closure': 'Застёжка ремешка', 'Strap Material': 'Материал ремешка', 'Strap Termination': 'Оконцевание ремешка',
  Resistance: 'Сопротивление', Features: 'Особенности', 'Product Status': 'Статус товара', 'Package Type': 'Тип упаковки',
  'Mounting Type': 'Тип монтажа', 'Operating Temperature': 'Рабочая температура', 'Voltage - Rated': 'Номинальное напряжение',
  'Current - Rated': 'Номинальный ток', 'Number of Pins': 'Количество выводов', Black: 'Чёрный', 'Black, Gray': 'Чёрный, серый',
  Straight: 'Прямой', 'Hook and Loop': 'Липучка', Polyester: 'Полиэстер', 'Cord (For Mats)': 'Шнур для антистатических ковриков',
  'Heel Strap, Shoe Strap': 'Пяточный ремешок'
};

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function translateCatalogText(value) {
  const source = text(value);
  return facetTranslations[source] || exactTranslations[source] || source;
}

export function localizeCatalogNode(node = {}) {
  const sourceName = text(node.name);
  const translatedName = translateCatalogText(sourceName);
  const localizedName = translatedName !== sourceName ? translatedName : text(node.name_ru);
  if (!sourceName || localizedName === sourceName) return { ...node, name: sourceName };
  return { ...node, name: localizedName, source_name: sourceName };
}

export function localizeCatalogSearchResult(result, resolveCategory = () => null) {
  const localizeCategory = (category) => {
    if (!category) return category;
    const local = resolveCategory(category.id);
    const sourceName = text(category.name);
    const translatedName = translateCatalogText(sourceName);
    return {
      ...category,
      name: translatedName !== sourceName ? translatedName : (text(local?.name) || sourceName),
      ...(text(local?.source_name) ? { source_name: local.source_name } : {})
    };
  };
  const localizeValue = (value) => ({ ...value, label: translateCatalogText(value?.label) });
  const facets = result?.facets || {};

  return {
    ...result,
    categories: (result?.categories || []).map((item) => ({ ...item, root: localizeCategory(item.root), category: localizeCategory(item.category) })),
    facets: {
      ...facets,
      packaging: (facets.packaging || []).map(localizeValue),
      status: (facets.status || []).map(localizeValue),
      parameters: (facets.parameters || []).map((parameter) => ({
        ...parameter,
        name: translateCatalogText(parameter.name),
        category: localizeCategory(parameter.category),
        values: (parameter.values || []).map(localizeValue)
      }))
    }
  };
}

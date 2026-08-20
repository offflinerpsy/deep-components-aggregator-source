import assert from 'node:assert/strict';
import test from 'node:test';

import { localizeCatalogNode, localizeCatalogSearchResult, translateCatalogText } from '../src/catalog/localization.mjs';

test('localizes categories from the stored Russian name without changing the source name', () => {
  assert.deepEqual(localizeCatalogNode({ id: 604, name: 'Anti-Static, ESD Straps, Grounding Cords', name_ru: 'Антистатические браслеты и шнуры заземления' }), {
    id: 604, name: 'Антистатические браслеты и шнуры заземления', name_ru: 'Антистатические браслеты и шнуры заземления', source_name: 'Anti-Static, ESD Straps, Grounding Cords'
  });
});

test('localizes known catalog facets while preserving manufacturer names and IDs', () => {
  const result = localizeCatalogSearchResult({
    categories: [{ root: { id: '28', name: 'Anti-Static, ESD, Clean Room Products' }, category: { id: '604', name: 'Anti-Static, ESD Straps, Grounding Cords' } }],
    facets: {
      manufacturers: [{ id: '16', label: 'Desco', count: 1 }], packaging: [{ id: '61', label: 'Box', count: 2 }], status: [{ id: '0', label: 'Active', count: 3 }],
      parameters: [{ category: { id: '604', label: 'Anti-Static, ESD Straps, Grounding Cords' }, name: 'Cord Type', values: [{ id: '408964', label: 'Straight', count: 1 }] }]
    }
  }, (id) => id === '604' ? { name: 'Антистатические браслеты и шнуры заземления', source_name: 'Anti-Static, ESD Straps, Grounding Cords' } : null);

  assert.equal(result.facets.manufacturers[0].label, 'Desco');
  assert.equal(result.facets.packaging[0].label, 'Коробка');
  assert.equal(result.facets.status[0].label, 'Выпускается');
  assert.equal(result.facets.parameters[0].name, 'Тип шнура');
  assert.equal(result.facets.parameters[0].values[0].label, 'Прямой');
  assert.equal(result.categories[0].category.name, 'Антистатические браслеты и шнуры заземления');
  assert.equal(translateCatalogText('Transforming Technologies'), 'Transforming Technologies');
});

test('prefers an exact translation over a stale partial translation stored in the catalog', () => {
  const result = localizeCatalogSearchResult({
    categories: [{ root: { id: '33', name: 'Development Boards, Kits, Programmers' }, category: { id: '797', name: 'Expansion Boards, Daughter Cards' } }]
  }, (id) => id === '797' ? { name: 'Expansion Платы, Daughter Карты' } : null);

  assert.equal(result.categories[0].category.name, 'Платы расширения и дочерние платы');
});

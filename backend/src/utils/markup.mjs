// Compatibility facade. New code should import src/pricing/markup.mjs with its
// request database. This keeps legacy call sites on the same canonical setting.
import { openDb } from '../db/sql.mjs';
import {
  getMarkupPercentage as readMarkupPercentage,
  getPricingCurrency,
  setMarkupPercentage,
  applyMarkupValue,
  applyMarkupToPublicProducts
} from '../pricing/markup.mjs';

export function getMarkupPercentage() {
  return readMarkupPercentage(openDb());
}

export function applyMarkup(originalPrice) {
  return applyMarkupValue(originalPrice, getMarkupPercentage());
}

export function applyMarkupToProducts(products) {
  const db = openDb();
  return applyMarkupToPublicProducts(products, readMarkupPercentage(db), getPricingCurrency(db));
}

export function updateMarkupPercentage(percentage) {
  try {
    setMarkupPercentage(openDb(), percentage);
    return true;
  } catch (error) {
    console.error('Error updating markup percentage:', error.message);
    return false;
  }
}

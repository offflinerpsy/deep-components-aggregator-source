/** Official daily exchange rates published by the Central Bank of Russia. */

import fs from 'node:fs';
import path from 'node:path';
import { fetch } from 'undici';
import { XMLParser } from 'fast-xml-parser';

const CBR_API_URL = 'https://www.cbr.ru/scripts/XML_daily.asp';
const RATES_FILE_PATH = process.env.RATES_FILE_PATH || path.resolve('data/rates.json');
const RATES_TTL = 24 * 60 * 60 * 1000;

function emptyRates() {
  return { timestamp: 0, effective_date: null, rates: {} };
}

function hasRates(rates) {
  return Boolean(rates?.timestamp && rates?.rates && Object.keys(rates.rates).length);
}

export function loadRates() {
  try {
    if (!fs.existsSync(RATES_FILE_PATH)) return emptyRates();
    const data = JSON.parse(fs.readFileSync(RATES_FILE_PATH, 'utf8'));
    if (data?.rates && typeof data.rates === 'object') return data;
    if (data?.ts && (data.USD || data.EUR)) {
      return { timestamp: data.ts, effective_date: null, rates: { USD: data.USD, EUR: data.EUR, GBP: data.GBP, CNY: data.CNY } };
    }
  } catch (error) {
    console.error('Ошибка при загрузке курсов ЦБ РФ:', error.message);
  }
  return emptyRates();
}

export function saveRates(rates) {
  const directory = path.dirname(RATES_FILE_PATH);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${RATES_FILE_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(rates, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, RATES_FILE_PATH);
}

export function parseCbrRates(xml, timestamp = Date.now()) {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' });
  const data = parser.parse(xml);
  const values = data?.ValCurs?.Valute;
  const currencies = Array.isArray(values) ? values : values ? [values] : [];
  if (!currencies.length) throw new Error('Неверный формат XML от ЦБ РФ');

  const rates = {};
  for (const currency of currencies) {
    const code = String(currency?.CharCode || '').trim();
    const nominal = Number.parseInt(String(currency?.Nominal || ''), 10);
    const value = Number.parseFloat(String(currency?.Value || '').replace(',', '.'));
    if (code && Number.isFinite(nominal) && nominal > 0 && Number.isFinite(value) && value > 0) rates[code] = value / nominal;
  }
  if (!Object.keys(rates).length) throw new Error('ЦБ РФ не вернул ни одного корректного курса');

  return { timestamp, effective_date: String(data.ValCurs.Date || '').trim() || null, rates };
}

export async function fetchRates(request = fetch) {
  const response = await request(CBR_API_URL, { headers: { Accept: 'application/xml, text/xml' } });
  if (!response?.ok) throw new Error(`Ошибка HTTP ЦБ РФ: ${response?.status || 'network'}`);
  return parseCbrRates(await response.text());
}

export async function refreshRates({ request = fetch, now = Date.now() } = {}) {
  const current = loadRates();
  if (hasRates(current) && now - current.timestamp < RATES_TTL) return current;
  try {
    const next = await fetchRates(request);
    saveRates(next);
    return next;
  } catch (error) {
    console.error('Ошибка при обновлении курсов ЦБ РФ:', error.message);
    if (hasRates(current)) return current;
    throw error;
  }
}

export async function forceRefreshRates(request = fetch) {
  const next = await fetchRates(request);
  saveRates(next);
  return next;
}

export function getRatesAge(now = Date.now()) {
  const timestamp = Number(loadRates().timestamp) || 0;
  return timestamp ? Math.max(0, now - timestamp) : Number.POSITIVE_INFINITY;
}

export function convert(amount, fromCurrency, toCurrency = 'RUB') {
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  const from = String(fromCurrency || '').toUpperCase();
  const to = String(toCurrency || '').toUpperCase();
  if (!from || !to) return null;
  if (from === to) return Math.round(value * 100) / 100;
  const rates = loadRates().rates || {};
  const fromRate = from === 'RUB' ? 1 : Number(rates[from]);
  const toRate = to === 'RUB' ? 1 : Number(rates[to]);
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) return null;
  return Math.round((value * fromRate / toRate) * 100) / 100;
}

export function toRub(amount, currency) {
  return convert(amount, currency, 'RUB');
}

export default { loadRates, saveRates, parseCbrRates, fetchRates, refreshRates, forceRefreshRates, getRatesAge, convert, toRub };

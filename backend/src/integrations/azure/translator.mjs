const DEFAULT_ENDPOINT = 'https://api.cognitive.microsofttranslator.com';

function configFromEnv(env = process.env) {
  const endpoint = String(env.AZURE_TRANSLATOR_ENDPOINT || DEFAULT_ENDPOINT).replace(/\/$/, '');
  return {
    key: String(env.AZURE_TRANSLATOR_KEY || '').trim(),
    endpoint,
    region: String(env.AZURE_TRANSLATOR_REGION || '').trim(),
    source: String(env.AZURE_TRANSLATOR_SOURCE || 'en').trim(),
    target: String(env.AZURE_TRANSLATOR_TARGET || 'ru').trim(),
    timeoutMs: Math.max(1000, Number(env.AZURE_TRANSLATOR_TIMEOUT_MS || 12000)),
    maxBatchItems: Math.min(25, Math.max(1, Number(env.AZURE_TRANSLATOR_MAX_BATCH_ITEMS || 10))),
    maxBatchChars: Math.min(50000, Math.max(100, Number(env.AZURE_TRANSLATOR_MAX_BATCH_CHARS || 10000)))
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const transientStatus = (status) => status === 429 || (status >= 500 && status <= 599);

export function isAzureTranslatorConfigured(env = process.env) {
  const config = configFromEnv(env);
  return Boolean(config.key && config.endpoint);
}

export async function translateAzureTexts(texts, options = {}) {
  const config = { ...configFromEnv(options.env), ...options };
  if (!config.key) throw new Error('Azure Translator is not configured');
  const sourceTexts = (Array.isArray(texts) ? texts : []).map((text) => String(text ?? '')).filter(Boolean);
  if (!sourceTexts.length) return [];
  if (sourceTexts.length > config.maxBatchItems) throw new RangeError('Azure Translator batch item limit exceeded');
  if (sourceTexts.reduce((sum, text) => sum + text.length, 0) > config.maxBatchChars) throw new RangeError('Azure Translator batch character limit exceeded');

  const url = new URL(`${config.endpoint}/translate`);
  url.searchParams.set('api-version', '3.0');
  url.searchParams.set('from', config.source);
  url.searchParams.set('to', config.target);
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const headers = {
        'Content-Type': 'application/json',
        'Ocp-Apim-Subscription-Key': config.key
      };
      if (config.region) headers['Ocp-Apim-Subscription-Region'] = config.region;
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(sourceTexts.map((Text) => ({ Text }))), signal: controller.signal });
      if (!response.ok) {
        const error = new Error(`Azure Translator HTTP ${response.status}`);
        error.status = response.status;
        if (!transientStatus(response.status)) throw error;
        lastError = error;
      } else {
        const data = await response.json();
        const results = data.map((item) => item?.translations?.find((translation) => translation.to === config.target)?.text || '');
        if (results.length !== sourceTexts.length) throw new Error('Azure Translator response length mismatch');
        return results;
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        lastError = new Error('Azure Translator timeout');
      } else if (!transientStatus(error?.status)) {
        throw error;
      } else {
        lastError = error;
      }
    } finally {
      clearTimeout(timer);
    }
    if (attempt < 2) await sleep(250 * (2 ** attempt));
  }
  throw lastError || new Error('Azure Translator unavailable');
}

import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { mountSettingsRoutes } from '../api/settings.js';
import { mountAdminSettingsRoutes } from '../api/admin.settings.js';

function settingsDb() {
  const values = new Map([
    ['markup_percentage', '20'],
    ['notifications', JSON.stringify({ admin_notify_email: 'ops@example.test' })]
  ]);
  return {
    prepare(sql) {
      return {
        get(key) {
          if (sql.includes("key = 'markup_percentage'")) return values.has('markup_percentage') ? { value: values.get('markup_percentage') } : undefined;
          if (sql.includes("key = 'pricing_currency'")) return values.has('pricing_currency') ? { value: values.get('pricing_currency') } : undefined;
          if (sql.includes("key = 'pricing_policy'")) return undefined;
          if (sql.includes('FROM settings WHERE key = ?')) {
            return values.has(key) ? { value: values.get(key), updated_at: 1 } : undefined;
          }
          return undefined;
        },
        run(value, updatedAt, key) {
          if (sql.startsWith('UPDATE settings')) values.set(key, value);
          if (sql.startsWith('INSERT INTO settings')) values.set(key, value);
          return { changes: 1, updatedAt };
        }
      };
    },
    transaction(callback) {
      return callback;
    }
  };
}

function managerSettingsApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.session = { adminUser: { id: 'test-admin', role: 'admin' } };
    next();
  });
  const logger = { info() {}, error() {} };
  // This is the same order as server.js: concrete manager routes before the
  // legacy GET /api/admin/settings/:key matcher.
  mountAdminSettingsRoutes(app, settingsDb(), logger);
  mountSettingsRoutes(app);
  return app;
}

async function withHttpServer(app, callback) {
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const { port } = server.address();
  try {
    return await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) }
  });
  return { status: response.status, body: await response.json() };
}

test('canonical pricing and notification routes beat the legacy settings key matcher', async () => {
  await withHttpServer(managerSettingsApp(), async (baseUrl) => {
    const pricing = await requestJson(baseUrl, '/api/admin/settings/pricing');
    assert.equal(pricing.status, 200);
    assert.equal(pricing.body.key, 'markup_percentage');
    assert.equal(pricing.body.markup_percentage, 20);

    const pricingPatch = await requestJson(baseUrl, '/api/admin/settings/pricing', {
      method: 'PATCH', body: JSON.stringify({ markup_percentage: 25 })
    });
    assert.equal(pricingPatch.status, 200);
    assert.equal(pricingPatch.body.markup_percentage, 25);

    const discountPatch = await requestJson(baseUrl, '/api/admin/settings/pricing', {
      method: 'PATCH', body: JSON.stringify({ markup_percentage: -20 })
    });
    assert.equal(discountPatch.status, 200);
    assert.equal(discountPatch.body.markup_percentage, -20);

    const eurBasePatch = await requestJson(baseUrl, '/api/admin/settings/pricing', {
      method: 'PATCH', body: JSON.stringify({ markup_percentage: -20, pricing_currency: 'EUR' })
    });
    assert.equal(eurBasePatch.status, 200);
    assert.equal(eurBasePatch.body.pricing_currency, 'EUR');

    const pricingAfterCurrencyPatch = await requestJson(baseUrl, '/api/admin/settings/pricing');
    assert.equal(pricingAfterCurrencyPatch.body.pricing_currency, 'EUR');

    const invalidCurrency = await requestJson(baseUrl, '/api/admin/settings/pricing', {
      method: 'PATCH', body: JSON.stringify({ markup_percentage: -20, pricing_currency: 'GBP' })
    });
    assert.equal(invalidCurrency.status, 400);

    const unsafeDiscount = await requestJson(baseUrl, '/api/admin/settings/pricing', {
      method: 'PATCH', body: JSON.stringify({ markup_percentage: -100 })
    });
    assert.equal(unsafeDiscount.status, 400);

    const notifications = await requestJson(baseUrl, '/api/admin/settings/notifications');
    assert.equal(notifications.status, 200);
    assert.equal(notifications.body.key, 'notifications');
    assert.deepEqual(notifications.body.settings, { admin_notify_email: 'ops@example.test' });

    const notificationsPatch = await requestJson(baseUrl, '/api/admin/settings/notifications', {
      method: 'PATCH', body: JSON.stringify({ admin_notify_email: 'alerts@example.test' })
    });
    assert.equal(notificationsPatch.status, 200);
    assert.equal(notificationsPatch.body.settings.admin_notify_email, 'alerts@example.test');
  });
});

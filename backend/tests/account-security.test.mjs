import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { hashOpaqueToken } from '../src/security/auth-tokens.mjs';
import { createAdminLoginHandler } from '../src/api/admin-auth.mjs';
import { readFileSync as readSource } from 'node:fs';
import { publicAccountUrl, registerAccountHandler, requestPasswordResetHandler } from '../api/account-security.mjs';
import { optionalMailHeaders } from '../src/lib/mailer.mjs';
import { resolveSequelizeDbPath } from '../src/db/sequelize.js';

test('auth tokens are deterministic SHA-256 hashes and never the raw token', () => {
  const token = 'test-reset-token';
  const hash = hashOpaqueToken(token);
  assert.equal(hash.length, 64);
  assert.equal(hash, hashOpaqueToken(token));
  assert.notEqual(hash, token);
});

test('registration accepts bounded consent metadata and order schema rejects browser snapshots', () => {
  const registration = JSON.parse(readFileSync(new URL('../schemas/auth.register.schema.json', import.meta.url), 'utf8'));
  const order = JSON.parse(readFileSync(new URL('../schemas/order.request.schema.json', import.meta.url), 'utf8'));
  assert.equal(registration.additionalProperties, false);
  assert.equal(registration.properties.consent_version.maxLength, 64);
  assert.equal(registration.properties.consent_at.format, 'date-time');
  assert.equal(Object.hasOwn(order.properties, 'pricing_snapshot'), false);
});

test('manager login stores only safe active-admin session data', async () => {
  const AdminUser = {
    findOne: async () => ({ id: 'admin-1', email: 'admin@example.test', name: 'Admin', role: 'admin', password_hash: 'hidden', verifyPassword: async (password) => password === 'correct-password' })
  };
  const req = {
    body: { email: 'ADMIN@example.test', password: 'correct-password' },
    session: {
      regenerate: (done) => done(),
      save: (done) => done()
    }
  };
  let body;
  const res = { json: (value) => { body = value; return res; }, status: () => res };
  await createAdminLoginHandler(AdminUser, { info() {}, error() {} })(req, res);
  assert.deepEqual(req.session.adminUser, { id: 'admin-1', email: 'admin@example.test', name: 'Admin', role: 'admin' });
  assert.deepEqual(body, { ok: true, admin: req.session.adminUser });
  assert.equal(Object.hasOwn(body.admin, 'password_hash'), false);
});

test('manager login rejects a moderator instead of creating a broken UI session', async () => {
  const AdminUser = {
    findOne: async () => ({ id: 'moderator-1', email: 'mod@example.test', name: 'Moderator', role: 'moderator', verifyPassword: async () => true })
  };
  const req = { body: { email: 'mod@example.test', password: 'correct-password' }, session: {} };
  let status;
  let body;
  const res = { status: (value) => { status = value; return res; }, json: (value) => { body = value; return res; } };
  await createAdminLoginHandler(AdminUser, { info() {}, error() {} })(req, res);
  assert.equal(status, 401);
  assert.equal(body.error, 'invalid_credentials');
  assert.equal(req.session.adminUser, undefined);
});

test('admin creation script uses model hook once and declares force', () => {
  const source = readSource(new URL('../scripts/create-admin-user.mjs', import.meta.url), 'utf8');
  assert.match(source, /force:\s*\{\s*type:\s*'boolean'/);
  assert.match(source, /password_hash:\s*values\.password/);
  assert.doesNotMatch(source, /bcrypt\.hash/);
});

test('registration fails before database writes when mail is unavailable', async () => {
  const keys = ['MAIL_PROVIDER', 'MAIL_FROM', 'SMTP_FROM', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MG_API_KEY', 'MG_DOMAIN', 'BREVO_API_KEY', 'SENDINBLUE_API_KEY', 'MJ_API_KEY', 'MJ_API_SECRET', 'EE_API_KEY', 'ELASTICEMAIL_API_KEY'];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  let databaseTouched = false;
  const db = { prepare: () => { databaseTouched = true; throw new Error('database must not be touched'); } };
  const req = { body: { email: 'new@example.test', password: 'correct-password', confirmPassword: 'correct-password', consent_version: 'privacy-v1', consent_at: '2026-08-12T00:00:00.000Z' } };
  let status;
  let body;
  const res = { status: (value) => { status = value; return res; }, json: (value) => { body = value; return res; } };
  try {
    await registerAccountHandler(db, { error() {} })(req, res);
    assert.equal(status, 503);
    assert.equal(body.error, 'mail_not_configured');
    assert.equal(databaseTouched, false);
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

test('account emails use the public frontend verification and reset routes', () => {
  assert.equal(publicAccountUrl('https://components.example/', '/verify-email', 'a/b?c'), 'https://components.example/verify-email?token=a%2Fb%3Fc');
  assert.equal(publicAccountUrl('https://components.example/', '/reset-password', 'token'), 'https://components.example/reset-password?token=token');
  const source = readSource(new URL('../api/account-security.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\/account\/reset-password|\/auth\/verify\?token|Deep Components/);
  for (const templateName of ['email-verification.html', 'password-reset.html']) {
    const template = readSource(new URL(`../templates/email/${templateName}`, import.meta.url), 'utf8');
    assert.doesNotMatch(template, /Deep Components/);
    assert.match(template, /Платформ[аеы] компонентов/);
  }
  for (const sourceName of ['../api/auth.js', '../src/lib/order-helpers.mjs', '../src/lib/notify-admin.mjs', '../src/admin/index.mjs', '../src/admin/index.js', '../src/db/init.js']) {
    assert.doesNotMatch(readSource(new URL(sourceName, import.meta.url), 'utf8'), /Deep Components/);
  }
});

test('mail headers are absent by default and only use explicit neutral configuration', () => {
  const keys = ['MAIL_UNSUBSCRIBE_EMAIL', 'MAIL_FEEDBACK_ID'];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    assert.deepEqual(optionalMailHeaders(), {});
    process.env.MAIL_UNSUBSCRIBE_EMAIL = 'unsubscribe@example.test';
    process.env.MAIL_FEEDBACK_ID = 'platform:component';
    assert.deepEqual(optionalMailHeaders(), { 'List-Unsubscribe': '<mailto:unsubscribe@example.test>', 'Feedback-ID': 'platform:component' });
    const mailSource = readSource(new URL('../src/lib/mailer.mjs', import.meta.url), 'utf8');
    assert.doesNotMatch(mailSource, /prosnab\.tech|deepagg\.local/);
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

test('AdminJS Sequelize storage follows DATA_DIR', () => {
  assert.equal(resolveSequelizeDbPath('/var/lib/deep-agg/var'), '/var/lib/deep-agg/var/db/deepagg.sqlite');
});

test('AdminJS authentication logs do not include submitted email addresses', () => {
  const source = readSource(new URL('../src/admin/index.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /login attempt', \{ email \}|login success', \{ email \}|not found or inactive', \{ email \}|invalid password', \{ email \}/);
  assert.match(source, /login success', \{ adminId: user\.id \}/);
});

test('password reset remains generic and writes no token while mail is unavailable', async () => {
  const keys = ['MAIL_PROVIDER', 'MAIL_FROM', 'SMTP_FROM', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MG_API_KEY', 'MG_DOMAIN', 'BREVO_API_KEY', 'SENDINBLUE_API_KEY', 'MJ_API_KEY', 'MJ_API_SECRET', 'EE_API_KEY', 'ELASTICEMAIL_API_KEY'];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  let databaseTouched = false;
  const db = { prepare: () => { databaseTouched = true; throw new Error('no database access expected'); } };
  const req = { body: { email: 'existing@example.test' } };
  let status;
  let body;
  const res = { status: (value) => { status = value; return res; }, json: (value) => { body = value; return res; } };
  try {
    await requestPasswordResetHandler(db)(req, res);
    assert.equal(status, 202);
    assert.deepEqual(body, { ok: true, accepted: true, message: 'Если аккаунт существует, письмо отправлено.' });
    assert.equal(databaseTouched, false);
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

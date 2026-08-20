import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { hashPassword } from '../config/passport.mjs';
import { isMailConfigured, sendTemplatedMail } from '../src/lib/mailer.mjs';
import { linkGuestOrders } from '../src/lib/order-helpers.mjs';
import { hashOpaqueToken } from '../src/security/auth-tokens.mjs';

const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);
const registerSchema = JSON.parse(readFileSync(new URL('../schemas/auth.register.schema.json', import.meta.url), 'utf8'));
const validateRegister = ajv.compile(registerSchema);
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const genericAccepted = { ok: true, accepted: true, message: 'Если аккаунт существует, письмо отправлено.' };

function normalizedEmail(value) {
  return typeof value === 'string' ? value.toLowerCase().trim() : '';
}
function validConsent(body) {
  if (body.consent_version !== undefined && (!/^[A-Za-z0-9._-]{1,64}$/.test(body.consent_version))) return false;
  return body.consent_at === undefined || (typeof body.consent_at === 'string' && Number.isFinite(Date.parse(body.consent_at)));
}
export function publicAccountUrl(baseUrl, route, token) {
  const normalizedBase = String(baseUrl || '').replace(/\/+$/, '');
  return `${normalizedBase}${route}?token=${encodeURIComponent(token)}`;
}
function configuredBaseUrl() {
  return String(process.env.BASE_URL || `http://localhost:${process.env.PORT || 9201}`).replace(/\/+$/, '');
}
async function deliverVerification({ email, name, token, logger, userId }) {
  try {
    const result = await sendTemplatedMail({ to: email, subject: 'Подтвердите email — Платформа компонентов', templateName: 'email-verification', data: { userName: name || '', verifyUrl: publicAccountUrl(configuredBaseUrl(), '/verify-email', token) } });
    if (!result?.ok) logger.warn?.({ userId, reason: result?.error || 'mail_unavailable' }, 'Verification email delivery unavailable');
  } catch (error) {
    logger.warn?.({ userId, reason: error.message }, 'Verification email delivery failed');
  }
}

export function registerAccountHandler(db, logger = console) {
  return async (req, res) => {
    const body = typeof req.body === 'object' && req.body ? { ...req.body } : {};
    if (!body.email && typeof body.username === 'string') body.email = body.username;
    delete body.username;
    if (!validateRegister(body) || !validConsent(body) || body.password !== body.confirmPassword) {
      return res.status(400).json({ ok: false, error: 'validation_error', message: 'Проверьте данные регистрации и согласие' });
    }
    // Without a configured transport this account could never become verified.
    // Check before hashing or persisting any customer data.
    if (!isMailConfigured()) {
      return res.status(503).json({ ok: false, error: 'mail_not_configured', message: 'Регистрация временно недоступна: почтовый сервис не настроен' });
    }
    const email = normalizedEmail(body.email);
    if (db.prepare('SELECT id FROM users WHERE email = ? AND provider IS NULL').get(email)) {
      return res.status(409).json({ ok: false, error: 'email_exists', message: 'Этот email уже зарегистрирован' });
    }
    try {
      const now = Date.now();
      const userId = randomUUID();
      const passwordHash = await hashPassword(body.password);
      const token = randomBytes(32).toString('base64url');
      const tx = db.transaction(() => {
        db.prepare(`INSERT INTO users (id, created_at, updated_at, email, password_hash, provider, provider_id, name, email_verified, consent_version, consent_at)
          VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 0, ?, ?)`).run(userId, now, now, email, passwordHash, body.name || null, body.consent_version || null, body.consent_at || null);
        db.prepare('INSERT INTO email_verification_tokens (id, user_id, token, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)')
          .run(randomUUID(), userId, hashOpaqueToken(token), now + TOKEN_TTL_MS, now);
      });
      tx();
      await deliverVerification({ email, name: body.name, token, logger, userId });
      return res.status(200).json({ ok: true, userId, verificationRequired: true, message: 'Регистрация завершена. Подтвердите email по ссылке из письма.' });
    } catch (error) {
      logger.error?.({ error: error.message }, 'Registration failed');
      return res.status(500).json({ ok: false, error: 'server_error', message: 'Не удалось зарегистрировать аккаунт' });
    }
  };
}

export function verifyAccountEmailHandler(db, logger = console) {
  return (req, res) => {
    const token = String(req.query.token || '').trim();
    if (!token) return res.status(400).json({ ok: false, error: 'token_required', message: 'Не указан токен подтверждения' });
    const row = db.prepare('SELECT id, user_id, expires_at, used_at FROM email_verification_tokens WHERE token = ?').get(hashOpaqueToken(token));
    if (!row || row.used_at || row.expires_at < Date.now()) return res.status(400).json({ ok: false, error: 'invalid_token', message: 'Ссылка подтверждения недействительна или устарела' });
    const now = Date.now();
    const tx = db.transaction(() => {
      db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(now, row.user_id);
      db.prepare('UPDATE email_verification_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
    });
    tx();
    const user = db.prepare('SELECT email FROM users WHERE id = ?').get(row.user_id);
    if (user?.email) linkGuestOrders(db, row.user_id, user.email, logger);
    if (String(req.query.redirect || '') === '1') return res.redirect('/account?verified=1');
    return res.json({ ok: true, message: 'Email подтверждён' });
  };
}

export function resendVerificationHandler(db, logger = console) {
  return async (req, res) => {
    const email = normalizedEmail(req.body?.email);
    if (!email) return res.status(400).json({ ok: false, error: 'validation_error', message: 'Укажите email' });
    if (!isMailConfigured()) return res.status(202).json(genericAccepted);
    const user = db.prepare('SELECT id, email, name, email_verified FROM users WHERE email = ? AND provider IS NULL').get(email);
    if (user && !Number(user.email_verified)) {
      const now = Date.now();
      const newest = db.prepare('SELECT created_at FROM email_verification_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(user.id);
      if (!newest || now - Number(newest.created_at || 0) >= 15 * 60 * 1000) {
        const token = randomBytes(32).toString('base64url');
        db.prepare('INSERT INTO email_verification_tokens (id, user_id, token, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)').run(randomUUID(), user.id, hashOpaqueToken(token), now + TOKEN_TTL_MS, now);
        await deliverVerification({ email: user.email, name: user.name, token, logger, userId: user.id });
      }
    }
    return res.status(202).json(genericAccepted);
  };
}

export function requestPasswordResetHandler(db, logger = console) {
  return async (req, res) => {
    const email = normalizedEmail(req.body?.email);
    if (!email) return res.status(400).json({ ok: false, error: 'validation_error', message: 'Укажите email' });
    // Keep the response non-enumerating, but do not create a token that cannot
    // be delivered and would persist customer-account state needlessly.
    if (!isMailConfigured()) return res.status(202).json(genericAccepted);
    const user = db.prepare('SELECT id, email, name FROM users WHERE email = ? AND provider IS NULL AND password_hash IS NOT NULL').get(email);
    if (user) {
      const now = Date.now();
      const token = randomBytes(32).toString('base64url');
      const tx = db.transaction(() => {
        db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(now, user.id);
        db.prepare('INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, ?, NULL)').run(randomUUID(), user.id, hashOpaqueToken(token), now, now + RESET_TTL_MS);
      });
      tx();
      try {
        const result = await sendTemplatedMail({ to: user.email, subject: 'Сброс пароля — Платформа компонентов', templateName: 'password-reset', data: { userName: user.name || '', resetUrl: publicAccountUrl(configuredBaseUrl(), '/reset-password', token) } });
        if (!result?.ok) logger.warn?.({ userId: user.id, reason: result?.error || 'mail_unavailable' }, 'Password reset email delivery unavailable');
      } catch (error) { logger.warn?.({ userId: user.id, reason: error.message }, 'Password reset email delivery failed'); }
    }
    return res.status(202).json(genericAccepted);
  };
}

export function confirmPasswordResetHandler(db, logger = console) {
  return async (req, res) => {
    const { token, password, confirmPassword } = req.body || {};
    if (typeof token !== 'string' || typeof password !== 'string' || typeof confirmPassword !== 'string' || password.length < 8 || password.length > 128 || password !== confirmPassword) {
      return res.status(400).json({ ok: false, error: 'validation_error', message: 'Проверьте токен и пароль' });
    }
    const row = db.prepare('SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?').get(hashOpaqueToken(token));
    if (!row || row.used_at || row.expires_at < Date.now()) return res.status(400).json({ ok: false, error: 'invalid_token', message: 'Ссылка сброса недействительна или устарела' });
    try {
      const now = Date.now();
      const passwordHash = await hashPassword(password);
      const tx = db.transaction(() => {
        db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(passwordHash, now, row.user_id);
        db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
      });
      tx();
      logger.info?.({ userId: row.user_id }, 'Password reset completed');
      return res.json({ ok: true, message: 'Пароль обновлён' });
    } catch (error) {
      logger.error?.({ error: error.message }, 'Password reset failed');
      return res.status(500).json({ ok: false, error: 'server_error', message: 'Не удалось обновить пароль' });
    }
  };
}

export function mountAccountSecurityRoutes(app, db, logger, rateLimiter) {
  const limited = rateLimiter || ((_req, _res, next) => next());
  app.post('/auth/register', limited, registerAccountHandler(db, logger));
  app.get('/auth/verify', verifyAccountEmailHandler(db, logger));
  app.post('/auth/resend-verification', limited, resendVerificationHandler(db, logger));
  app.post('/auth/password-reset/request', limited, requestPasswordResetHandler(db, logger));
  app.post('/auth/password-reset/confirm', limited, confirmPasswordResetHandler(db, logger));
}

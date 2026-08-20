import { requireManager } from '../../middleware/requireAdmin.js';

const safeAdmin = (user) => ({ id: user.id, email: user.email, name: user.name, role: user.role });
const regenerate = (req) => new Promise((resolve, reject) => req.session.regenerate((error) => error ? reject(error) : resolve()));
const save = (req) => new Promise((resolve, reject) => req.session.save((error) => error ? reject(error) : resolve()));

export function createAdminLoginHandler(AdminUser, logger = console) {
  return async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password || email.length > 128 || password.length > 256) {
      return res.status(400).json({ ok: false, error: 'validation_error', message: 'Укажите email и пароль' });
    }
    try {
      const user = await AdminUser.findOne({ where: { email, is_active: true }, attributes: ['id', 'email', 'name', 'role', 'is_active', 'password_hash'] });
      // The manager SPA has an administrator-only feature set. Do not create a
      // session which will immediately fail on its primary privileged routes.
      const valid = Boolean(user && user.role === 'admin' && await user.verifyPassword(password));
      if (!valid) return res.status(401).json({ ok: false, error: 'invalid_credentials', message: 'Неверный email или пароль' });
      await regenerate(req);
      req.session.adminUser = safeAdmin(user);
      await save(req);
      logger.info?.({ adminId: user.id, role: user.role }, 'Admin session created');
      return res.json({ ok: true, admin: safeAdmin(user) });
    } catch (error) {
      logger.error?.({ error: error.message }, 'Admin login failed');
      return res.status(500).json({ ok: false, error: 'server_error', message: 'Не удалось выполнить вход' });
    }
  };
}

export function adminMeHandler(req, res) {
  return res.json({ ok: true, admin: safeAdmin(req.user) });
}

export function adminLogoutHandler(logger = console) {
  return async (req, res) => {
    if (!req.session?.adminUser) return res.status(204).send();
    try {
      delete req.session.adminUser;
      await save(req);
      logger.info?.({ adminId: req.user?.id || null }, 'Admin session removed');
      return res.status(204).send();
    } catch (error) {
      logger.error?.({ error: error.message }, 'Admin logout failed');
      return res.status(500).json({ ok: false, error: 'server_error', message: 'Не удалось завершить сеанс' });
    }
  };
}

export function mountAdminAuthRoutes(app, { AdminUser, logger, rateLimiter }) {
  const limited = rateLimiter || ((_req, _res, next) => next());
  app.post('/auth/admin/login', limited, createAdminLoginHandler(AdminUser, logger));
  app.get('/auth/admin/me', requireManager, adminMeHandler);
  app.post('/auth/admin/logout', adminLogoutHandler(logger));
}

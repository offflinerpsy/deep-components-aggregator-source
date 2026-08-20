/** Shared authorization for manager API sessions.
 * A normal Passport user cannot inherit manager permissions accidentally.
 */
function sessionAdmin(req) {
  const user = req.session?.adminUser;
  if (!user || !user.id || !['admin', 'moderator'].includes(user.role)) return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

function rejectUnauthenticated(res) {
  res.setHeader('WWW-Authenticate', 'Bearer realm="Admin API"');
  return res.status(401).json({ error: 'Unauthorized', message: 'Требуется вход в панель управления' });
}

export function requireManager(req, res, next) {
  const user = sessionAdmin(req);
  if (user) {
    req.user = user;
    return next();
  }
  // Existing AdminJS requests carry their own authenticated session. Only a
  // role explicitly marked admin/moderator is accepted.
  const adminJs = req.session?.adminUser;
  if (adminJs && ['admin', 'moderator'].includes(adminJs.role)) {
    req.user = { id: adminJs.id, email: adminJs.email, name: adminJs.name, role: adminJs.role };
    return next();
  }
  return rejectUnauthenticated(res);
}

export function requireAdmin(req, res, next) {
  const manager = sessionAdmin(req);
  if (manager) {
    if (manager.role !== 'admin') return res.status(403).json({ error: 'Forbidden', message: 'Требуются права администратора' });
    req.user = manager;
    return next();
  }
  // Backward-compatible support for an explicitly admin Passport principal.
  // Never combine identities: a moderator session cannot piggyback a user role.
  const passportUser = req.isAuthenticated?.() ? req.user : null;
  if (passportUser?.role === 'admin') return next();
  if (passportUser) return res.status(403).json({ error: 'Forbidden', message: 'Требуются права администратора' });
  return rejectUnauthenticated(res);
}

export function checkAdmin(req, _res, next) {
  const manager = sessionAdmin(req);
  const passportUser = req.isAuthenticated?.() ? req.user : null;
  req.isAdmin = manager?.role === 'admin' || passportUser?.role === 'admin';
  if (manager) req.user = manager;
  next();
}

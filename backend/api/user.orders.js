import { readCustomerOrderView } from '../src/orders/lifecycle.mjs';

export function requireAuth(req, res, next) {
  if (!req.user?.id) {
    return res.status(401).json({ ok: false, error: 'not_authenticated', message: 'Authentication required' });
  }
  return next();
}

function boundedNonNegativeInteger(value, fallback, maximum) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? Math.min(parsed, maximum) : fallback;
}

export function listUserOrdersHandler(db, logger) {
  return (req, res) => {
    const limit = boundedNonNegativeInteger(req.query.limit, 50, 100);
    const offset = boundedNonNegativeInteger(req.query.offset, 0, 100000);
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    const where = status ? 'WHERE user_id = ? AND status = ?' : 'WHERE user_id = ?';
    const params = status ? [req.user.id, status] : [req.user.id];
    const ids = db.prepare(`SELECT id FROM orders ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);
    const total = db.prepare(`SELECT COUNT(*) AS total FROM orders ${where}`).get(...params).total;
    const orders = ids.map(({ id }) => readCustomerOrderView(db, id, req.user.id)).filter(Boolean);
    logger?.info?.({ userId: req.user.id, count: orders.length, total }, 'User lifecycle orders requested');
    return res.json({
      ok: true,
      orders,
      pagination: { total, limit, offset, has_more: offset + orders.length < total }
    });
  };
}

export function getUserOrderHandler(db, logger) {
  return (req, res) => {
    if (typeof req.params.id !== 'string' || req.params.id.length !== 36) {
      return res.status(400).json({ ok: false, error: 'invalid_id' });
    }
    const order = readCustomerOrderView(db, req.params.id, req.user.id);
    if (!order) {
      logger?.warn?.({ userId: req.user.id, orderId: req.params.id }, 'User order denied or not found');
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    return res.json({ ok: true, order });
  };
}

export function mountUserOrderRoutes(app, db, logger) {
  app.get('/api/user/orders', requireAuth, listUserOrdersHandler(db, logger));
  app.get('/api/user/orders/:id', requireAuth, getUserOrderHandler(db, logger));
}

export default { requireAuth, listUserOrdersHandler, getUserOrderHandler, mountUserOrderRoutes };

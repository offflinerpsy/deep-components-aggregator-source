import { requireManager } from '../../middleware/requireAdmin.js';

function numberInRange(value, fallback, max) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) ? Math.max(0, Math.min(number, max)) : fallback;
}

export function writeAuditEvent(db, { actor = null, action, entityType, entityId = null, details = null }) {
  db.prepare(`INSERT INTO audit_events (id, created_at, actor_id, actor_role, action, entity_type, entity_id, details)
    VALUES (lower(hex(randomblob(16))), ?, ?, ?, ?, ?, ?, ?)`)
    .run(Date.now(), actor?.id ?? null, actor?.role ?? null, action, entityType, entityId == null ? null : String(entityId), details ? JSON.stringify(details) : null);
}

function withoutSupplierCost(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  const { supplier_cost_unit_rub, base_price_rub, ...safe } = snapshot;
  return safe;
}

export function safeOrder(row, includeSupplierCost) {
  let pricing_snapshot = null;
  try { pricing_snapshot = row.pricing_snapshot ? JSON.parse(row.pricing_snapshot) : null; } catch { /* invalid historic snapshot */ }
  return {
    id: row.id, order_code: row.order_code, mpn: row.mpn, manufacturer: row.manufacturer, qty: row.qty,
    status: row.status, created_at: row.created_at, updated_at: row.updated_at,
    pricing_snapshot: includeSupplierCost ? pricing_snapshot : withoutSupplierCost(pricing_snapshot)
  };
}

export function mountAdminManagementRoutes(app, db) {
  app.get('/api/admin/dashboard', requireManager, (req, res) => {
    const orders = db.prepare(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) AS processing,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed FROM orders`).get();
    const clients = db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN email_verified = 1 THEN 1 ELSE 0 END) AS verified FROM users').get();
    const unread = db.prepare('SELECT COUNT(*) AS total FROM admin_notifications WHERE read_at IS NULL').get();
    const recent = db.prepare('SELECT id, order_code, mpn, manufacturer, qty, status, created_at, updated_at, pricing_snapshot FROM orders ORDER BY created_at DESC LIMIT 8').all();
    const orderTotals = { total: orders.total || 0, pending: orders.pending || 0, processing: orders.processing || 0, completed: orders.completed || 0 };
    const clientTotals = { total: clients.total || 0, verified: clients.verified || 0 };
    res.json({
      ok: true,
      orders: orderTotals,
      clients: clientTotals,
      totals: { orders: orderTotals.total, pending: orderTotals.pending, processing: orderTotals.processing, completed: orderTotals.completed, clients: clientTotals.total, verified_clients: clientTotals.verified },
      unread_notifications: unread.total || 0,
      recent_orders: recent.map((row) => safeOrder(row, req.user?.role === 'admin'))
    });
  });

  app.get('/api/admin/clients', requireManager, (req, res) => {
    const limit = numberInRange(req.query.limit, 25, 100) || 25;
    const offset = numberInRange(req.query.offset, 0, 100000);
    const q = String(req.query.q || '').trim().slice(0, 128);
    const where = q ? 'WHERE email LIKE ? OR name LIKE ?' : '';
    const params = q ? [`%${q}%`, `%${q}%`] : [];
    const total = db.prepare(`SELECT COUNT(*) AS total FROM users ${where}`).get(...params).total;
    const rows = db.prepare(`SELECT u.id, u.email, u.name, u.provider, u.email_verified, u.created_at, u.updated_at,
      COUNT(o.id) AS orders_count, MAX(o.created_at) AS last_order_at
      FROM users u LEFT JOIN orders o ON o.user_id = u.id
      ${q ? 'WHERE u.email LIKE ? OR u.name LIKE ?' : ''}
      GROUP BY u.id ORDER BY u.created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
    res.json({ ok: true, clients: rows, pagination: { total, limit, offset, has_more: offset + rows.length < total } });
  });

  app.get('/api/admin/clients/:id', requireManager, (req, res) => {
    const client = db.prepare('SELECT id, email, name, provider, email_verified, created_at, updated_at FROM users WHERE id = ?').get(req.params.id);
    if (!client) return res.status(404).json({ ok: false, error: 'not_found', message: 'Клиент не найден' });
    const rows = db.prepare('SELECT id, order_code, mpn, manufacturer, qty, status, created_at, updated_at, pricing_snapshot FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').all(client.id);
    res.json({ ok: true, client: { ...client, orders: rows.map((row) => safeOrder(row, req.user?.role === 'admin')) } });
  });

  app.get('/api/admin/audit-events', requireManager, (req, res) => {
    const limit = numberInRange(req.query.limit, 50, 100) || 50;
    const offset = numberInRange(req.query.offset, 0, 100000);
    const total = db.prepare('SELECT COUNT(*) AS total FROM audit_events').get().total;
    const rows = db.prepare('SELECT id, created_at, actor_id, actor_role, action, entity_type, entity_id, details FROM audit_events ORDER BY created_at DESC LIMIT ? OFFSET ?').all(limit, offset)
      .map((row) => ({ ...row, details: (() => { try { return row.details ? JSON.parse(row.details) : null; } catch { return null; } })() }));
    res.json({ ok: true, events: rows, pagination: { total, limit, offset, has_more: offset + rows.length < total } });
  });
}

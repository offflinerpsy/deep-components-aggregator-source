import { writeAuditEvent } from '../api/admin-management.mjs';

export function changeOrderStatus(db, { id, status, comment = null, actor = null }) {
  const order = db.prepare('SELECT id, status, status_history FROM orders WHERE id = ?').get(id);
  if (!order) return { found: false };
  let history = [];
  try { history = order.status_history ? JSON.parse(order.status_history) : []; } catch { history = []; }
  const now = Date.now();
  const entry = { ts: new Date(now).toISOString(), status, comment: comment || null, admin_id: actor?.id || null };
  const tx = db.transaction(() => {
    db.prepare('UPDATE orders SET status = ?, updated_at = ?, status_comment = ?, status_history = ? WHERE id = ?')
      .run(status, now, comment || null, JSON.stringify([...history, entry]), id);
    writeAuditEvent(db, { actor, action: 'order.status_changed', entityType: 'order', entityId: id, details: { from: order.status, to: status, has_comment: Boolean(comment) } });
  });
  tx();
  return { found: true, oldStatus: order.status, updated_at: now };
}

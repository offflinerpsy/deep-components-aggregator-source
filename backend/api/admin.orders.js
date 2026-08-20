import { requireAdmin, requireManager } from '../middleware/requireAdmin.js';
import { updateOrdersByStatusGauge } from '../metrics/registry.js';
import {
  INTERNAL_STATUSES,
  openOrderIssue,
  orderNextDueAt,
  orderSla,
  readManagerOrderView,
  resolveOrderIssue,
  transitionOrderItemLifecycle,
  transitionOrderLifecycle,
  upsertShipment
} from '../src/orders/lifecycle.mjs';

const LEGACY_STATUS = Object.freeze({
  pending: 'NEW_ORDER',
  processing: 'ORDER_REVIEW',
  completed: 'ORDER_CLOSED',
  cancelled: 'ORDER_CANCELLED'
});

function boundedNonNegativeInteger(value, fallback, maximum) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? Math.min(parsed, maximum) : fallback;
}

function validOrderId(value) {
  return typeof value === 'string' && value.length === 36;
}

function respondLifecycleError(res, error) {
  const status = error.code === 'not_found' ? 404 : error.code === 'conflict' ? 409 : 400;
  res.status(status).json({
    ok: false,
    error: error.code === 'conflict' ? 'lifecycle_conflict' : (error.code || 'lifecycle_error'),
    message: error.message
  });
}

function matchesManagerFilters(db, order, filters) {
  const query = String(filters.q || '').trim().toLowerCase();
  const dueAt = orderNextDueAt(db, order);
  if (filters.status && order.status !== filters.status) return false;
  if (filters.internal_status && order.internal_status !== filters.internal_status) return false;
  if (filters.assignee_id && order.assignee_id !== filters.assignee_id) return false;
  if (String(filters.requires_action || '') === '1' && !order.requires_action) return false;
  if (filters.sla && orderSla(db, order) !== filters.sla) return false;
  if (filters.action_due_before && (dueAt === undefined || dueAt > Number(filters.action_due_before))) return false;
  if (filters.from && order.created_at < Number(filters.from)) return false;
  if (filters.to && order.created_at > Number(filters.to)) return false;
  if (query) {
    const haystack = [order.mpn, order.manufacturer, order.customer_name]
      .map((value) => String(value || '').toLowerCase());
    if (!haystack.some((value) => value.includes(query))) return false;
  }
  return true;
}

/** Filters before pagination so the returned total describes the filter set. */
export function queryManagerOrders(db, filters = {}) {
  const ids = db.prepare('SELECT id FROM orders ORDER BY created_at DESC, id DESC').all();
  return ids
    .map(({ id }) => readManagerOrderView(db, id))
    .filter(Boolean)
    .filter((order) => matchesManagerFilters(db, order, filters))
    .map((order) => ({ ...order, sla: orderSla(db, order) }));
}

export function listOrdersHandler(db, logger) {
  return (req, res) => {
    try {
      const limit = boundedNonNegativeInteger(req.query.limit, 50, 100) || 50;
      const offset = boundedNonNegativeInteger(req.query.offset, 0, 100000);
      const filtered = queryManagerOrders(db, req.query);
      const orders = filtered.slice(offset, offset + limit);
      logger?.info?.({ filters: req.query, count: orders.length, total: filtered.length }, 'Admin lifecycle orders listed');
      res.json({
        ok: true,
        orders,
        pagination: {
          total: filtered.length,
          limit,
          offset,
          has_more: offset + orders.length < filtered.length
        }
      });
    } catch (error) {
      respondLifecycleError(res, error);
    }
  };
}

export function getOrderHandler(db) {
  return (req, res) => {
    if (!validOrderId(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_id' });
    try {
      const order = readManagerOrderView(db, req.params.id, req.user);
      if (!order) return res.status(404).json({ ok: false, error: 'not_found' });
      return res.json({ ok: true, order: { ...order, sla: orderSla(db, order) } });
    } catch (error) {
      return respondLifecycleError(res, error);
    }
  };
}

function lifecycleHandler(db, handler) {
  return (req, res) => {
    if (!validOrderId(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_id' });
    try {
      const order = handler({
        ...req.body,
        order_id: req.params.id,
        item_id: req.params.itemId,
        issue_id: req.params.issueId,
        shipment_id: req.params.shipmentId,
        actor: req.user
      });
      updateOrdersByStatusGauge(db);
      return res.json({ ok: true, order });
    } catch (error) {
      return respondLifecycleError(res, error);
    }
  };
}

/**
 * The old four-status endpoint intentionally has no notification side effect.
 * It remains a compatibility adapter only and sends the mutation through the
 * audited lifecycle module.
 */
export function updateOrderHandler(db) {
  return (req, res) => {
    if (!validOrderId(req.params.id)) return res.status(400).json({ ok: false, error: 'invalid_id' });
    const internalStatus = LEGACY_STATUS[req.body?.status];
    if (!internalStatus) return res.status(400).json({ ok: false, error: 'validation_error' });

    const order = db.prepare('SELECT lifecycle_revision FROM orders WHERE id = ?').get(req.params.id);
    if (!order) return res.status(404).json({ ok: false, error: 'not_found' });
    try {
      const updated = transitionOrderLifecycle(db, {
        order_id: req.params.id,
        internal_status: internalStatus,
        expected_revision: order.lifecycle_revision,
        // Historic `comment` was customer-visible. It never becomes an internal note.
        customer_message: typeof req.body?.comment === 'string' ? req.body.comment : null,
        actor: req.user
      });
      updateOrdersByStatusGauge(db);
      return res.json({
        ok: true,
        orderId: req.params.id,
        status: req.body.status,
        updated_at: updated.updated_at,
        comment: typeof req.body?.comment === 'string' ? req.body.comment : null,
        order: updated
      });
    } catch (error) {
      return respondLifecycleError(res, error);
    }
  };
}

export function mountAdminRoutes(app, db, logger) {
  app.get('/api/admin/orders', requireManager, listOrdersHandler(db, logger));
  app.get('/api/admin/orders/:id', requireManager, getOrderHandler(db));

  app.patch('/api/admin/orders/:id/lifecycle', requireAdmin, lifecycleHandler(db, (command) => transitionOrderLifecycle(db, command)));
  app.patch('/api/admin/orders/:id/items/:itemId/lifecycle', requireAdmin, lifecycleHandler(db, (command) => transitionOrderItemLifecycle(db, command)));
  app.post('/api/admin/orders/:id/issues', requireAdmin, lifecycleHandler(db, (command) => openOrderIssue(db, command)));
  app.patch('/api/admin/orders/:id/issues/:issueId', requireAdmin, lifecycleHandler(db, (command) => resolveOrderIssue(db, command)));
  app.post('/api/admin/orders/:id/shipments', requireAdmin, lifecycleHandler(db, (command) => upsertShipment(db, command)));
  app.patch('/api/admin/orders/:id/shipments/:shipmentId', requireAdmin, lifecycleHandler(db, (command) => upsertShipment(db, command)));

  // Preserve the old URL and response envelope, but lifecycle writes are admin-only.
  app.patch('/api/admin/orders/:id', requireAdmin, updateOrderHandler(db));
}

export { INTERNAL_STATUSES };

export default {
  listOrdersHandler,
  getOrderHandler,
  updateOrderHandler,
  mountAdminRoutes
};

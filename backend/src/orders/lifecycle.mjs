import { randomUUID } from 'node:crypto';

export const INTERNAL_STATUSES = Object.freeze([
  'NEW_ORDER', 'ORDER_REVIEW', 'PRICE_REVIEW', 'AVAILABILITY_REVIEW',
  'PRICE_CHANGED', 'INSUFFICIENT_STOCK', 'SUPPLY_FEASIBILITY_REVIEW',
  'INVOICE_ISSUED', 'AWAITING_PAYMENT', 'PAYMENT_REVIEW', 'PAYMENT_CONFIRMED',
  'READY_FOR_PURCHASE', 'PURCHASE_QUEUED', 'SENT_TO_SUPPLIER',
  'AWAITING_SUPPLIER_CONFIRMATION', 'SUPPLIER_CONFIRMED', 'PARTIALLY_CONFIRMED',
  'BACKORDER', 'SUPPLIER_PICKING', 'READY_FOR_EXPORT',
  'HANDED_TO_INTERNATIONAL_CARRIER', 'EXPORT_TRANSIT', 'TRANSIT_HUB',
  'CUSTOMS_CLEARANCE', 'CUSTOMS_PROBLEM', 'CUSTOMS_RELEASED',
  'DELIVERY_TO_WAREHOUSE', 'WAREHOUSE_RECEIVING', 'WAREHOUSE_INSPECTION',
  'READY_FOR_CUSTOMER', 'HANDED_TO_DOMESTIC_CARRIER', 'DELIVERED',
  'ORDER_CLOSED', 'ORDER_CANCELLED', 'REFUND_IN_PROGRESS', 'REFUNDED'
]);

export const CLIENT_STATUSES = Object.freeze([
  'ORDER_PLACED', 'AWAITING_PAYMENT', 'PAYMENT_RECEIVED', 'PURCHASING',
  'SUPPLIER_CONFIRMED', 'IN_TRANSIT_TO_RUSSIA', 'CUSTOMS_CLEARANCE',
  'AT_OUR_WAREHOUSE', 'OUT_FOR_DELIVERY', 'RECEIVED', 'CANCELLED',
  'REFUND_IN_PROGRESS', 'REFUNDED'
]);

export const ISSUE_CODES = Object.freeze([
  'CUSTOMER_DECISION_REQUIRED', 'ETA_CHANGED', 'PARTIAL_READY',
  'SUPPLIER_API_ERROR', 'PRICE_REFRESH_FAILED', 'STOCK_REFRESH_FAILED',
  'PURCHASE_PRICE_CHANGED', 'OUT_OF_STOCK_AFTER_ORDER', 'PAYMENT_ERROR',
  'TRACKING_ERROR', 'MANUAL_PROCESSING_REQUIRED'
]);

const PUBLIC_SIGNALS = new Set([
  'CUSTOMER_DECISION_REQUIRED', 'ETA_CHANGED', 'PARTIAL_READY'
]);

const TERMINAL_STATUSES = new Set([
  'DELIVERED', 'ORDER_CLOSED', 'ORDER_CANCELLED', 'REFUND_IN_PROGRESS', 'REFUNDED'
]);

const CANCELLATION_STATUSES = new Set([
  'ORDER_CANCELLED', 'REFUND_IN_PROGRESS', 'REFUNDED'
]);

const MANUAL_ACTION_STATUSES = new Set([
  'NEW_ORDER', 'ORDER_REVIEW', 'PRICE_REVIEW', 'AVAILABILITY_REVIEW',
  'PRICE_CHANGED', 'INSUFFICIENT_STOCK', 'SUPPLY_FEASIBILITY_REVIEW',
  'PAYMENT_REVIEW', 'CUSTOMS_PROBLEM', 'WAREHOUSE_RECEIVING',
  'WAREHOUSE_INSPECTION'
]);

const PROBLEM_ISSUES = new Map([
  ['PRICE_CHANGED', 'PURCHASE_PRICE_CHANGED'],
  ['INSUFFICIENT_STOCK', 'OUT_OF_STOCK_AFTER_ORDER'],
  ['CUSTOMS_PROBLEM', 'MANUAL_PROCESSING_REQUIRED']
]);

const CLIENT_TEXT = Object.freeze({
  ORDER_PLACED: ['Заказ принят', 'Мы проверяем условия поставки.'],
  AWAITING_PAYMENT: ['Ожидаем оплату', 'Счёт ожидает оплаты.'],
  PAYMENT_RECEIVED: ['Оплата получена', 'Оплата подтверждена.'],
  PURCHASING: ['Закупаем', 'Передаём заказ поставщику.'],
  SUPPLIER_CONFIRMED: ['Поставщик подтвердил', 'Поставка подтверждена.'],
  IN_TRANSIT_TO_RUSSIA: ['В пути в Россию', 'Заказ следует к нам.'],
  CUSTOMS_CLEARANCE: ['Таможенное оформление', 'Заказ проходит таможенное оформление.'],
  AT_OUR_WAREHOUSE: ['На нашем складе', 'Заказ принят на склад.'],
  OUT_FOR_DELIVERY: ['Передан в доставку', 'Заказ направляется получателю.'],
  RECEIVED: ['Получен', 'Заказ завершён.'],
  CANCELLED: ['Отменён', 'Заказ отменён.'],
  REFUND_IN_PROGRESS: ['Возврат средств', 'Оформляем возврат средств.'],
  REFUNDED: ['Средства возвращены', 'Возврат завершён.']
});

const clientStatusMap = new Map();
const statusRank = new Map(INTERNAL_STATUSES.map((status, index) => [status, index]));

function addStatusMapping(statuses, clientStatus) {
  for (const status of statuses) clientStatusMap.set(status, clientStatus);
}

addStatusMapping(INTERNAL_STATUSES.slice(0, 7), 'ORDER_PLACED');
addStatusMapping(['INVOICE_ISSUED', 'AWAITING_PAYMENT', 'PAYMENT_REVIEW'], 'AWAITING_PAYMENT');
addStatusMapping(['PAYMENT_CONFIRMED'], 'PAYMENT_RECEIVED');
addStatusMapping(['READY_FOR_PURCHASE', 'PURCHASE_QUEUED', 'SENT_TO_SUPPLIER', 'AWAITING_SUPPLIER_CONFIRMATION'], 'PURCHASING');
addStatusMapping(['SUPPLIER_CONFIRMED', 'PARTIALLY_CONFIRMED', 'BACKORDER', 'SUPPLIER_PICKING', 'READY_FOR_EXPORT'], 'SUPPLIER_CONFIRMED');
addStatusMapping(['HANDED_TO_INTERNATIONAL_CARRIER', 'EXPORT_TRANSIT', 'TRANSIT_HUB'], 'IN_TRANSIT_TO_RUSSIA');
addStatusMapping(['CUSTOMS_CLEARANCE', 'CUSTOMS_PROBLEM'], 'CUSTOMS_CLEARANCE');
addStatusMapping(['CUSTOMS_RELEASED', 'DELIVERY_TO_WAREHOUSE', 'WAREHOUSE_RECEIVING', 'WAREHOUSE_INSPECTION', 'READY_FOR_CUSTOMER'], 'AT_OUR_WAREHOUSE');
addStatusMapping(['HANDED_TO_DOMESTIC_CARRIER'], 'OUT_FOR_DELIVERY');
addStatusMapping(['DELIVERED', 'ORDER_CLOSED'], 'RECEIVED');
addStatusMapping(['ORDER_CANCELLED'], 'CANCELLED');
addStatusMapping(['REFUND_IN_PROGRESS'], 'REFUND_IN_PROGRESS');
addStatusMapping(['REFUNDED'], 'REFUNDED');

export function mapInternalToClient(status) {
  return clientStatusMap.get(status) || 'ORDER_PLACED';
}

function lifecycleError(message, code = 'validation_error') {
  return Object.assign(new Error(message), { code });
}

function tableExists(db, table) {
  return Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));
}

function columnExists(db, table, column) {
  if (!tableExists(db, table)) return false;
  return db.prepare(`PRAGMA table_info(${table})`).all().some((entry) => entry.name === column);
}

function addOrderColumn(db, column, definition) {
  if (!columnExists(db, 'orders', column)) {
    db.exec(`ALTER TABLE orders ADD COLUMN ${column} ${definition}`);
  }
}

function addTableColumn(db, table, column, definition) {
  if (!columnExists(db, table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function parseJson(value, fallback = null) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function nullableEpoch(value, name) {
  if (value === undefined || value === null) return null;
  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric) || numeric < 0 || numeric > 4102444800000) {
    throw lifecycleError(`invalid_${name}`);
  }
  return numeric;
}

function nullableText(value, name, maxLength = 2000) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length > maxLength) throw lifecycleError(`invalid_${name}`);
  return value;
}

function legacyInternalStatus(order) {
  if (order.status === 'completed') return 'ORDER_CLOSED';
  if (order.status === 'cancelled') return 'ORDER_CANCELLED';
  if (order.status === 'processing') return 'ORDER_REVIEW';
  return order.internal_status || 'NEW_ORDER';
}

function legacyStatus(internalStatus) {
  if (['DELIVERED', 'ORDER_CLOSED'].includes(internalStatus)) return 'completed';
  if (CANCELLATION_STATUSES.has(internalStatus)) return 'cancelled';
  if (['NEW_ORDER', 'ORDER_REVIEW', 'PRICE_REVIEW', 'AVAILABILITY_REVIEW', 'PRICE_CHANGED', 'INSUFFICIENT_STOCK', 'SUPPLY_FEASIBILITY_REVIEW'].includes(internalStatus)) return 'pending';
  return 'processing';
}

/**
 * Makes the legacy SQLite schema safe for the V2 module. It is deliberately
 * schema-introspective because the deployment target contains production
 * databases created by multiple historical migration paths.
 */
export function ensureOrderLifecycleSchema(db) {
  if (!tableExists(db, 'orders')) return;

  const orderColumns = {
    internal_status: "TEXT NOT NULL DEFAULT 'NEW_ORDER'",
    lifecycle_revision: 'INTEGER NOT NULL DEFAULT 0',
    client_status_override: 'TEXT',
    client_status_updated_at: 'INTEGER',
    forecast_start_at: 'INTEGER',
    forecast_end_at: 'INTEGER',
    forecast_kind: 'TEXT',
    forecast_updated_at: 'INTEGER',
    forecast_changed_at: 'INTEGER',
    planned_completion_at: 'INTEGER',
    deadline_at: 'INTEGER',
    actual_completion_at: 'INTEGER',
    next_action_at: 'INTEGER',
    next_action: 'TEXT',
    assignee_id: 'TEXT'
  };
  for (const [column, definition] of Object.entries(orderColumns)) addOrderColumn(db, column, definition);

  db.exec(`
    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      line_number INTEGER NOT NULL CHECK(line_number > 0),
      mpn TEXT NOT NULL,
      manufacturer TEXT NOT NULL,
      requested_qty INTEGER NOT NULL CHECK(requested_qty > 0),
      pricing_snapshot TEXT,
      dealer_links TEXT,
      confirmed_qty INTEGER NOT NULL DEFAULT 0 CHECK(confirmed_qty >= 0),
      backorder_qty INTEGER NOT NULL DEFAULT 0 CHECK(backorder_qty >= 0),
      cancelled_qty INTEGER NOT NULL DEFAULT 0 CHECK(cancelled_qty >= 0),
      internal_status TEXT NOT NULL DEFAULT 'NEW_ORDER',
      client_status_override TEXT,
      forecast_start_at INTEGER,
      forecast_end_at INTEGER,
      forecast_kind TEXT,
      forecast_updated_at INTEGER,
      forecast_changed_at INTEGER,
      planned_completion_at INTEGER,
      deadline_at INTEGER,
      actual_completion_at INTEGER,
      next_action_at INTEGER,
      next_action TEXT,
      assignee_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(order_id, line_number),
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_stage_events (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      order_item_id TEXT,
      from_internal_status TEXT,
      to_internal_status TEXT NOT NULL,
      mapped_client_status TEXT NOT NULL,
      client_status_override TEXT,
      internal_note TEXT,
      customer_message TEXT,
      planned_completion_at INTEGER,
      deadline_at INTEGER,
      actual_completion_at INTEGER,
      next_action_at INTEGER,
      next_action TEXT,
      assignee_id TEXT,
      forecast_start_at INTEGER,
      forecast_end_at INTEGER,
      forecast_kind TEXT,
      previous_forecast_start_at INTEGER,
      previous_forecast_end_at INTEGER,
      previous_forecast_kind TEXT,
      actor_id TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY(order_item_id) REFERENCES order_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_issues (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      order_item_id TEXT,
      code TEXT NOT NULL,
      severity TEXT NOT NULL,
      public_signal TEXT,
      customer_message TEXT,
      internal_note TEXT,
      assignee_id TEXT,
      action_deadline_at INTEGER,
      opened_at INTEGER NOT NULL,
      resolved_at INTEGER,
      resolved_by TEXT,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY(order_item_id) REFERENCES order_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('international', 'domestic')),
      carrier TEXT,
      tracking_number TEXT,
      tracking_url TEXT,
      forecast_start_at INTEGER,
      forecast_end_at INTEGER,
      forecast_kind TEXT,
      shipped_at INTEGER,
      delivered_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shipment_items (
      shipment_id TEXT NOT NULL,
      order_item_id TEXT NOT NULL,
      qty INTEGER NOT NULL CHECK(qty > 0),
      PRIMARY KEY(shipment_id, order_item_id),
      FOREIGN KEY(shipment_id) REFERENCES shipments(id) ON DELETE CASCADE,
      FOREIGN KEY(order_item_id) REFERENCES order_items(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_order_items_order_status ON order_items(order_id, internal_status);
    CREATE INDEX IF NOT EXISTS idx_order_items_deadline ON order_items(deadline_at);
    CREATE INDEX IF NOT EXISTS idx_orders_internal_status ON orders(internal_status);
    CREATE INDEX IF NOT EXISTS idx_orders_deadline ON orders(deadline_at);
    CREATE INDEX IF NOT EXISTS idx_orders_assignee ON orders(assignee_id);
    CREATE INDEX IF NOT EXISTS idx_order_issues_active_deadline ON order_issues(resolved_at, action_deadline_at);
    CREATE INDEX IF NOT EXISTS idx_shipments_order_tracking ON shipments(order_id, tracking_number);
  `);

  for (const [column, definition] of Object.entries({
    pricing_snapshot: 'TEXT',
    dealer_links: 'TEXT'
  })) addTableColumn(db, 'order_items', column, definition);

  for (const [column, definition] of Object.entries({
    forecast_start_at: 'INTEGER', forecast_end_at: 'INTEGER', forecast_kind: 'TEXT',
    previous_forecast_start_at: 'INTEGER', previous_forecast_end_at: 'INTEGER',
    previous_forecast_kind: 'TEXT'
  })) addTableColumn(db, 'order_stage_events', column, definition);

  const missingItems = db.prepare(`
    SELECT id, mpn, manufacturer, qty, pricing_snapshot, dealer_links,
      internal_status, status, created_at, updated_at
    FROM orders
    WHERE NOT EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = orders.id)
  `).all();

  const updateLegacyProjection = db.prepare(`
    UPDATE orders
    SET internal_status = CASE status
      WHEN 'completed' THEN 'ORDER_CLOSED'
      WHEN 'cancelled' THEN 'ORDER_CANCELLED'
      WHEN 'processing' THEN 'ORDER_REVIEW'
      ELSE COALESCE(NULLIF(internal_status, ''), 'NEW_ORDER')
    END
    WHERE id = ?
  `);
  const insertItem = db.prepare(`
    INSERT INTO order_items (
      id, order_id, line_number, mpn, manufacturer, requested_qty,
      pricing_snapshot, dealer_links, internal_status, created_at, updated_at
    ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.transaction((rows) => {
    for (const order of rows) {
      const internalStatus = legacyInternalStatus(order);
      updateLegacyProjection.run(order.id);
      // Preserve the legacy serialized values byte-for-byte. Do not parse them.
      insertItem.run(
        randomUUID(), order.id, order.mpn, order.manufacturer,
        order.qty, order.pricing_snapshot ?? null, order.dealer_links ?? null,
        internalStatus, order.created_at, order.updated_at
      );
    }
  })(missingItems);
}

function validateTransition(command) {
  if (!INTERNAL_STATUSES.includes(command.internal_status)) throw lifecycleError('invalid_internal_status');
  if (hasOwn(command, 'client_status_override') && command.client_status_override !== null && !CLIENT_STATUSES.includes(command.client_status_override)) {
    throw lifecycleError('invalid_client_status_override');
  }
  for (const key of ['forecast_start_at', 'forecast_end_at', 'planned_completion_at', 'deadline_at', 'actual_completion_at', 'next_action_at']) {
    if (hasOwn(command, key)) nullableEpoch(command[key], key);
  }
}

function transitionValues(command, current, now) {
  const values = {};
  const forecastKeys = ['forecast_start_at', 'forecast_end_at', 'forecast_kind'];
  const changesForecast = forecastKeys.some((key) => hasOwn(command, key));

  for (const key of ['client_status_override', 'forecast_start_at', 'forecast_end_at', 'forecast_kind', 'planned_completion_at', 'deadline_at', 'actual_completion_at', 'next_action_at', 'next_action', 'assignee_id']) {
    values[key] = hasOwn(command, key)
      ? (key.endsWith('_at') ? nullableEpoch(command[key], key) : nullableText(command[key], key))
      : (current[key] ?? null);
  }

  if (values.forecast_start_at !== null && values.forecast_end_at !== null && values.forecast_start_at > values.forecast_end_at) {
    throw lifecycleError('invalid_forecast_range');
  }

  const hadForecast = current.forecast_start_at !== null || current.forecast_end_at !== null || current.forecast_kind !== null;
  const forecastChanged = changesForecast && hadForecast && (
    values.forecast_start_at !== current.forecast_start_at ||
    values.forecast_end_at !== current.forecast_end_at ||
    values.forecast_kind !== current.forecast_kind
  );

  values.forecast_updated_at = changesForecast ? now : (current.forecast_updated_at ?? null);
  values.forecast_changed_at = forecastChanged ? now : (current.forecast_changed_at ?? null);
  values.previous_forecast = {
    start: current.forecast_start_at ?? null,
    end: current.forecast_end_at ?? null,
    kind: current.forecast_kind ?? null
  };
  return values;
}

function requireExpectedRevision(command) {
  if (!Number.isInteger(command.expected_revision) || command.expected_revision < 0) {
    throw lifecycleError('expected_revision_required');
  }
}

function claimRevision(db, orderId, expectedRevision) {
  const result = db.prepare(`
    UPDATE orders
    SET lifecycle_revision = lifecycle_revision + 1
    WHERE id = ? AND lifecycle_revision = ?
  `).run(orderId, expectedRevision);
  if (result.changes !== 1) throw lifecycleError('lifecycle_conflict', 'conflict');
}

function verifyTerminalReopen(currentStatus, nextStatus, command) {
  if (!TERMINAL_STATUSES.has(currentStatus) || TERMINAL_STATUSES.has(nextStatus)) return;
  if (command.allow_reopen !== true || command.actor?.role !== 'admin' || !String(command.internal_note || '').trim()) {
    throw lifecycleError('terminal_reopen_requires_admin_note', 'terminal_reopen');
  }
}

function assertItemScope(db, orderId, itemId) {
  if (!itemId) return null;
  const item = db.prepare('SELECT * FROM order_items WHERE id = ? AND order_id = ?').get(itemId, orderId);
  if (!item) throw lifecycleError('order_item_not_found', 'not_found');
  return item;
}

function assertIssueInput(command) {
  if (!ISSUE_CODES.includes(command.code)) throw lifecycleError('invalid_issue_code');
  if (!['low', 'normal', 'high', 'critical'].includes(command.severity || 'normal')) throw lifecycleError('invalid_issue_severity');
  if (command.public_signal !== null && command.public_signal !== undefined && !PUBLIC_SIGNALS.has(command.public_signal)) {
    throw lifecycleError('invalid_public_signal');
  }
  if (hasOwn(command, 'action_deadline_at')) nullableEpoch(command.action_deadline_at, 'action_deadline_at');
}

function resolveIssuePublicSignal(command) {
  if (command.public_signal !== undefined) return command.public_signal;
  return PUBLIC_SIGNALS.has(command.code) ? command.code : null;
}

function assertTrackingUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048) throw lifecycleError('invalid_tracking_url');
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protocol');
  } catch {
    throw lifecycleError('invalid_tracking_url');
  }
  return value;
}

function assertShipmentItems(db, orderId, shipmentId, items) {
  if (!Array.isArray(items)) return;
  const seen = new Set();
  for (const entry of items) {
    if (!entry || typeof entry !== 'object') throw lifecycleError('invalid_shipment_item');
    if (seen.has(entry.order_item_id)) throw lifecycleError('duplicate_shipment_item');
    seen.add(entry.order_item_id);
    const item = assertItemScope(db, orderId, entry.order_item_id);
    const quantity = Number(entry.qty);
    if (!Number.isInteger(quantity) || quantity <= 0) throw lifecycleError('invalid_shipment_quantity');
    const alreadyAssigned = db.prepare(`
      SELECT COALESCE(SUM(shipment_items.qty), 0) AS qty
      FROM shipment_items
      JOIN shipments ON shipments.id = shipment_items.shipment_id
      WHERE shipments.order_id = ? AND shipment_items.order_item_id = ? AND shipment_items.shipment_id <> ?
    `).get(orderId, item.id, shipmentId).qty;
    const available = item.requested_qty - item.cancelled_qty - alreadyAssigned;
    if (quantity > available) throw lifecycleError('shipment_quantity_exceeds_available');
  }
}

function writeStageEvent(db, command, fromStatus, orderId, itemId, values, now) {
  db.prepare(`
    INSERT INTO order_stage_events (
      id, order_id, order_item_id, from_internal_status, to_internal_status,
      mapped_client_status, client_status_override, internal_note, customer_message,
      planned_completion_at, deadline_at, actual_completion_at, next_action_at,
      next_action, assignee_id, forecast_start_at, forecast_end_at, forecast_kind,
      previous_forecast_start_at, previous_forecast_end_at, previous_forecast_kind,
      actor_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomUUID(), orderId, itemId, fromStatus, command.internal_status,
    mapInternalToClient(command.internal_status), values.client_status_override,
    nullableText(command.internal_note, 'internal_note', 10000),
    nullableText(command.customer_message, 'customer_message', 4000),
    values.planned_completion_at, values.deadline_at, values.actual_completion_at,
    values.next_action_at, values.next_action, values.assignee_id,
    values.forecast_start_at, values.forecast_end_at, values.forecast_kind,
    values.previous_forecast.start, values.previous_forecast.end, values.previous_forecast.kind,
    command.actor?.id ?? null, now
  );
}

function writeAudit(db, command, action, orderId, details) {
  if (!tableExists(db, 'audit_events')) return;
  db.prepare(`
    INSERT INTO audit_events (
      id, created_at, actor_id, actor_role, action, entity_type, entity_id, details
    ) VALUES (?, ?, ?, ?, ?, 'order', ?, ?)
  `).run(
    randomUUID(), Date.now(), command.actor?.id ?? null, command.actor?.role ?? null,
    action, orderId, JSON.stringify(details)
  );
}

function itemIsActive(item) {
  return !CANCELLATION_STATUSES.has(item.internal_status);
}

function aggregateStatus(items) {
  if (items.length === 0) throw lifecycleError('order_has_no_items', 'integrity_error');
  const activeItems = items.filter(itemIsActive);

  if (activeItems.length === 0) {
    if (items.every((item) => item.internal_status === 'REFUNDED')) return 'REFUNDED';
    if (items.some((item) => item.internal_status === 'REFUND_IN_PROGRESS')) return 'REFUND_IN_PROGRESS';
    return 'ORDER_CANCELLED';
  }

  if (activeItems.every((item) => ['DELIVERED', 'ORDER_CLOSED'].includes(item.internal_status))) {
    return activeItems.every((item) => item.internal_status === 'ORDER_CLOSED') ? 'ORDER_CLOSED' : 'DELIVERED';
  }

  const statuses = activeItems.map((item) => item.internal_status);
  const supplierStarted = statuses.some((status) => (statusRank.get(status) ?? -1) >= (statusRank.get('SUPPLIER_CONFIRMED') ?? Infinity));
  const mixedSupplierState = new Set(statuses).size > 1 || statuses.some((status) => ['BACKORDER', 'INSUFFICIENT_STOCK'].includes(status));
  if (supplierStarted && mixedSupplierState) return 'PARTIALLY_CONFIRMED';

  return activeItems.slice().sort((left, right) => {
    const rankDifference = (statusRank.get(left.internal_status) ?? 0) - (statusRank.get(right.internal_status) ?? 0);
    return rankDifference || left.line_number - right.line_number;
  })[0].internal_status;
}

function deadlineCandidates(db, order) {
  const values = [order.deadline_at, order.next_action_at];
  const items = db.prepare('SELECT deadline_at, next_action_at FROM order_items WHERE order_id = ?').all(order.id);
  const issues = db.prepare('SELECT action_deadline_at FROM order_issues WHERE order_id = ? AND resolved_at IS NULL').all(order.id);
  for (const item of items) values.push(item.deadline_at, item.next_action_at);
  for (const issue of issues) values.push(issue.action_deadline_at);
  return values.filter((value) => Number.isSafeInteger(value) && value >= 0).sort((left, right) => left - right);
}

export function orderSla(db, order, now = Date.now()) {
  const nearest = orderNextDueAt(db, order);
  if (nearest === undefined) return 'on_track';
  if (nearest < now) return 'overdue';
  return nearest - now <= 24 * 60 * 60 * 1000 ? 'due_soon' : 'on_track';
}

export function orderNextDueAt(db, order) {
  return deadlineCandidates(db, order)[0];
}

function aggregateData(db, orderId, now) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY line_number').all(orderId);
  const internalStatus = aggregateStatus(items);
  const unresolvedIssues = db.prepare('SELECT * FROM order_issues WHERE order_id = ? AND resolved_at IS NULL').all(orderId);
  const requiresAction = unresolvedIssues.length > 0 ||
    items.some((item) => MANUAL_ACTION_STATUSES.has(item.internal_status)) ||
    MANUAL_ACTION_STATUSES.has(internalStatus) ||
    deadlineCandidates(db, order).some((deadline) => deadline <= now);

  const activeItems = items.filter(itemIsActive);
  const itemStarts = activeItems.map((item) => item.forecast_start_at).filter(Number.isSafeInteger);
  const itemEnds = activeItems.map((item) => item.forecast_end_at).filter(Number.isSafeInteger);
  const shipmentForecast = db.prepare(`
    SELECT MIN(forecast_start_at) AS start_at, MAX(forecast_end_at) AS end_at
    FROM shipments WHERE order_id = ?
  `).get(orderId);
  const forecastStart = order.forecast_start_at ?? (itemStarts.length ? Math.min(...itemStarts) : shipmentForecast.start_at ?? null);
  const forecastEnd = order.forecast_end_at ?? (itemEnds.length ? Math.max(...itemEnds) : shipmentForecast.end_at ?? null);

  return { order, internalStatus, requiresAction, items, unresolvedIssues, forecastStart, forecastEnd };
}

function recomputeAggregate(db, orderId, now) {
  const aggregate = aggregateData(db, orderId, now);
  db.prepare(`
    UPDATE orders
    SET internal_status = ?, status = ?, forecast_start_at = ?, forecast_end_at = ?, updated_at = ?
    WHERE id = ?
  `).run(
    aggregate.internalStatus,
    legacyStatus(aggregate.internalStatus),
    aggregate.forecastStart,
    aggregate.forecastEnd,
    now,
    orderId
  );

  return aggregate;
}

function transitionAuditDetails(fromStatus, values) {
  return {
    from_internal_status: fromStatus,
    forecast_before: values.previous_forecast,
    forecast_after: {
      start: values.forecast_start_at,
      end: values.forecast_end_at,
      kind: values.forecast_kind
    }
  };
}

export function transitionOrderLifecycle(db, command) {
  ensureOrderLifecycleSchema(db);
  requireExpectedRevision(command);
  validateTransition(command);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(command.order_id);
  if (!order) throw lifecycleError('not_found', 'not_found');
  verifyTerminalReopen(order.internal_status, command.internal_status, command);
  const now = Date.now();
  const values = transitionValues(command, order, now);

  db.transaction(() => {
    claimRevision(db, order.id, command.expected_revision);
    db.prepare(`
      UPDATE orders SET
        internal_status = ?, client_status_override = ?,
        client_status_updated_at = ?, forecast_start_at = ?, forecast_end_at = ?,
        forecast_kind = ?, forecast_updated_at = ?, forecast_changed_at = ?,
        planned_completion_at = ?, deadline_at = ?, actual_completion_at = ?,
        next_action_at = ?, next_action = ?, assignee_id = ?, updated_at = ?
      WHERE id = ?
    `).run(
      command.internal_status, values.client_status_override,
      hasOwn(command, 'client_status_override') ? now : order.client_status_updated_at,
      values.forecast_start_at, values.forecast_end_at, values.forecast_kind,
      values.forecast_updated_at, values.forecast_changed_at,
      values.planned_completion_at, values.deadline_at, values.actual_completion_at,
      values.next_action_at, values.next_action, values.assignee_id, now, order.id
    );
    // An order-level transition is an operational instruction for the whole
    // order. Item-level transitions remain available for deliberate splits.
    // Keeping active lines aligned here makes the aggregate projection stable
    // rather than immediately overwriting the just-recorded order transition.
    db.prepare(`
      UPDATE order_items
      SET internal_status = ?, updated_at = ?
      WHERE order_id = ? AND internal_status NOT IN ('ORDER_CANCELLED', 'REFUND_IN_PROGRESS', 'REFUNDED')
    `).run(command.internal_status, now, order.id);
    writeStageEvent(db, command, order.internal_status, order.id, null, values, now);
    const issueCode = PROBLEM_ISSUES.get(command.internal_status);
    if (issueCode) {
      db.prepare(`
        INSERT INTO order_issues (id, order_id, code, severity, internal_note, opened_at)
        SELECT ?, ?, ?, 'high', ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM order_issues WHERE order_id = ? AND order_item_id IS NULL AND code = ? AND resolved_at IS NULL
        )
      `).run(randomUUID(), order.id, issueCode, nullableText(command.internal_note, 'internal_note', 10000), now, order.id, issueCode);
    }
    recomputeAggregate(db, order.id, now);
    writeAudit(
      db, command,
      TERMINAL_STATUSES.has(order.internal_status) && !TERMINAL_STATUSES.has(command.internal_status) ? 'order.reopened' : 'order.lifecycle_transitioned',
      order.id, transitionAuditDetails(order.internal_status, values)
    );
  })();
  return readManagerOrderView(db, order.id, command.actor);
}

export function transitionOrderItemLifecycle(db, command) {
  ensureOrderLifecycleSchema(db);
  requireExpectedRevision(command);
  validateTransition(command);
  const item = assertItemScope(db, command.order_id, command.item_id);
  verifyTerminalReopen(item.internal_status, command.internal_status, command);
  const now = Date.now();
  const values = transitionValues(command, item, now);

  db.transaction(() => {
    claimRevision(db, command.order_id, command.expected_revision);
    db.prepare(`
      UPDATE order_items SET
        internal_status = ?, client_status_override = ?, forecast_start_at = ?,
        forecast_end_at = ?, forecast_kind = ?, forecast_updated_at = ?,
        forecast_changed_at = ?, planned_completion_at = ?, deadline_at = ?,
        actual_completion_at = ?, next_action_at = ?, next_action = ?, assignee_id = ?, updated_at = ?
      WHERE id = ? AND order_id = ?
    `).run(
      command.internal_status, values.client_status_override,
      values.forecast_start_at, values.forecast_end_at, values.forecast_kind,
      values.forecast_updated_at, values.forecast_changed_at,
      values.planned_completion_at, values.deadline_at, values.actual_completion_at,
      values.next_action_at, values.next_action, values.assignee_id, now,
      item.id, command.order_id
    );
    writeStageEvent(db, command, item.internal_status, command.order_id, item.id, values, now);
    const issueCode = PROBLEM_ISSUES.get(command.internal_status);
    if (issueCode) {
      db.prepare(`
        INSERT INTO order_issues (id, order_id, order_item_id, code, severity, internal_note, opened_at)
        SELECT ?, ?, ?, ?, 'high', ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM order_issues WHERE order_id = ? AND order_item_id = ? AND code = ? AND resolved_at IS NULL
        )
      `).run(randomUUID(), command.order_id, item.id, issueCode, nullableText(command.internal_note, 'internal_note', 10000), now, command.order_id, item.id, issueCode);
    }
    recomputeAggregate(db, command.order_id, now);
    writeAudit(
      db, command,
      TERMINAL_STATUSES.has(item.internal_status) && !TERMINAL_STATUSES.has(command.internal_status) ? 'order.reopened' : 'order.item_lifecycle_transitioned',
      command.order_id, { item_id: item.id, ...transitionAuditDetails(item.internal_status, values) }
    );
  })();
  return readManagerOrderView(db, command.order_id, command.actor);
}

export function openOrderIssue(db, command) {
  ensureOrderLifecycleSchema(db);
  requireExpectedRevision(command);
  assertIssueInput(command);
  const publicSignal = resolveIssuePublicSignal(command);
  const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(command.order_id);
  if (!order) throw lifecycleError('not_found', 'not_found');
  if (command.order_item_id) assertItemScope(db, command.order_id, command.order_item_id);
  const now = Date.now();

  db.transaction(() => {
    claimRevision(db, command.order_id, command.expected_revision);
    const existing = db.prepare(`
      SELECT id FROM order_issues
      WHERE order_id = ? AND order_item_id IS ? AND code = ? AND resolved_at IS NULL
    `).get(command.order_id, command.order_item_id ?? null, command.code);
    if (!existing) {
      db.prepare(`
        INSERT INTO order_issues (
          id, order_id, order_item_id, code, severity, public_signal,
          customer_message, internal_note, assignee_id, action_deadline_at, opened_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(), command.order_id, command.order_item_id ?? null, command.code,
        command.severity || 'normal', publicSignal ?? null,
        nullableText(command.customer_message, 'customer_message', 4000),
        nullableText(command.internal_note, 'internal_note', 10000),
        nullableText(command.assignee_id, 'assignee_id', 128),
        hasOwn(command, 'action_deadline_at') ? nullableEpoch(command.action_deadline_at, 'action_deadline_at') : null,
        now
      );
    }
    recomputeAggregate(db, command.order_id, now);
    writeAudit(db, command, existing ? 'order.issue_deduplicated' : 'order.issue_opened', command.order_id, {
      issue_id: existing?.id ?? null, code: command.code, order_item_id: command.order_item_id ?? null
    });
  })();
  return readManagerOrderView(db, command.order_id, command.actor);
}

export function resolveOrderIssue(db, command) {
  ensureOrderLifecycleSchema(db);
  requireExpectedRevision(command);
  const issue = db.prepare('SELECT * FROM order_issues WHERE id = ? AND order_id = ?').get(command.issue_id, command.order_id);
  if (!issue) throw lifecycleError('not_found', 'not_found');
  if (issue.resolved_at !== null) throw lifecycleError('issue_already_resolved');
  const now = Date.now();

  db.transaction(() => {
    claimRevision(db, command.order_id, command.expected_revision);
    db.prepare('UPDATE order_issues SET resolved_at = ?, resolved_by = ? WHERE id = ? AND resolved_at IS NULL')
      .run(now, command.actor?.id ?? null, issue.id);
    recomputeAggregate(db, command.order_id, now);
    writeAudit(db, command, 'order.issue_resolved', command.order_id, { issue_id: issue.id });
  })();
  return readManagerOrderView(db, command.order_id, command.actor);
}

export function upsertShipment(db, command) {
  ensureOrderLifecycleSchema(db);
  requireExpectedRevision(command);
  const order = db.prepare('SELECT id FROM orders WHERE id = ?').get(command.order_id);
  if (!order) throw lifecycleError('not_found', 'not_found');
  const shipmentId = command.shipment_id || randomUUID();
  const existing = command.shipment_id
    ? db.prepare('SELECT * FROM shipments WHERE id = ? AND order_id = ?').get(shipmentId, command.order_id)
    : null;
  if (command.shipment_id && !existing) throw lifecycleError('not_found', 'not_found');

  const kind = hasOwn(command, 'kind') ? command.kind : existing?.kind;
  if (!['international', 'domestic'].includes(kind)) throw lifecycleError('invalid_shipment_kind');
  const trackingUrl = hasOwn(command, 'tracking_url')
    ? assertTrackingUrl(command.tracking_url)
    : (existing?.tracking_url ?? null);
  const now = Date.now();

  const values = {
    kind,
    carrier: hasOwn(command, 'carrier') ? nullableText(command.carrier, 'carrier', 256) : (existing?.carrier ?? null),
    tracking_number: hasOwn(command, 'tracking_number') ? nullableText(command.tracking_number, 'tracking_number', 512) : (existing?.tracking_number ?? null),
    tracking_url: trackingUrl,
    forecast_start_at: hasOwn(command, 'forecast_start_at') ? nullableEpoch(command.forecast_start_at, 'forecast_start_at') : (existing?.forecast_start_at ?? null),
    forecast_end_at: hasOwn(command, 'forecast_end_at') ? nullableEpoch(command.forecast_end_at, 'forecast_end_at') : (existing?.forecast_end_at ?? null),
    forecast_kind: hasOwn(command, 'forecast_kind') ? nullableText(command.forecast_kind, 'forecast_kind', 128) : (existing?.forecast_kind ?? null),
    shipped_at: hasOwn(command, 'shipped_at') ? nullableEpoch(command.shipped_at, 'shipped_at') : (existing?.shipped_at ?? null),
    delivered_at: hasOwn(command, 'delivered_at') ? nullableEpoch(command.delivered_at, 'delivered_at') : (existing?.delivered_at ?? null)
  };
  if (values.forecast_start_at !== null && values.forecast_end_at !== null && values.forecast_start_at > values.forecast_end_at) {
    throw lifecycleError('invalid_forecast_range');
  }

  db.transaction(() => {
    claimRevision(db, command.order_id, command.expected_revision);
    assertShipmentItems(db, command.order_id, shipmentId, command.items);
    if (existing) {
      db.prepare(`
        UPDATE shipments SET kind = ?, carrier = ?, tracking_number = ?, tracking_url = ?,
          forecast_start_at = ?, forecast_end_at = ?, forecast_kind = ?, shipped_at = ?,
          delivered_at = ?, updated_at = ? WHERE id = ? AND order_id = ?
      `).run(
        values.kind, values.carrier, values.tracking_number, values.tracking_url,
        values.forecast_start_at, values.forecast_end_at, values.forecast_kind,
        values.shipped_at, values.delivered_at, now, shipmentId, command.order_id
      );
    } else {
      db.prepare(`
        INSERT INTO shipments (
          id, order_id, kind, carrier, tracking_number, tracking_url,
          forecast_start_at, forecast_end_at, forecast_kind, shipped_at, delivered_at,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shipmentId, command.order_id, values.kind, values.carrier, values.tracking_number,
        values.tracking_url, values.forecast_start_at, values.forecast_end_at,
        values.forecast_kind, values.shipped_at, values.delivered_at, now, now
      );
    }
    if (Array.isArray(command.items)) {
      db.prepare('DELETE FROM shipment_items WHERE shipment_id = ?').run(shipmentId);
      const insertItem = db.prepare('INSERT INTO shipment_items (shipment_id, order_item_id, qty) VALUES (?, ?, ?)');
      for (const item of command.items) insertItem.run(shipmentId, item.order_item_id, Number(item.qty));
    }
    recomputeAggregate(db, command.order_id, now);
    writeAudit(db, command, existing ? 'order.shipment_updated' : 'order.shipment_created', command.order_id, { shipment_id: shipmentId });
  })();
  return readManagerOrderView(db, command.order_id, command.actor);
}

function resolveAssignee(db, id) {
  if (!id || !tableExists(db, 'admin_users')) return null;
  const row = db.prepare(`
    SELECT id, name FROM admin_users WHERE id = ? AND COALESCE(is_active, 1) = 1
  `).get(id);
  return row ? { id: row.id, name: row.name } : null;
}

function publicPricingSnapshot(raw) {
  const snapshot = parseJson(raw, null);
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return snapshot;
  const { supplier_cost_unit_rub, base_price_rub, ...safe } = snapshot;
  return safe;
}

function publicHistory(events) {
  const result = [];
  for (const event of events) {
    const clientStatus = event.client_status_override || event.mapped_client_status;
    const previous = result.at(-1);
    const entry = {
      client_status: clientStatus,
      client_label: CLIENT_TEXT[clientStatus]?.[0] || clientStatus,
      customer_message: event.customer_message ?? null,
      created_at: event.created_at
    };
    if (previous?.client_status === clientStatus) {
      result[result.length - 1] = {
        ...entry,
        // A later internal transition must not erase the only explicit public
        // message associated with the same customer-visible stage.
        customer_message: entry.customer_message ?? previous.customer_message
      };
    } else {
      result.push(entry);
    }
  }
  return result;
}

/**
 * Pure customer serializer. It deliberately does not make an ownership query,
 * so the manager may render a guest-order client preview without inventing a
 * guest customer session. Only readCustomerOrderView performs ownership checks.
 */
export function projectCustomerOrderView(db, order) {
  if (!order) return null;
  const orderId = order.id;
  const clientStatus = order.client_status_override || mapInternalToClient(order.internal_status);
  const items = db.prepare(`
    SELECT mpn, manufacturer, requested_qty, confirmed_qty, internal_status,
      client_status_override, forecast_start_at, forecast_end_at, forecast_kind, pricing_snapshot
    FROM order_items WHERE order_id = ? ORDER BY line_number
  `).all(orderId);
  const publicIssues = db.prepare(`
    SELECT public_signal, customer_message, opened_at
    FROM order_issues
    WHERE order_id = ? AND resolved_at IS NULL AND public_signal IN (?, ?, ?)
    ORDER BY opened_at ASC
  `).all(orderId, ...PUBLIC_SIGNALS);
  const eventRows = db.prepare(`
    SELECT mapped_client_status, client_status_override, customer_message, created_at
    FROM order_stage_events WHERE order_id = ? ORDER BY created_at ASC, id ASC
  `).all(orderId);
  const readyRank = statusRank.get('READY_FOR_CUSTOMER');
  const partialReady = items.some((item) => itemIsActive(item) && (statusRank.get(item.internal_status) ?? -1) >= readyRank) &&
    items.some((item) => itemIsActive(item) && (statusRank.get(item.internal_status) ?? Infinity) < readyRank);
  const publicSignals = publicIssues.map((issue) => ({
    public_signal: issue.public_signal,
    customer_message: issue.customer_message ?? null,
    opened_at: issue.opened_at
  }));
  if (order.forecast_changed_at) publicSignals.push({ public_signal: 'ETA_CHANGED', customer_message: null, opened_at: order.forecast_changed_at });
  if (partialReady) publicSignals.push({ public_signal: 'PARTIAL_READY', customer_message: null, opened_at: order.updated_at });

  return {
    id: order.id,
    order_code: order.order_code,
    created_at: order.created_at,
    pricing_snapshot: publicPricingSnapshot(order.pricing_snapshot),
    client_status: clientStatus,
    client_label: CLIENT_TEXT[clientStatus]?.[0] || clientStatus,
    client_description: CLIENT_TEXT[clientStatus]?.[1] || '',
    next_milestone: order.next_action || null,
    forecast_start_at: order.forecast_start_at,
    forecast_end_at: order.forecast_end_at,
    forecast_kind: order.forecast_kind,
    forecast_updated_at: order.forecast_updated_at,
    forecast_changed_at: order.forecast_changed_at,
    customer_action: publicIssues.find((issue) => issue.customer_message)?.customer_message ?? null,
    public_signals: publicSignals,
    items: items.map((item) => {
      const itemClientStatus = item.client_status_override || mapInternalToClient(item.internal_status);
      return {
        mpn: item.mpn,
        manufacturer: item.manufacturer,
        requested_qty: item.requested_qty,
        confirmed_qty: item.confirmed_qty,
        pricing_snapshot: publicPricingSnapshot(item.pricing_snapshot),
        client_status: itemClientStatus,
        client_label: CLIENT_TEXT[itemClientStatus]?.[0] || itemClientStatus,
        forecast_start_at: item.forecast_start_at,
        forecast_end_at: item.forecast_end_at,
        forecast_kind: item.forecast_kind
      };
    }),
    shipments: db.prepare(`
      SELECT carrier, tracking_number, tracking_url, forecast_start_at, forecast_end_at,
        forecast_kind, shipped_at, delivered_at
      FROM shipments WHERE order_id = ? ORDER BY created_at DESC
    `).all(orderId),
    lifecycle: publicHistory(eventRows)
  };
}

export function readCustomerOrderView(db, orderId, userId) {
  ensureOrderLifecycleSchema(db);
  if (!userId) return null;
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, userId);
  return projectCustomerOrderView(db, order);
}

export function readManagerOrderView(db, orderId, _actor) {
  ensureOrderLifecycleSchema(db);
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!order) return null;
  const aggregate = aggregateData(db, orderId, Date.now());
  const current = order;
  const lifecycleHistory = db.prepare('SELECT * FROM order_stage_events WHERE order_id = ? ORDER BY created_at DESC, id DESC').all(orderId);
  const issues = db.prepare('SELECT * FROM order_issues WHERE order_id = ? ORDER BY opened_at DESC, id DESC').all(orderId);
  const shipments = db.prepare('SELECT * FROM shipments WHERE order_id = ? ORDER BY created_at DESC, id DESC').all(orderId);

  return {
    ...current,
    client_status: current.client_status_override || mapInternalToClient(current.internal_status),
    requires_action: aggregate.requiresAction,
    assignee: resolveAssignee(db, current.assignee_id),
    items: aggregate.items.map((item) => ({
      ...item,
      client_status: item.client_status_override || mapInternalToClient(item.internal_status),
      assignee: resolveAssignee(db, item.assignee_id)
    })),
    lifecycle_history: lifecycleHistory.map((event) => ({ ...event, assignee: resolveAssignee(db, event.assignee_id) })),
    issues: issues.map((issue) => ({ ...issue, assignee: resolveAssignee(db, issue.assignee_id) })),
    shipments,
    client_preview: projectCustomerOrderView(db, current)
  };
}

/** Creates the one V2 line required by the legacy one-item order flow. */
export function materializeOrderItem(db, order) {
  const existing = db.prepare('SELECT id FROM order_items WHERE order_id = ? AND line_number = 1').get(order.id);
  if (existing) return;
  db.prepare(`
    INSERT INTO order_items (
      id, order_id, line_number, mpn, manufacturer, requested_qty,
      pricing_snapshot, dealer_links, internal_status, created_at, updated_at
    ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'NEW_ORDER', ?, ?)
  `).run(
    randomUUID(), order.id, order.mpn, order.manufacturer, order.qty,
    order.pricing_snapshot ?? null, order.dealer_links ?? null,
    order.created_at, order.updated_at
  );
}

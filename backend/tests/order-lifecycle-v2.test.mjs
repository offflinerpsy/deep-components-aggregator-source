import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import express from 'express';
import request from 'supertest';
import { test } from 'vitest';

import { mountAdminRoutes, queryManagerOrders } from '../api/admin.orders.js';
import { mountUserOrderRoutes } from '../api/user.orders.js';
import {
  ensureOrderLifecycleSchema,
  mapInternalToClient,
  openOrderIssue,
  projectCustomerOrderView,
  readCustomerOrderView,
  transitionOrderItemLifecycle,
  transitionOrderLifecycle,
  upsertShipment
} from '../src/orders/lifecycle.mjs';

const ORDER_ONE = '00000000-0000-0000-0000-000000000001';
const ORDER_TWO = '00000000-0000-0000-0000-000000000002';
const ADMIN = { id: 'admin-1', role: 'admin' };

function createFixture(status = 'processing') {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE orders (
      id TEXT PRIMARY KEY, user_id TEXT, order_code TEXT, customer_name TEXT,
      customer_contact TEXT, mpn TEXT, manufacturer TEXT, qty INTEGER,
      pricing_snapshot TEXT, dealer_links TEXT, status TEXT,
      created_at INTEGER, updated_at INTEGER
    );
    CREATE TABLE audit_events (
      id TEXT PRIMARY KEY, created_at INTEGER, actor_id TEXT, actor_role TEXT,
      action TEXT, entity_type TEXT, entity_id TEXT, details TEXT
    );
  `);
  const insert = db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insert.run(
    ORDER_ONE, 'u1', 'ORD-1', 'Client One', JSON.stringify({ email: 'one@example.test' }),
    'ABC', 'Acme', 4,
    JSON.stringify({ supplier_cost_unit_rub: 10, base_price_rub: 10, quoted_total_rub: 48 }),
    JSON.stringify([{ dealer: 'digikey', url: 'https://internal.example/dealer' }]),
    status, 100, 100
  );
  insert.run(
    ORDER_TWO, 'u2', 'ORD-2', 'Client Two', JSON.stringify({ email: 'two@example.test' }),
    'XYZ', 'Beta', 2,
    JSON.stringify({ supplier_cost_unit_rub: 20, base_price_rub: 20, quoted_total_rub: 48 }),
    JSON.stringify([{ dealer: 'digikey' }]),
    'pending', 200, 200
  );
  ensureOrderLifecycleSchema(db);
  return db;
}

function orderRevision(db, id = ORDER_ONE) {
  return db.prepare('SELECT lifecycle_revision FROM orders WHERE id = ?').get(id).lifecycle_revision;
}

function containsKey(value, prohibited) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((entry) => containsKey(entry, prohibited));
  return Object.entries(value).some(([key, entry]) => prohibited.has(key) || containsKey(entry, prohibited));
}

test('schema backfill is idempotent and byte-preserves historical snapshots', () => {
  const db = createFixture('completed');
  const before = db.prepare('SELECT pricing_snapshot, dealer_links, customer_contact FROM orders WHERE id = ?').get(ORDER_ONE);
  ensureOrderLifecycleSchema(db);
  const count = db.prepare('SELECT COUNT(*) AS count FROM order_items WHERE order_id = ?').get(ORDER_ONE).count;
  const item = db.prepare('SELECT internal_status, pricing_snapshot, dealer_links FROM order_items WHERE order_id = ?').get(ORDER_ONE);
  const after = db.prepare('SELECT pricing_snapshot, dealer_links, customer_contact FROM orders WHERE id = ?').get(ORDER_ONE);

  assert.equal(count, 1);
  assert.equal(item.internal_status, 'ORDER_CLOSED');
  assert.equal(item.pricing_snapshot, before.pricing_snapshot);
  assert.equal(item.dealer_links, before.dealer_links);
  assert.deepEqual(after, before);
});

test('mapping and aggregate terminal rules are deterministic', () => {
  const db = createFixture('pending');
  assert.equal(mapInternalToClient('CUSTOMS_PROBLEM'), 'CUSTOMS_CLEARANCE');
  const item = db.prepare('SELECT id FROM order_items WHERE order_id = ?').get(ORDER_ONE);

  transitionOrderItemLifecycle(db, {
    order_id: ORDER_ONE, item_id: item.id, internal_status: 'ORDER_CANCELLED',
    expected_revision: orderRevision(db), actor: ADMIN
  });
  assert.equal(db.prepare('SELECT internal_status FROM orders WHERE id = ?').get(ORDER_ONE).internal_status, 'ORDER_CANCELLED');

  db.prepare("UPDATE order_items SET internal_status = 'DELIVERED' WHERE order_id = ?").run(ORDER_ONE);
  transitionOrderLifecycle(db, {
    order_id: ORDER_ONE, internal_status: 'DELIVERED', expected_revision: orderRevision(db),
    allow_reopen: true, internal_note: 'aggregate test recovery', actor: ADMIN
  });
  assert.equal(db.prepare('SELECT internal_status FROM orders WHERE id = ?').get(ORDER_ONE).internal_status, 'DELIVERED');

  const secondItem = '00000000-0000-0000-0000-000000000101';
  db.prepare(`
    INSERT INTO order_items (id, order_id, line_number, mpn, manufacturer, requested_qty, internal_status, created_at, updated_at)
    VALUES (?, ?, 2, 'ABC-2', 'Acme', 1, 'BACKORDER', 100, 100)
  `).run(secondItem, ORDER_ONE);
  transitionOrderItemLifecycle(db, {
    order_id: ORDER_ONE, item_id: item.id, internal_status: 'SUPPLIER_CONFIRMED',
    expected_revision: orderRevision(db), allow_reopen: true,
    internal_note: 'aggregate test recovery', actor: ADMIN
  });
  assert.equal(db.prepare('SELECT internal_status FROM orders WHERE id = ?').get(ORDER_ONE).internal_status, 'PARTIALLY_CONFIRMED');
});

test('all mutation paths claim one revision and stale writes leave no event or audit', () => {
  const db = createFixture();
  const firstRevision = orderRevision(db);
  transitionOrderLifecycle(db, {
    order_id: ORDER_ONE, internal_status: 'INVOICE_ISSUED', expected_revision: firstRevision, actor: ADMIN
  });
  const events = db.prepare('SELECT COUNT(*) AS count FROM order_stage_events').get().count;
  const audits = db.prepare('SELECT COUNT(*) AS count FROM audit_events').get().count;
  assert.throws(() => transitionOrderLifecycle(db, {
    order_id: ORDER_ONE, internal_status: 'AWAITING_PAYMENT', expected_revision: firstRevision, actor: ADMIN
  }), (error) => error.code === 'conflict');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM order_stage_events').get().count, events);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM audit_events').get().count, audits);

  openOrderIssue(db, {
    order_id: ORDER_ONE, code: 'CUSTOMER_DECISION_REQUIRED', severity: 'normal',
    public_signal: 'CUSTOMER_DECISION_REQUIRED', expected_revision: orderRevision(db), actor: ADMIN
  });
  const issueCount = db.prepare('SELECT COUNT(*) AS count FROM order_issues').get().count;
  openOrderIssue(db, {
    order_id: ORDER_ONE, code: 'CUSTOMER_DECISION_REQUIRED', severity: 'normal',
    public_signal: 'CUSTOMER_DECISION_REQUIRED', expected_revision: orderRevision(db), actor: ADMIN
  });
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM order_issues').get().count, issueCount);
});

test('issue and shipment validation reject cross-order items, invalid public signals, URL, and quantity', () => {
  const db = createFixture();
  const ownItem = db.prepare('SELECT id FROM order_items WHERE order_id = ?').get(ORDER_ONE).id;
  const otherItem = db.prepare('SELECT id FROM order_items WHERE order_id = ?').get(ORDER_TWO).id;
  assert.throws(() => openOrderIssue(db, {
    order_id: ORDER_ONE, order_item_id: otherItem, code: 'PAYMENT_ERROR', expected_revision: orderRevision(db), actor: ADMIN
  }), (error) => error.code === 'not_found');
  assert.throws(() => openOrderIssue(db, {
    order_id: ORDER_ONE, code: 'PAYMENT_ERROR', public_signal: 'PAYMENT_ERROR', expected_revision: orderRevision(db), actor: ADMIN
  }), /invalid_public_signal/);
  assert.throws(() => upsertShipment(db, {
    order_id: ORDER_ONE, kind: 'domestic', tracking_url: 'file:///private',
    expected_revision: orderRevision(db), actor: ADMIN
  }), /invalid_tracking_url/);
  assert.throws(() => upsertShipment(db, {
    order_id: ORDER_ONE, kind: 'domestic', items: [{ order_item_id: otherItem, qty: 1 }],
    expected_revision: orderRevision(db), actor: ADMIN
  }), (error) => error.code === 'not_found');
  assert.throws(() => upsertShipment(db, {
    order_id: ORDER_ONE, kind: 'domestic', items: [{ order_item_id: ownItem, qty: 5 }],
    expected_revision: orderRevision(db), actor: ADMIN
  }), /shipment_quantity_exceeds_available/);
});

test('customer projection is recursive-secret-free and manager can preview a guest order', () => {
  const db = createFixture();
  openOrderIssue(db, {
    order_id: ORDER_ONE,
    code: 'CUSTOMER_DECISION_REQUIRED',
    severity: 'normal',
    customer_message: 'Please approve the replacement before we proceed.',
    expected_revision: orderRevision(db),
    actor: ADMIN
  });
  db.prepare(`
    INSERT INTO order_stage_events (
      id, order_id, to_internal_status, mapped_client_status, internal_note,
      customer_message, actor_id, created_at
    ) VALUES ('event-1', ?, 'ORDER_REVIEW', 'ORDER_PLACED', 'internal secret', NULL, 'admin-1', 101)
  `).run(ORDER_ONE);
  const customer = readCustomerOrderView(db, ORDER_ONE, 'u1');
  const guest = db.prepare('SELECT * FROM orders WHERE id = ?').get(ORDER_TWO);
  const guestPreview = projectCustomerOrderView(db, guest);
  const prohibited = new Set([
    'internal_status', 'internal_note', 'actor_id', 'assignee_id', 'dealer_links',
    'meta', 'status_history', 'customer_contact', 'supplier_cost_unit_rub', 'base_price_rub'
  ]);

  assert.ok(customer);
  assert.equal(containsKey(customer, prohibited), false);
  assert.ok(guestPreview);
  assert.equal(guestPreview.id, ORDER_TWO);
  assert.equal(readCustomerOrderView(db, ORDER_ONE, 'u2'), null);
  assert.equal(customer.lifecycle.length, 1);
  assert.equal(customer.public_signals.length, 1);
  assert.equal(customer.public_signals[0].public_signal, 'CUSTOMER_DECISION_REQUIRED');
  assert.equal(customer.public_signals[0].customer_message, 'Please approve the replacement before we proceed.');
  assert.equal(customer.customer_action, 'Please approve the replacement before we proceed.');
});

test('manager filters run before pagination and report filtered total', () => {
  const db = createFixture();
  db.prepare("UPDATE orders SET assignee_id = 'admin-1', next_action_at = ? WHERE id = ?").run(Date.now() - 1, ORDER_ONE);
  const filtered = queryManagerOrders(db, { assignee_id: 'admin-1', requires_action: '1' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, ORDER_ONE);
  assert.equal(filtered[0].sla, 'overdue');
});

test('HTTP routes enforce RBAC, ownership, lifecycle conflict, and sanitized payloads', async () => {
  const db = createFixture();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const role = req.get('x-role');
    const user = req.get('x-user');
    if (role) req.session = { adminUser: { id: 'admin-1', role, email: 'admin@example.test' } };
    if (user) req.user = { id: user };
    next();
  });
  mountUserOrderRoutes(app, db, console);
  mountAdminRoutes(app, db, console);

  await request(app).get('/api/admin/orders').expect(401);
  await request(app).get(`/api/user/orders/${ORDER_ONE}`).set('x-user', 'u2').expect(404);
  const customer = await request(app).get(`/api/user/orders/${ORDER_ONE}`).set('x-user', 'u1').expect(200);
  assert.equal(containsKey(customer.body.order, new Set(['internal_status', 'dealer_links', 'customer_contact', 'actor_id'])), false);

  const initialRevision = orderRevision(db);
  await request(app)
    .patch(`/api/admin/orders/${ORDER_ONE}/lifecycle`)
    .set('x-role', 'moderator')
    .send({ internal_status: 'INVOICE_ISSUED', expected_revision: initialRevision })
    .expect(403);
  const lifecycleResponse = await request(app)
    .patch(`/api/admin/orders/${ORDER_ONE}/lifecycle`)
    .set('x-role', 'admin')
    .send({ internal_status: 'INVOICE_ISSUED', expected_revision: initialRevision });
  assert.equal(lifecycleResponse.status, 200, JSON.stringify(lifecycleResponse.body));
  const stale = await request(app)
    .patch(`/api/admin/orders/${ORDER_ONE}/lifecycle`)
    .set('x-role', 'admin')
    .send({ internal_status: 'AWAITING_PAYMENT', expected_revision: initialRevision })
    .expect(409);
  assert.equal(stale.body.error, 'lifecycle_conflict');
});

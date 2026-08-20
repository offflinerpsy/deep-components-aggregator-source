// api/order.js
// POST /api/order - Create new order with validation

import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { randomUUID, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ordersTotal, orderCreateDuration, updateOrdersByStatusGauge } from '../metrics/registry.js';
import { sendOrderEmail } from '../src/lib/order-helpers.mjs';
import { dispatchAdminNotification } from '../src/lib/notify-admin.mjs';
import { resolveAuthoritativeOrderSnapshot } from '../src/pricing/markup.mjs';
import { materializeOrderItem } from '../src/orders/lifecycle.mjs';

// Initialize AJV with formats (email, etc.)
const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);

// Load and compile schemas
const orderRequestSchema = JSON.parse(
  readFileSync(new URL('../schemas/order.request.schema.json', import.meta.url), 'utf8')
);
const validateOrderRequest = ajv.compile(orderRequestSchema);

/**
 * Generate dealer links for quick access to supplier websites
 * @param {string} mpn - Manufacturer Part Number
 * @param {string} manufacturer - Manufacturer name
 * @returns {Array} Array of dealer links
 */
function generateDealerLinks(mpn, _manufacturer) {
  const encodedMpn = encodeURIComponent(mpn);

  return [
    {
      dealer: 'mouser',
      url: `https://www.mouser.com/ProductDetail/?q=${encodedMpn}`
    },
    {
      dealer: 'digikey',
      url: `https://www.digikey.com/en/products/result?keywords=${encodedMpn}`
    },
    {
      dealer: 'tme',
      url: `https://www.tme.eu/en/katalog/?search=${encodedMpn}`
    },
    {
      dealer: 'farnell',
      url: `https://www.farnell.com/search?st=${encodedMpn}`
    },
    {
      dealer: 'oemstrade',
      url: `https://www.oemstrade.com/search/${encodedMpn}`
    }
  ];
}

/**
 * POST /api/order handler
 * Creates new order with validation and database insert
 * @param {Object} db - SQLite database instance
 * @param {Function} logger - Pino logger instance
 * @returns {Function} Express handler
 */
export function createOrderHandler(db, logger) {
  return async (req, res) => {
    const startTime = process.hrtime.bigint();
    const requestId = req.id || randomUUID();

    // Optional: capture userId if authenticated (guest orders allowed)
    const userId = req.user?.id || null;

    // Guard: Validate request body
    const valid = validateOrderRequest(req.body);
    if (!valid) {
      ordersTotal.inc({ status: 'rejected' });
      logger.warn({ requestId, userId, errors: validateOrderRequest.errors }, 'Order validation failed');

      return res.status(400).json({
        ok: false,
        error: 'validation_error',
        errors: validateOrderRequest.errors.map(err => ({
          field: err.instancePath || err.params?.missingProperty || 'body',
          message: err.message,
          params: err.params
        }))
      });
    }

    const { customer, item, meta } = req.body;

    // Guard: Check at least one contact method
    const hasContact = customer.contact.email || customer.contact.phone;
    if (!hasContact) {
      ordersTotal.inc({ status: 'rejected' });
      logger.warn({ requestId }, 'No contact method provided');

      return res.status(400).json({
        ok: false,
        error: 'validation_error',
        errors: [{ field: 'customer.contact', message: 'At least one contact method is required' }]
      });
    }

  // Generate order ID and short code (base36 last 6 + checksum)
  const orderId = randomUUID();
  const shortPart = randomBytes(4).toString('hex').slice(-6).toUpperCase();
  const code = `ORD-${shortPart}`;
    const now = Date.now();

    // Browser pricing is intentionally not part of the request schema. Build a
    // quote only from server-side cached supplier data; never invent a price.
    const finalPricing = resolveAuthoritativeOrderSnapshot(db, item.mpn, item.qty);

    // Generate dealer links
    const dealerLinks = generateDealerLinks(item.mpn, item.manufacturer);

    // Generate OEMsTrade supplier links for admin panel
    const suppliersLinks = [
      `https://oemstrade.com/search?q=${encodeURIComponent(item.mpn)}`,
      `https://www.google.com/search?q=site:oemstrade.com+${encodeURIComponent(item.mpn)}`
    ];

    // Merge meta with suppliers links
    const finalMeta = {
      ...meta,
      suppliersLinks
    };

    // Insert order into database (transaction)
    const insertStmt = db.prepare(`
      INSERT INTO orders (
        id, created_at, updated_at,
        user_id,
        customer_name, customer_contact, customer_email,
        mpn, manufacturer, qty,
        pricing_snapshot, dealer_links,
        status, meta,
        order_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // The normalized item row is a historical projection of this one-item
    // order. Reuse these exact serialized values; neither snapshot is ever
    // recalculated or reserialized by the lifecycle layer.
    const serializedPricingSnapshot = JSON.stringify(finalPricing);
    const serializedDealerLinks = JSON.stringify(dealerLinks);
    let insertedNotification = null;
    const insertTransaction = db.transaction(() => {
      insertStmt.run(
        orderId,
        now,
        now,
        userId,
        customer.name,
        JSON.stringify(customer.contact),
        (customer.contact && customer.contact.email) ? String(customer.contact.email).toLowerCase().trim() : null,
        item.mpn,
        item.manufacturer,
        item.qty,
        serializedPricingSnapshot,
        serializedDealerLinks,
        'pending',
        JSON.stringify(finalMeta),
        code
      );
      materializeOrderItem(db, {
        id: orderId,
        mpn: item.mpn,
        manufacturer: item.manufacturer,
        qty: item.qty,
        pricing_snapshot: serializedPricingSnapshot,
        dealer_links: serializedDealerLinks,
        created_at: now,
        updated_at: now
      });

      // Insert admin notification for new order
      const notifStmt = db.prepare(`
        INSERT INTO admin_notifications (id, created_at, type, payload, read_at)
        VALUES (?, ?, ?, ?, NULL)
      `);
      const notifPayload = JSON.stringify({
        order_id: orderId,
        order_code: code,
        customer_name: customer.name,
        mpn: item.mpn,
        manufacturer: item.manufacturer,
        qty: item.qty,
        comment: meta && typeof meta === 'object' && meta.comment ? String(meta.comment).slice(0, 500) : null,
        created_at: now
      });
      const notifId = randomUUID();
      notifStmt.run(notifId, now, 'order_created', notifPayload);
      insertedNotification = { id: notifId, created_at: now, type: 'order_created', payload: JSON.parse(notifPayload) };
    });

    insertTransaction();

    // Record metrics
    const endTime = process.hrtime.bigint();
    const durationSeconds = Number(endTime - startTime) / 1e9;

    ordersTotal.inc({ status: 'accepted' });
    orderCreateDuration.observe(durationSeconds);
    updateOrdersByStatusGauge(db); // Update gauge after creation

    // Log success (NO PII - only technical fields)
    logger.info({
      requestId,
      userId,
      orderId,
      mpn: item.mpn,
      manufacturer: item.manufacturer,
      qty: item.qty,
      durationMs: Math.round(durationSeconds * 1000)
    }, 'Order created successfully');

    // Dispatch admin notifications to configured channels (email)
    if (insertedNotification) {
      await dispatchAdminNotification(db, logger, insertedNotification);
    }

    // Determine email type and queue confirmation (non-blocking semantics via queue inside helper)
    const email = (customer.contact && customer.contact.email) ? String(customer.contact.email).toLowerCase().trim() : null;
    if (email) {
      const orderEnvelope = {
        id: orderId,
        created_at: now,
        customer,
        item,
      pricing_snapshot: finalPricing.available ? {
        markup_percentage: finalPricing.markup_percentage,
        quoted_unit_price_rub: finalPricing.quoted_unit_price_rub,
        quoted_total_rub: finalPricing.quoted_total_rub,
        qty: finalPricing.qty,
        availability: 'available'
      } : { availability: 'unavailable' }
      };
      if (userId) {
        // Existing authenticated user
        await sendOrderEmail(db, orderEnvelope, 'existing');
      } else {
        // Guest order
        await sendOrderEmail(db, orderEnvelope, 'guest');
      }
    }

    // Return order ID and short code for UI
    res.status(201).json({ ok: true, orderId, order_code: code });
  };
}

export default createOrderHandler;

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOverview, dismissed } from './overview.js';
import { addDhlEvent } from './events.js';
import { runAction, reorder } from './actions.js';
import { services, tryCall, call } from './services.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 4000;
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'control-tower-service', watches: services });
});

// Everything on one screen: service health, customer and supplier journeys, alerts, events
app.get('/api/overview', async (_req, res) => {
  res.json(await buildOverview());
});

// Customer card: account details from the webshop order feed, delivery address from the order's transport request
app.get('/api/customers/:webOrderNo', async (req, res) => {
  const feed = await tryCall(`${services.webshop}/status-feed`);
  const orders: any[] = feed?.orders ?? [];
  const order = orders.find((o) => o.webOrderNo === req.params.webOrderNo);
  if (!order) {
    res.status(404).json({ error: 'Order not found in the webshop' });
    return;
  }
  const request = await tryCall(`${services.webshop}/orders/${encodeURIComponent(order.webOrderNo)}/transport-request`);
  const mine = orders
    .filter((o) => o.customer?.email === order.customer?.email)
    .sort((a, b) => new Date(b.orderedAt).getTime() - new Date(a.orderedAt).getTime())
    .map((o) => ({ webOrderNo: o.webOrderNo, status: o.status, orderedAt: o.orderedAt, totalCents: o.totalCents, lines: o.lines }));
  res.json({
    accountType: order.priority,
    name: order.customer?.name,
    companyName: order.customer?.companyName,
    email: order.customer?.email,
    phone: order.customer?.phone,
    deliveryAddress: request?.receiver?.address ?? null,
    country: request?.receiver?.country ?? null,
    orders: mine,
  });
});

// DHL pushes every shipment update here (CONTROL_TOWER_URL=http://<control tower>/events)
app.post('/events', (req, res) => {
  res.status(addDhlEvent(req.body) ? 202 : 400).json({ ok: true });
});

// Demo buttons: move an order one step on through the services' own APIs
app.post('/api/actions/:action', async (req, res) => {
  try {
    res.json({ ok: true, message: await runAction(req.params.action) });
  } catch (error) {
    res.status(409).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

// Hide an alert or low-stock warning on the dashboard
app.post('/api/dismiss', async (req, res) => {
  const key = String(req.body?.key ?? '');
  if (!key) {
    res.status(400).json({ ok: false, error: 'key is required' });
    return;
  }
  if (key.startsWith('whx|')) {
    // A warehouse exception is resolved in the warehouse itself, so it is gone for everyone
    try {
      await call(`${services.warehouse}/warehouse/exceptions/${Number(key.slice(4))}/resolve`, { method: 'POST' });
      res.json({ ok: true, message: 'Resolved in the warehouse' });
    } catch (error) {
      res.status(409).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  dismissed.add(key);
  res.json({ ok: true, message: 'Dismissed' });
});

app.post('/api/reorder', async (req, res) => {
  try {
    const sku = String(req.body?.sku ?? '');
    const quantity = Number(req.body?.quantity ?? 50);
    if (!sku || !Number.isInteger(quantity) || quantity < 1) throw new Error('sku and a positive quantity are required');
    res.json({ ok: true, message: await reorder(sku, quantity) });
  } catch (error) {
    res.status(409).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
});

// The dashboard changes with every update, so browsers must never serve an old copy
app.use(express.static(publicDir, { setHeaders: (res) => res.setHeader('Cache-Control', 'no-store') }));

app.listen(port, () => {
  console.log(`Control tower running at http://localhost:${port}`);
});

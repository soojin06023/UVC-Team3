import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOverview } from './overview.js';
import { addDhlEvent } from './events.js';
import { runAction, reorder } from './actions.js';
import { services } from './services.js';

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

app.use(express.static(publicDir));

app.listen(port, () => {
  console.log(`Control tower running at http://localhost:${port}`);
});

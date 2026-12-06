#!/usr/bin/env node

/**
 * DHL-SERVICE API SMOKE TEST
 *
 * Run the server first (with seeded data): npm run prisma:seed && npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4002), or BASE_URL if set.
 * Note: it adds a shipment and changes the status of DHL-L-0001; reseed afterwards to reset the demo data.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4002}`;
let failures = 0;

async function request(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

function check(name, ok, detail) {
  console.log(`${ok ? '✓' : '✗'} ${name}`);
  if (!ok) {
    failures++;
    console.log('  ', JSON.stringify(detail));
  }
}

const startedAt = new Date().toISOString();

const health = await request('GET', '/health');
check('GET /health → 200', health.status === 200, health);

const intl = await request('GET', '/shipments?scope=international');
check('GET /shipments?scope=international lists only international', intl.status === 200 && intl.data.every((s) => s.scope === 'international'), intl.status);

const local = await request('GET', '/shipments?scope=local');
check('GET /shipments?scope=local lists only local', local.status === 200 && local.data.every((s) => s.scope === 'local'), local.status);

const created = await request('POST', '/shipments', {
  senderId: 2, receiverId: 5, sourceOrderNo: 'WH-0999', lengthCm: 30, widthCm: 20, heightCm: 10, weightKg: 1,
  lines: [{ sku: 'MUG-RED', quantity: 1 }],
});
check('POST /shipments registers a local shipment as BOOKED', created.status === 201 && created.data.scope === 'local' && created.data.status === 'BOOKED' && created.data.shipmentNo.startsWith('DHL-L-'), created);

const routes = await request('GET', '/shipments/routes');
check('GET /shipments/routes returns the folder tree', routes.status === 200 && routes.data.scopes.length === 2 && routes.data.count > 0, routes.status);

const folder = await request('GET', '/shipments?scope=local&origin=Vlissingen');
check('GET /shipments filters on a route folder', folder.status === 200 && folder.data.length > 0 && folder.data.every((s) => s.route.origin === 'Vlissingen'), folder.status);

const light = await request('GET', '/shipments/health');
check('GET /shipments/health gives green, orange or red', light.status === 200 && ["green", "orange", "red"].includes(light.data.level), light);

const customs = await request('POST', '/shipments/DHL-L-0001/status', { status: 'HELD_AT_CUSTOMS' });
check('Local shipment cannot be held at customs → 409', customs.status === 409, customs);

const set = await request('POST', '/shipments/DHL-L-0001/status', { status: 'IN_TRANSIT', location: 'Sorting centre Goes' });
check('POST /shipments/:no/status → IN_TRANSIT', set.status === 200 && set.data.status === 'IN_TRANSIT', set);

const adv = await request('POST', '/shipments/DHL-L-0001/advance');
check('POST /shipments/:no/advance → OUT_FOR_DELIVERY', adv.status === 200 && adv.data.status === 'OUT_FOR_DELIVERY', adv);

const feed = await request('GET', `/status-feed?since=${encodeURIComponent(startedAt)}`);
check('GET /status-feed shows the two new status changes', feed.status === 200 && feed.data.events.length >= 2, feed.data);

const inc = await request('POST', '/shipments/DHL-L-0001/incidents', { type: 'damage', effect: 'quality' });
const open = inc.data?.incidents?.find((i) => i.status === 'open');
check('POST /shipments/:no/incidents reports an exception', inc.status === 201 && open?.type === 'damage', inc);

const resolved = await request('POST', `/shipments/DHL-L-0001/incidents/${open?.id}/resolve`);
check('POST /shipments/:no/incidents/:id/resolve resolves it', resolved.status === 200 && resolved.data.incidents.every((i) => i.status === 'resolved'), resolved);

const auto = await request('GET', '/automation');
check('GET /automation shows the auto-processing settings', auto.status === 200 && typeof auto.data.autoProcessing.enabled === 'boolean', auto);

const missing = await request('GET', '/shipments/DHL-X-9999');
check('Unknown shipment → 404', missing.status === 404, missing);

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);

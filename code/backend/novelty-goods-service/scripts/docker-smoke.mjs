// Exercise the gateway, authenticated monitoring and real (non-demo) supplier intake.
// This creates a uniquely named test order and keeps it for inspection.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base = process.env.NG_GATEWAY_URL || 'http://127.0.0.1:3015';
const frontend = process.env.NG_FRONTEND_URL || 'http://localhost:5185';
const key = process.env.SUPPLIER_SERVICE_KEY;
if (!key || key.length < 24)
  throw new Error('Set SUPPLIER_SERVICE_KEY to the same value as Compose');
const prefix = '/novelty-goods';
const results = [];
async function request(path, { method = 'GET', headers = {}, body } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
    redirect: 'manual',
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}
async function check(name, run) {
  try {
    await run();
    results.push(true);
    console.log('PASS', name);
  } catch (error) {
    results.push(false);
    console.error('FAIL', name, '-', error.message);
  }
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
await check('Gateway and supplier health', async () => {
  for (let i = 0; i < 30; i++) {
    try {
      if (
        (await request('/health')).status === 200 &&
        (await request(prefix + '/health')).data?.service === 'novelty-goods-service' &&
        (await request('/auth/me')).status === 401
      )
        return;
    } catch {}
    await wait(2000);
  }
  assert.fail('Gateway, auth or supplier did not become ready');
});
let bearer;
await check('Shared auth through gateway', async () => {
  const r = await request('/auth/login', {
    method: 'POST',
    body: { email: 'student@example.com', password: 'supersecret1' },
  });
  assert.equal(r.status, 200);
  assert.ok(r.data?.token);
  bearer = { Authorization: `Bearer ${r.data.token}` };
  assert.equal((await request('/auth/me', { headers: bearer })).status, 200);
});
await check('Monitoring requires authentication', async () => {
  assert.equal((await request(prefix + '/supplier-orders')).status, 401);
  assert.equal(
    (await request(prefix + '/supplier-orders', { headers: { Authorization: 'Bearer invalid' } }))
      .status,
    401,
  );
  const r = await request(prefix + '/supplier-orders', { headers: bearer });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.data.data));
  assert.equal(r.data.meta.count, r.data.data.length);
  assert.ok(!r.data.data.some(order => /^SUP-010[1-9]$/.test(order.id)), 'Retired fixtures must not be present');
});
await check('Demo route not exposed through gateway', async () => {
  assert.equal(
    (
      await request(prefix + '/demo/orders', {
        method: 'POST',
        headers: bearer,
        body: { scenario: 'NORMAL' },
      })
    ).status,
    404,
  );
});
const id = 'SUP-CI-' + randomUUID().slice(0, 8).toUpperCase();
const partner = { 'x-service-key': key };
const orderPath = prefix + '/supplier-orders';
const integration = prefix + '/integrations/orders/' + id;
const create = {
  id,
  lines: [
    { sku: 'MUG-WHITE', orderedQuantity: 10 },
    { sku: 'FRAME-WOOD', orderedQuantity: 5 },
  ],
};
await check('Partner credentials and regular order intake', async () => {
  assert.equal(
    (await request(orderPath, { method: 'POST', headers: bearer, body: create })).status,
    401,
  );
  const r = await request(orderPath, { method: 'POST', headers: partner, body: create });
  assert.equal(r.status, 201);
  assert.equal(r.data.data.status, 'RECEIVED');
});
const incompleteBody = {
  lines: [
    { sku: 'MUG-WHITE', preparedQuantity: 8 },
    { sku: 'FRAME-WOOD', preparedQuantity: 5 },
  ],
  exceptions: [
    { sku: 'MUG-WHITE', type: 'QUANTITY_SHORTAGE', description: 'Two units unavailable' },
    {
      sku: 'MUG-WHITE',
      type: 'QUALITY_ISSUE',
      description: 'A replacement is required for a defective item',
    },
  ],
};
const readyBody = {
  lines: [
    { sku: 'MUG-WHITE', preparedQuantity: 10 },
    { sku: 'FRAME-WOOD', preparedQuantity: 5 },
  ],
  exceptions: [],
};
let started, incomplete, ready;
await check('Start and incomplete preparation', async () => {
  const start = await request(integration + '/start', { method: 'POST', headers: partner });
  assert.equal(start.status, 200);
  started = start.data.data;
  assert.equal(started.status, 'PROCESSING');
  const response = await request(integration + '/preparation', {
    method: 'POST',
    headers: partner,
    body: incompleteBody,
  });
  assert.equal(response.status, 200);
  incomplete = response.data.data;
  assert.equal(incomplete.status, 'PROCESSING');
  assert.equal(incomplete.shipment, null);
  assert.equal(incomplete.outstandingQuantity, 2);
  assert.equal(incomplete.activeExceptionCount, 2);
  assert.ok(incomplete.exceptions.every((exception) => exception.sku === 'MUG-WHITE'));
  assert.equal(new Set(incomplete.exceptions.map((exception) => exception.type)).size, 2);
});
await check('Repeated start and preparation are idempotent', async () => {
  const start = await request(integration + '/start', { method: 'POST', headers: partner });
  assert.equal(start.status, 200);
  assert.equal(start.data.data.processingStartedAt, started.processingStartedAt);
  const repeat = await request(integration + '/preparation', {
    method: 'POST',
    headers: partner,
    body: incompleteBody,
  });
  assert.equal(repeat.status, 200);
  assert.equal(repeat.data.data.updatedAt, incomplete.updatedAt);
  assert.deepEqual(repeat.data.data.exceptions, incomplete.exceptions);
});
await check('Reject invalid quantities and incomplete DHL booking', async () => {
  const invalid = await request(integration + '/preparation', {
    method: 'POST',
    headers: partner,
    body: {
      ...incompleteBody,
      lines: [
        { sku: 'MUG-WHITE', preparedQuantity: 11 },
        { sku: 'FRAME-WOOD', preparedQuantity: 5 },
      ],
    },
  });
  assert.equal(invalid.status, 400);
  const duplicateException = await request(integration + '/preparation', {
    method: 'POST',
    headers: partner,
    body: {
      ...incompleteBody,
      exceptions: [...incompleteBody.exceptions, incompleteBody.exceptions[0]],
    },
  });
  assert.equal(duplicateException.status, 400);
  const unchanged = await request(orderPath + '/' + id, { headers: bearer });
  assert.equal(unchanged.status, 200);
  assert.equal(unchanged.data.data.updatedAt, incomplete.updatedAt);
  assert.deepEqual(unchanged.data.data.exceptions, incomplete.exceptions);
  const booking = await request(integration + '/book-dhl', {
    method: 'POST',
    headers: partner,
    body: {
      sender: { name: 'Novelty Goods', address: 'Hong Kong demo warehouse', country: 'HK' },
      receiver: { name: 'Gifts4U Warehouse', address: 'Middelburg demo warehouse', country: 'NL' },
      package: { lengthCm: 60, widthCm: 40, heightCm: 40, weightKg: 20 },
    },
  });
  assert.equal(booking.status, 409);
});
await check('Recovery and full readiness', async () => {
  const response = await request(integration + '/preparation', {
    method: 'POST',
    headers: partner,
    body: readyBody,
  });
  assert.equal(response.status, 200);
  ready = response.data.data;
  assert.equal(ready.status, 'READY_FOR_PICKUP');
  assert.equal(ready.shipment.pickupStatus, 'REQUESTED');
  assert.equal(ready.exceptions.length, 2);
  assert.ok(ready.exceptions.every((exception) => exception.resolvedAt && !exception.active));
});
await check('Repeated final preparation does not create another shipment', async () => {
  const response = await request(integration + '/preparation', {
    method: 'POST',
    headers: partner,
    body: readyBody,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.data.shipment, ready.shipment);
  assert.deepEqual(response.data.data.exceptions, ready.exceptions);
  assert.equal(response.data.data.updatedAt, ready.updatedAt);
});
await check('Monitor sees the new order through gateway', async () => {
  const r = await request(orderPath + '/' + id, { headers: bearer });
  assert.equal(r.status, 200);
  assert.equal(r.data.data.preparationPercentage, 100);
  assert.equal(r.data.data.completeHandover, false);
});
await check('Frontend redirects unauthenticated visitor to login', async () => {
  const r = await fetch(frontend, { redirect: 'manual', signal: AbortSignal.timeout(10000) });
  assert.equal(r.status, 303);
  assert.match(r.headers.get('location') || '', /\/login$/);
  const login = await fetch(frontend + '/login', { signal: AbortSignal.timeout(10000) });
  assert.equal(login.status, 200);
});
console.log(
  `SUMMARY: ${results.filter(Boolean).length} PASS | ${results.filter((x) => !x).length} FAIL`,
);
console.log('Test order retained:', id);
if (results.includes(false)) process.exitCode = 1;

// Local integration tests; creates new demo orders and one real local DHL shipment.
import assert from 'node:assert/strict';
const NG = process.env.SMOKE_SUPPLIER_URL || 'http://127.0.0.1:4005';
const AUTH = process.env.SMOKE_AUTH_URL || 'http://localhost:4001';
const DHL = process.env.SMOKE_DHL_URL || 'http://127.0.0.1:4002';
let passed = 0,
  failed = 0,
  skipped = 0;
async function call(base, path, { method = 'GET', token, body, expected = 200 } = {}) {
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
  };
  const res = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => null);
  assert.ok(
    [expected].flat().includes(res.status),
    `${method} ${path}: expected ${expected}, got ${res.status} ${JSON.stringify(data?.error ?? '')}`,
  );
  return data;
}
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
    return true;
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message}`);
    return false;
  }
}
function skip(name) {
  skipped++;
  console.log(`SKIP ${name} (prerequisite failed)`);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let user, admin;
const post = (path, body, token = admin, expected = 200) =>
  call(NG, path, { method: 'POST', token, body, expected });
const detail = async (id) =>
  (await call(NG, `/supplier-orders/${encodeURIComponent(id)}`, { token: admin })).data;
async function create(scenario) {
  return (await post('/demo/orders', { scenario }, admin, 201)).data;
}
async function prepared(scenario) {
  let o = await create(scenario);
  for (let i = 0; i < 5; i++) {
    o = await detail(o.id);
    if (o.status === 'READY_FOR_PICKUP' || o.activeExceptionCount > 0) return o;
    try {
      await post(`/demo/orders/${o.id}/advance`);
    } catch (e) {
      o = await detail(o.id);
      if (o.activeExceptionCount || o.status === 'READY_FOR_PICKUP') return o;
      throw e;
    }
  }
  throw Error(`Preparation did not finish: ${o.id}`);
}
await test('Supplier health', async () => assert.equal((await call(NG, '/health')).status, 'ok'));
await test('DHL health', async () => {
  await call(DHL, '/health');
});
await test('Login as monitoring user and admin', async () => {
  user = (
    await call(AUTH, '/auth/login', {
      method: 'POST',
      body: { email: 'student@example.com', password: 'supersecret1' },
    })
  ).token;
  admin = (
    await call(AUTH, '/auth/login', {
      method: 'POST',
      body: { email: 'admin@example.com', password: 'supersecret1' },
    })
  ).token;
  assert.ok(user && admin);
});
await test('Missing token denied', async () => {
  await call(NG, '/supplier-orders', { expected: 401 });
});
await test('Invalid token denied', async () => {
  await call(NG, '/supplier-orders', { token: 'invalid-token', expected: 401 });
});
await test('Unauthenticated partner intake denied', async () => {
  await call(NG, '/supplier-orders', { method: 'POST', body: {}, expected: 401 });
});
if (user && admin) {
  await test('Monitor can read; cannot simulate', async () => {
    const r = await call(NG, '/supplier-orders', { token: user });
    assert.ok(r.data.length >= 9);
    await post('/demo/orders', { scenario: 'NORMAL' }, user, 403);
  });
  await test('Filters return only matching orders', async () => {
    for (const has of [true, false]) {
      const r = await call(NG, `/supplier-orders?hasException=${has}`, { token: user });
      assert.equal(r.meta.count, r.data.length);
      assert.ok(r.data.every((o) => o.activeExceptionCount > 0 === has));
    }
  });
  await test('Multiple exceptions, SKU quantities, recovery and history', async () => {
    let o = await prepared('MULTIPLE_EXCEPTIONS');
    assert.equal(o.activeExceptionCount, 2);
    assert.equal(o.preparedQuantity, 120);
    assert.equal(o.outstandingQuantity, 30);
    assert.equal(o.shipment, null);
    assert.equal(new Set(o.exceptions.map((e) => e.sku)).size, 2);
    o = (await post(`/demo/orders/${o.id}/recover`)).data;
    assert.equal(o.status, 'READY_FOR_PICKUP');
    assert.equal(o.outstandingQuantity, 0);
    assert.equal(o.activeExceptionCount, 0);
    assert.equal(o.exceptions.length, 2);
    assert.ok(o.exceptions.every((e) => e.resolvedAt && !e.active));
    assert.equal(o.shipment.pickupStatus, 'REQUESTED');
  });
  await test('Processing delay is independent of order status', async () => {
    const o = await prepared('PROCESSING_DELAY');
    assert.equal(o.status, 'PROCESSING');
    assert.ok(o.exceptions.some((e) => e.active && e.type === 'PROCESSING_DELAY'));
  });
  let order, shipment, booking;
  const booked = await test('Real DHL booking and matching SKU quantities', async () => {
    order = await prepared('NORMAL');
    assert.equal(order.status, 'READY_FOR_PICKUP');
    assert.equal(order.outstandingQuantity, 0);
    booking = {
      sender: { name: 'Novelty Goods Inc.', address: 'Hong Kong demo warehouse', country: 'HK' },
      receiver: { name: 'Gifts4U Warehouse', address: 'Middelburg demo warehouse', country: 'NL' },
      package: { lengthCm: 60, widthCm: 40, heightCm: 40, weightKg: 20 },
    };
    order = (await post(`/demo/orders/${order.id}/book-dhl`, booking)).data;
    assert.match(order.shipment.trackingNumber, /^DHL-I-\d+$/);
    assert.equal(order.shipment.pickupStatus, 'CONFIRMED');
    shipment = await call(DHL, `/shipments/${order.shipment.trackingNumber}`);
    assert.equal(shipment.sourceOrderNo, order.id);
    assert.equal(shipment.lines.length, order.lines.length);
    for (const l of order.lines)
      assert.ok(shipment.lines.some((s) => s.sku === l.sku && s.quantity === l.orderedQuantity));
    console.log(`     ${order.id} -> ${shipment.shipmentNo}`);
  });
  if (booked) {
    await test('Repeated DHL booking retains the original tracking number', async () => {
      const retry = (await post(`/demo/orders/${order.id}/book-dhl`, booking)).data;
      assert.equal(retry.shipment.trackingNumber, shipment.shipmentNo);
    });
    await test('Real DHL pickup event becomes complete supplier handover', async () => {
      const path = `/shipments/${shipment.shipmentNo}`;
      shipment = await call(DHL, path);
      if (shipment.status === 'BOOKED') {
        try {
          await call(DHL, path + '/advance', { method: 'POST', body: {} });
        } catch (e) {
          shipment = await call(DHL, path);
          if (!shipment.events.some((e) => e.status === 'PICKED_UP')) throw e;
        }
      }
      shipment = await call(DHL, path);
      assert.ok(
        shipment.events.some((e) => e.status === 'PICKED_UP'),
        'DHL did not record pickup',
      );
      for (let i = 0; i < 12; i++) {
        order = await detail(order.id);
        if (order.completeHandover) break;
        await wait(3000);
      }
      assert.equal(order.status, 'HANDED_OVER_TO_DHL');
      assert.equal(order.shipment.pickupStatus, 'COLLECTED');
      assert.ok(order.completeHandover && order.shipment.collectedAt);
      assert.equal(order.outstandingQuantity, 0);
    });
  } else skip('DHL pickup and handover');
} else
  for (const name of [
    'Monitor permissions',
    'Filters',
    'Multiple exceptions',
    'Delay',
    'DHL booking',
    'DHL pickup',
  ])
    skip(name);
console.log(`\nSUMMARY: ${passed} PASS | ${failed} FAIL | ${skipped} SKIP`);
console.log('Demo data created by this run is retained. No existing records are deleted.');
process.exitCode = failed || skipped ? 1 : 0;

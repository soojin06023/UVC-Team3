// Write-enabled integration check against a RUNNING local development stack.
// Retains the new order so it can be inspected. Never deletes/reset data.
import assert from 'node:assert/strict';
const args = new Set(process.argv.slice(2));
if (!args.has('--confirm-test-order')) {
  console.error('This test creates a Warehouse replenishment order. Use --confirm-test-order on a development stack.');
  process.exit(1);
}
const allowed = new Set(['--confirm-test-order', '--book-dhl', '--receive', '--manual-dhl']);
for (const arg of args) if (!allowed.has(arg)) throw new Error(`Unknown option ${arg}`);
if (args.has('--receive') && !args.has('--book-dhl')) throw new Error('--receive requires --book-dhl');
if (args.has('--manual-dhl') && !args.has('--book-dhl')) throw new Error('--manual-dhl requires --book-dhl');
const WH = process.env.NG_WAREHOUSE_URL || 'http://127.0.0.1:4004/warehouse';
const NG = process.env.NG_GATEWAY_URL || 'http://127.0.0.1:3000';
const CT = process.env.NG_CONTROL_TOWER_URL || 'http://127.0.0.1:4000';
const DHL = process.env.NG_DHL_URL || 'http://127.0.0.1:4002';
const key = process.env.SUPPLIER_SERVICE_KEY;
if (!key || key.length < 24) throw new Error('Set SUPPLIER_SERVICE_KEY to the key used by the running Compose stack.');
const partner = { 'x-service-key': key };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(base, path, { body, headers = {}, expected = 200, method = body === undefined ? 'GET' : 'POST' } = {}) {
  const r = await fetch(base + path, { method,
    headers: { ...headers, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000), redirect: 'error' });
  const data = await r.json().catch(() => null);
  assert.equal(r.status, expected, `${path}: HTTP ${r.status}: ${JSON.stringify(data)}`);
  return data;
}
const ng = (path, body, expected = 200) => request(NG, `/novelty-goods${path}`, { body, headers: partner, expected });
async function eventually(description, check, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let error;
  do {
    try { const result = await check(); if (result) return result; } catch (e) { error = e; }
    await wait(1500);
  } while (Date.now() < deadline);
  throw new Error(`${description} not observed before timeout${error ? ': ' + error.message : ''}`);
}
let id;
let priorAutomation;
const manualDhl = args.has('--manual-dhl');
async function advanceShipment(tracking, expectedFrom, expectedTo) {
  const path = `/shipments/${encodeURIComponent(tracking)}`;
  const before = await request(DHL, path);
  assert.equal(before.status, expectedFrom);
  assert.ok(!before.incidents.some((incident) => incident.status === 'open'), 'Unexpected open DHL incident');
  const after = await request(DHL, path + '/advance', { body: {} });
  assert.equal(after.status, expectedTo);
}
try {
  const products = (await request(WH, '/products')).data;
  const sku = process.env.NG_TEST_SKU || 'SHIRT-CUSTOM-M-WHT';
  assert.ok(products.some((p) => p.sku === sku), `Warehouse catalogue does not contain ${sku}`);
  const before = await request(CT, '/api/overview');
  assert.ok(before.noveltyVisible, 'Control Tower cannot read Novelty Goods. Fix the stack first.');
  const samples = (await ng('/supplier-orders')).data;
  assert.ok(samples.some((o) => !o.demoOnly && o.simulationEnabled) || samples.some((o) => o.demoOnly), 'Unexpected supplier DTO');
  const receipt = (await request(WH, '/supplier-orders', { body: { lines: [{ sku, quantity: 50 }] }, expected: 201 })).data;
  id = receipt.reference;
  console.log(`Created test order ${id}; receipt #${receipt.id}; ${sku} x 50`);
  const read = () => ng(`/supplier-orders/${encodeURIComponent(id)}`).then((r) => r.data);
  const act = (action, body, expected) => ng(`/integrations/orders/${encodeURIComponent(id)}/${action}`, body, expected).then((r) => r?.data);
  let order = await read();
  assert.equal(order.id, id);
  assert.equal(order.status, 'RECEIVED');
  assert.equal(order.simulationEnabled, true, 'Set NOVELTY_SIMULATION_MODE=true and recreate only Novelty Goods');
  await act('start', {});
  order = await act('simulation/prepare', { scenario: 'MULTIPLE_EXCEPTIONS' });
  assert.equal(order.preparedQuantity, 30);
  assert.equal(order.activeExceptionCount, 2);
  assert.equal(order.shipment, null);
  const quality = order.exceptions.find((e) => e.active && e.type === 'QUALITY_ISSUE');
  const shortage = order.exceptions.find((e) => e.active && e.type === 'QUANTITY_SHORTAGE');
  assert.equal(quality.affectedQuantity, 10);
  assert.equal(shortage.affectedQuantity, 10);
  console.log('PASS multiple issues on a Warehouse-originated T-shirt order (30/50 prepared)');
  const booking = { sender: { name: 'Novelty Goods Inc.', address: 'Hong Kong demonstration warehouse', country: 'HK' },
    receiver: { name: 'Gifts4U Warehouse', address: 'Middelburg demonstration warehouse', country: 'NL' },
    package: { lengthCm: 60, widthCm: 40, heightCm: 40, weightKg: 20 } };
  await act('book-dhl', booking, 409);
  const getOverview = () => request(CT, '/api/overview');
  const supplierAlerts = (data) => data.alerts.filter((a) => a.service === 'Novelty Goods' && a.text.startsWith(id + ':'));
  await eventually('two Control Tower alerts', async () => {
    const data = await getOverview();
    return supplierAlerts(data).length === 2 && data.supplierJourneys.find((j) => j.id === id)?.issue;
  });
  console.log('PASS Control Tower shows both issues; incomplete DHL booking rejected');
  order = await act('simulation/resolve', { exceptionId: quality.id });
  assert.equal(order.preparedQuantity, 40);
  assert.equal(order.activeExceptionCount, 1);
  assert.equal(order.exceptions.find((e) => e.id === quality.id).active, false);
  assert.equal(order.exceptions.find((e) => e.id === shortage.id).active, true);
  assert.equal(order.shipment, null);
  await eventually('one remaining Control Tower alert', async () => supplierAlerts(await getOverview()).length === 1);
  console.log('PASS quality issue resolved independently; shortage still blocks handover');
  order = await act('simulation/resolve', { exceptionId: shortage.id });
  assert.equal(order.preparedQuantity, 50);
  assert.equal(order.activeExceptionCount, 0);
  assert.equal(order.exceptions.length, 2);
  assert.equal(order.status, 'READY_FOR_PICKUP');
  assert.equal(order.shipment.pickupStatus, 'REQUESTED');
  await eventually('cleared Control Tower alerts', async () => supplierAlerts(await getOverview()).length === 0);
  console.log('PASS complete preparation; history retained; alerts cleared');
  if (args.has('--book-dhl')) {
    if (manualDhl) {
      priorAutomation = (await request(DHL, '/automation')).autoProcessing.enabled;
      await request(DHL, '/automation', { method: 'PUT', body: { enabled: false } });
      assert.equal((await request(DHL, '/automation')).autoProcessing.enabled, false);
      console.log('DHL auto-processing paused for deterministic development test');
    }
    order = await act('book-dhl', booking);
    assert.ok(order.shipment.trackingNumber);
    const tracking = order.shipment.trackingNumber;
    const shipment = await request(DHL, `/shipments/${encodeURIComponent(tracking)}`);
    assert.equal(shipment.sourceOrderNo, id);
    assert.ok(shipment.lines.some((l) => l.sku === sku && l.quantity === 50));
    console.log(`PASS real DHL booking ${tracking}`);
    if (manualDhl) await advanceShipment(tracking, 'BOOKED', 'PICKED_UP');
    order = await eventually('DHL pickup and supplier handover', async () => {
      const current = await act('sync-dhl', {});
      return current.completeHandover ? current : false;
    }, 180000);
    assert.equal(order.shipment.pickupStatus, 'COLLECTED');
    console.log('PASS real pickup event confirmed handover');
    if (args.has('--receive')) {
      if (manualDhl) {
        await advanceShipment(tracking, 'PICKED_UP', 'IN_TRANSIT');
        await advanceShipment(tracking, 'IN_TRANSIT', 'OUT_FOR_DELIVERY');
        await advanceShipment(tracking, 'OUT_FOR_DELIVERY', 'DELIVERED');
      } else {
        // Stop immediately on a blocked shipment instead of silently polling for minutes.
        const deadline = Date.now() + 360000;
        while (true) {
          const current = await request(DHL, `/shipments/${encodeURIComponent(tracking)}`);
          if (current.status === 'DELIVERED') break;
          const blocked = current.incidents.filter((incident) => incident.status === 'open');
          if (blocked.length) throw new Error(`DHL ${tracking} is blocked by ${blocked.map((incident) => incident.type + ' #' + incident.id).join(', ')}. Resolve in the DHL planner or use --manual-dhl for deterministic development tests.`);
          if (Date.now() >= deadline) throw new Error('DHL delivery not observed before timeout');
          await wait(1500);
        }
      }
      const currentReceipt = (await request(WH, '/receipts')).data.find((r) => r.reference === id);
      assert.ok(currentReceipt);
      const locations = (await request(WH, '/locations')).data;
      const location = locations.find((l) => l.code === 'IN-01');
      assert.ok(location, 'Goods-in location is missing');
      const inventory = async () => (await request(WH, '/inventory')).data.filter((r) => r.productId === currentReceipt.lines[0].productId).reduce((sum, r) => sum + r.quantity, 0);
      const stockBefore = await inventory();
      const remaining = currentReceipt.lines.filter((l) => l.expectedQty > l.receivedQty).map((l) => ({ lineId: l.id, locationId: location.id, receivedQty: l.expectedQty - l.receivedQty }));
      assert.equal(remaining.reduce((sum, l) => sum + l.receivedQty, 0), 50, 'Unexpected pre-existing receipt progress');
      await eventually('Control Tower goods-in available', async () => {
        const overview = await getOverview();
        return overview.supplierJourneys.find((journey) => journey.id === id)?.stages.some((stage) => stage.action?.id === `receive:${currentReceipt.id}`);
      });
      const received = await request(CT, `/api/actions/${encodeURIComponent(`receive:${currentReceipt.id}`)}`, { body: {} });
      assert.equal(received.ok, true, received.error || 'Control Tower receive action failed');
      const completed = (await request(WH, '/receipts')).data.find((r) => r.reference === id);
      assert.equal(completed.status, 'RECEIVED');
      assert.equal(await inventory(), stockBefore + 50, 'Run on a quiet test stack (no concurrent stock movements).');
      console.log('PASS delivered receipt and warehouse inventory increased by 50');
    }
  }
  console.log(`SUCCESS: test order retained for inspection: ${id}`);
} catch (error) {
  console.error(`FAIL${id ? ` (test order retained: ${id})` : ''}: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (priorAutomation !== undefined) {
    try {
      await request(DHL, '/automation', { method: 'PUT', body: { enabled: priorAutomation } });
      console.log('DHL automation restored');
    } catch (error) {
      console.error('Could not restore DHL automation; check the DHL planner:', error.message);
      process.exitCode = 1;
    }
  }
}

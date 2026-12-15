import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import express from 'express';
import type { Server } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { SupplierOrderService } from '../src/services/SupplierOrderService.js';

type JsonSerialized<T> = T extends Date
  ? string
  : T extends object
    ? { [K in keyof T]: JsonSerialized<T[K]> }
    : T;
type OrderDto = JsonSerialized<Awaited<ReturnType<SupplierOrderService['get']>>>;

function orderData(response: { json: unknown }): OrderDto {
  const envelope = response.json as { data?: OrderDto } | null;
  if (!envelope?.data) throw new Error('Expected supplier order response');
  return envelope.data;
}

function errorCode(response: { json: unknown }): string | undefined {
  const envelope = response.json as { error?: { code?: string } } | null;
  return envelope?.error?.code;
}

// Real HTTP routes and real Prisma transactions against a disposable SQLite database.
// Never uses the developer database, Docker volumes or DHL network.
const key = 'isolated-test-key-123456789012345';
const envKeys = ['DATABASE_URL', 'SUPPLIER_SERVICE_KEY', 'SIMULATION_MODE'] as const;
const originalEnv = envKeys.map((name) => [name, process.env[name]] as const);
let dir: string;
let server: Server | undefined;
let prisma: typeof import('../src/lib/prisma.js').prisma | undefined;
let base: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ng-simulation-'));
  const file = join(dir, 'test.sqlite');
  const db = new Database(file);
  try {
    for (const migration of ['20261207205327_init', '20261215190000_exception_affected_quantity']) {
      db.exec(readFileSync(new URL(`../prisma/migrations/${migration}/migration.sql`, import.meta.url), 'utf8'));
    }
  } finally {
    db.close();
  }
  process.env.DATABASE_URL = `file:${file.replace(/\\/g, '/')}`;
  process.env.SUPPLIER_SERVICE_KEY = key;
  process.env.SIMULATION_MODE = 'true';
  ({ prisma } = await import('../src/lib/prisma.js'));
  const { integrationsRouter } = await import('../src/routes/integrations.js');
  const { supplierOrdersRouter } = await import('../src/routes/supplierOrders.js');
  const { errorHandler } = await import('../src/middleware/errorHandling.js');
  const app = express();
  app.use(express.json());
  app.use('/supplier-orders', supplierOrdersRouter);
  app.use('/integrations', integrationsRouter);
  app.use(errorHandler);
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  const address = server!.address();
  if (!address || typeof address === 'string') throw new Error('HTTP test server unavailable');
  base = `http://127.0.0.1:${address.port}`;
}, 30000);

afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server!.close(() => resolve()));
  }
  await prisma?.$disconnect();
  for (const [name, value] of originalEnv) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
  if (dir) rmSync(dir, { recursive: true, force: true });
}, 30000);

async function call(path: string, body?: unknown, auth = true) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(auth ? { 'x-service-key': key } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return { status: response.status, json: (await response.json()) as unknown };
}
const orderPath = (id: string) => `/supplier-orders/${id}`;
const integration = (id: string, action: string) => `/integrations/orders/${id}/${action}`;
async function create(lines = [{ sku: 'SHIRT-CUSTOM-M-WHT', orderedQuantity: 100 }]) {
  const id = 'SUP-W-TEST-' + randomUUID().slice(0, 8);
  expect((await call('/supplier-orders', { id, lines })).status).toBe(201);
  expect((await call(integration(id, 'start'), {})).status).toBe(200);
  return id;
}
const booking = {
  sender: { name: 'Novelty Goods', address: 'Hong Kong example', country: 'HK' },
  receiver: { name: 'Gifts4U', address: 'Middelburg example', country: 'NL' },
  package: { lengthCm: 20, widthCm: 20, heightCm: 20, weightKg: 1 }
};

describe('integrated supplier simulation over HTTP', () => {
  it('protects simulation with service credentials and the explicit feature flag', async () => {
    const id = await create();
    expect((await call(integration(id, 'simulation/prepare'), { scenario: 'QUALITY_ISSUE' }, false)).status).toBe(401);
    process.env.SIMULATION_MODE = 'false';
    try {
      const denied = await call(integration(id, 'simulation/prepare'), { scenario: 'QUALITY_ISSUE' });
      expect(denied.status).toBe(403);
      expect(errorCode(denied)).toBe('SIMULATION_DISABLED');
      expect(orderData(await call(orderPath(id))).simulationEnabled).toBe(false);
    } finally {
      process.env.SIMULATION_MODE = 'true';
    }
    expect(orderData(await call(orderPath(id))).preparedQuantity).toBe(0);
  });
  it('rejects modification of standalone example IDs', async () => {
    const result = await call(integration('SUP-0107', 'simulation/prepare'), { scenario: 'NORMAL' });
    expect(result.status).toBe(409);
  });
  it('records and independently recovers real SKU quality issues, then creates one pending shipment', async () => {
    const id = await create();
    const prepared = await call(integration(id, 'simulation/prepare'), { scenario: 'QUALITY_ISSUE', sku: 'SHIRT-CUSTOM-M-WHT', affectedQuantity: 10 });
    expect(prepared.status).toBe(200);
    const order = orderData(prepared);
    expect(order.demoOnly).toBe(false);
    expect(order.simulationEnabled).toBe(true);
    expect(order.status).toBe('PROCESSING');
    expect(order.preparedQuantity).toBe(90);
    expect(order.activeExceptionCount).toBe(1);
    expect(order.shipment).toBeNull();
    expect(order.exceptions[0]).toMatchObject({ type: 'QUALITY_ISSUE', affectedQuantity: 10, sku: 'SHIRT-CUSTOM-M-WHT', active: true });
    expect((await call(integration(id, 'book-dhl'), booking)).status).toBe(409);
    const resolved = await call(integration(id, 'simulation/resolve'), { exceptionId: order.exceptions[0].id });
    expect(resolved.status).toBe(200);
    expect(orderData(resolved)).toMatchObject({ status: 'READY_FOR_PICKUP', preparedQuantity: 100, activeExceptionCount: 0 });
    expect(orderData(resolved).exceptions[0]).toMatchObject({ id: order.exceptions[0].id, affectedQuantity: 10, active: false });
    const shipment = orderData(resolved).shipment;
    expect(shipment).not.toBeNull();
    expect(shipment?.pickupStatus).toBe('REQUESTED');
    expect(shipment?.trackingNumber).toBeNull();
    expect((await call(integration(id, 'simulation/resolve'), { exceptionId: order.exceptions[0].id })).status).toBe(409);
    const retry = await call(integration(id, 'preparation'), { lines: [{ sku: 'SHIRT-CUSTOM-M-WHT', preparedQuantity: 100 }], exceptions: [] });
    expect(retry.status).toBe(200);
    expect(orderData(retry).shipment).toEqual(orderData(resolved).shipment);
  });
  it('resolves two issues on the same SKU separately and never hands over partial stock', async () => {
    const id = await create();
    const prepared = await call(integration(id, 'simulation/prepare'), { scenario: 'MULTIPLE_EXCEPTIONS' });
    expect(prepared.status).toBe(200);
    const order = orderData(prepared);
    expect(order.activeExceptionCount).toBe(2);
    expect(order.preparedQuantity).toBe(60);
    const first = await call(integration(id, 'simulation/resolve'), { exceptionId: order.exceptions[0].id });
    expect(first.status).toBe(200);
    expect(orderData(first)).toMatchObject({ status: 'PROCESSING', activeExceptionCount: 1, preparedQuantity: 80, shipment: null });
    expect((await call(integration(id, 'book-dhl'), booking)).status).toBe(409);
    const active = orderData(first).exceptions.find((item) => item.active);
    if (!active) throw new Error('Expected remaining active exception');
    const second = await call(integration(id, 'simulation/resolve'), { exceptionId: active.id });
    expect(second.status).toBe(200);
    expect(orderData(second)).toMatchObject({ status: 'READY_FOR_PICKUP', activeExceptionCount: 0, preparedQuantity: 100 });
    expect(orderData(second).exceptions).toHaveLength(2);
    expect(orderData(second).exceptions.every((item) => !item.active && item.resolvedAt)).toBe(true);
  });
  it('simulates an order-level delay without backdating and clears it on completion', async () => {
    const id = await create();
    const started = orderData(await call(orderPath(id)));
    const delayed = await call(integration(id, 'simulation/prepare'), { scenario: 'PROCESSING_DELAY' });
    expect(delayed.status).toBe(200);
    expect(orderData(delayed).processingStartedAt).toBe(started.processingStartedAt);
    expect(orderData(delayed).expectedReadyAt).toBe(started.expectedReadyAt);
    const exception = orderData(delayed).exceptions[0];
    expect(exception).toMatchObject({ type: 'PROCESSING_DELAY', active: true, sku: null });
    const resolved = await call(integration(id, 'simulation/resolve'), { exceptionId: exception.id });
    expect(resolved.status).toBe(200);
    expect(orderData(resolved).status).toBe('READY_FOR_PICKUP');
    expect(orderData(resolved).exceptions[0].active).toBe(false);
  });
  it('keeps the old full-snapshot contract and rejects impossible affected quantities atomically', async () => {
    const id = await create();
    const lines = [{ sku: 'SHIRT-CUSTOM-M-WHT', preparedQuantity: 90 }];
    const exceptions = [{ sku: 'SHIRT-CUSTOM-M-WHT', type: 'QUALITY_ISSUE', description: '10 damaged' }];
    const bad = await call(integration(id, 'preparation'), { lines, exceptions: [{ ...exceptions[0], affectedQuantity: 11 }] });
    expect(bad.status).toBe(400);
    expect(orderData(await call(orderPath(id))).preparedQuantity).toBe(0);
    const legacy = await call(integration(id, 'preparation'), { lines, exceptions });
    expect(legacy.status).toBe(200);
    expect(orderData(legacy).exceptions[0].affectedQuantity).toBeNull();
    const repeat = await call(integration(id, 'preparation'), { lines, exceptions });
    expect(repeat.status).toBe(200);
    expect(orderData(repeat).updatedAt).toBe(orderData(legacy).updatedAt);
    expect(orderData(repeat).exceptions).toEqual(orderData(legacy).exceptions);
    const noCount = await call(integration(id, 'simulation/resolve'), { exceptionId: orderData(legacy).exceptions[0].id });
    expect(noCount.status).toBe(400);
    const resolved = await call(integration(id, 'simulation/resolve'), { exceptionId: orderData(legacy).exceptions[0].id, replacementQuantity: 10 });
    expect(resolved.status).toBe(200);
    expect(orderData(resolved).status).toBe('READY_FOR_PICKUP');
  });
});

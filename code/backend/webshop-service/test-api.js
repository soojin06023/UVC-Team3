#!/usr/bin/env node

/**
 * WEBSHOP-SERVICE API SMOKE TEST
 *
 * Run the server first (with seeded data): npm run prisma:seed && npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4003), or BASE_URL if set.
 * Note: it places an order as customer@example.com and changes WEB-1041; reseed afterwards.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4003}`;
let failures = 0;
let token = '';

async function request(method, path, body) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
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

const products = await request('GET', '/products');
check('GET /products lists the catalogue with stock', products.status === 200 && products.data.length > 0 && 'availableQty' in products.data[0], products.status);

const mugs = await request('GET', '/products?type=mug');
check('GET /products?type=mug lists only mugs', mugs.status === 200 && mugs.data.every((p) => p.productType === 'mug'), mugs.status);

const xmas = await request('GET', '/products?collection=christmas');
check('GET /products?collection=christmas lists the Christmas selection', xmas.status === 200 && xmas.data.length > 0 && xmas.data.every((p) => p.collection === 'christmas'), xmas.status);

const sale = await request('GET', '/products?discounted=true');
check('GET /products?discounted=true lists only discounted gifts', sale.status === 200 && sale.data.length > 0 && sale.data.every((p) => p.originalPriceCents > p.priceCents), sale.status);

const code = await request('GET', '/discount-codes/welcome10');
check('GET /discount-codes/:code → 10%', code.status === 200 && code.data.percent === 10, code);

const noBasket = await request('GET', '/basket');
check('GET /basket without login → 401', noBasket.status === 401, noBasket);

const badLogin = await request('POST', '/customers/login', { email: 'customer@example.com', password: 'wrong' });
check('Login with a wrong password → 401', badLogin.status === 401, badLogin);

const login = await request('POST', '/customers/login', { email: 'customer@example.com', password: 'supersecret1' });
check('POST /customers/login → token', login.status === 200 && !!login.data.token && !login.data.customer.passwordHash, login);
token = login.data?.token;

const soldOut = await request('POST', '/basket/items', { sku: 'PLUSH-GIRAFFE', quantity: 1 });
check('Out-of-stock SKU cannot be added (WS-01) → 409', soldOut.status === 409, soldOut);

const rude = await request('POST', '/basket/items', { sku: 'MUG-CUSTOM-WHT', quantity: 1, customText: 'nazi' });
check('Text that fails the content check → 422', rude.status === 422, rude);

const tooLong = await request('POST', '/basket/items', { sku: 'MUG-CUSTOM-WHT', quantity: 1, customText: 'x'.repeat(61) });
check('Custom text over 60 characters → 422', tooLong.status === 422, tooLong);

const fixed = await request('POST', '/basket/items', { sku: 'MUG-XMAS-RED', quantity: 1, customText: 'Hi' });
check('Text on a fixed-design gift → 422', fixed.status === 422, fixed);

const add = await request('POST', '/basket/items', { sku: 'MUG-CUSTOM-WHT', quantity: 2, customText: 'Proost!' });
check('POST /basket/items adds a personalised mug', add.status === 201 && add.data.items.some((i) => i.sku === 'MUG-CUSTOM-WHT'), add);

const checkout = {
  email: 'customer@example.com',
  phone: '+31 6 1234 5678',
  deliveryAddress: { street: 'Lange Delft 21', postcode: '4331 AJ', city: 'Middelburg', country: 'NL' },
  paymentMethod: 'IDEAL',
};

const onInvoice = await request('POST', '/orders', { ...checkout, paymentMethod: 'INVOICE' });
check('Private customer cannot pay on invoice → 400', onInvoice.status === 400, onInvoice);

const failed = await request('POST', '/orders', { ...checkout, simulatePaymentFailure: true });
check('Failed payment creates no order (A1) → 402', failed.status === 402, failed);

const badCode = await request('POST', '/orders', { ...checkout, discountCode: 'NOPE' });
check('Unknown discount code → 400', badCode.status === 400, badCode);

const order = await request('POST', '/orders', { ...checkout, discountCode: 'WELCOME10' });
check('POST /orders creates WEB-nnnn with an invoice, delivery and discount', order.status === 201 && /^WEB-\d{4}$/.test(order.data.webOrderNo) && !!order.data.invoice && order.data.deliveryCents === 499 && order.data.discountCents > 0, order);

const basket = await request('GET', '/basket');
check('Basket is empty after the order', basket.status === 200 && basket.data.items.length === 0, basket);

const mine = await request('GET', `/orders/${order.data?.webOrderNo}`);
check('GET /orders/:no shows my order', mine.status === 200 && mine.data.status === 'PLACED', mine.status);

const notMine = await request('GET', '/orders/WEB-1041');
check("Another customer's order → 404", notMine.status === 404, notMine);

const early = await request('POST', `/orders/${order.data?.webOrderNo}/received`);
check('Cannot confirm receipt before shipping → 409', early.status === 409, early);

const advance = await request('POST', '/orders/WEB-1041/advance');
check('POST /orders/:no/advance → DELIVERED', advance.status === 200 && advance.data.status === 'DELIVERED', advance);

const feed = await request('GET', `/status-feed?since=${encodeURIComponent(startedAt)}`);
check('GET /status-feed shows the new order and WEB-1041', feed.status === 200 && feed.data.orders.length >= 2, feed.data);

const transport = await request('GET', '/orders/WEB-1042/transport-request');
check('GET /orders/:no/transport-request gives DHL sender, receiver and parcel', transport.status === 200 && transport.data.sourceOrderNo === 'WEB-1042' && transport.data.weightKg > 0, transport);

const missing = await request('GET', '/products/NOPE-1');
check('Unknown product → 404', missing.status === 404, missing);

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);

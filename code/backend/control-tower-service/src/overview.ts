import { services, screens, tryCall, monitorToken } from './services.js';
import { events } from './events.js';

// Alerts someone dismissed in the control tower (kept until the control tower restarts)
export const dismissed = new Set<string>();

// Reads every service and links their records into journeys:
//   Customer order: Webshop WEB-nnnn → Warehouse order (externalId) → DHL (WH-WEB-nnnn) → PrintZ order (externalRef) → DHL (PRZ-nnnn)
//   Supplier order: Warehouse SUP-... → Novelty Goods order (same id) → DHL (same id) → Warehouse goods receipt

type State = 'done' | 'active' | 'problem' | 'waiting';
export type Stage = { service: string; ref: string | null; status: string; state: State; note?: string; action?: { id: string; label: string } };

const DHL_PROBLEMS = ['HELD_AT_CUSTOMS', 'STRIKE', 'UNKNOWN', 'RETURNED'];
const waiting = (service: string, note = 'Not reached yet'): Stage => ({ service, ref: null, status: '—', state: 'waiting', note });

const healthTargets = [
  ['Webshop', 'webshop', services.webshop, screens.webshop],
  ['Warehouse', 'warehouse', services.warehouse, screens.warehouse],
  ['PrintZ', 'printz', services.printz, screens.printz],
  ['Novelty Goods', 'novelty', services.novelty, screens.novelty],
  ['DHL', 'dhl', services.dhl, screens.dhl],
  ['Auth', 'auth', services.auth, null],
  ['API gateway', 'gateway', services.gateway, null],
] as const;

function dhlStage(shipment: any): Stage {
  if (!shipment) return waiting('DHL', 'No shipment yet');
  const openIncident = shipment.incidents?.length > 0;
  return {
    service: 'DHL',
    ref: shipment.shipmentNo,
    status: shipment.status,
    state: shipment.status === 'DELIVERED' ? 'done' : openIncident || DHL_PROBLEMS.includes(shipment.status) ? 'problem' : 'active',
    note: shipment.events?.[0]?.location ?? undefined,
  };
}

export async function buildOverview() {
  const token = await monitorToken();
  const [health, webshopFeed, whOrders, whReceipts, whExceptions, whInventory, przOrders, przIssues, dhlShipments, noveltyOrders] =
    await Promise.all([
      Promise.all(
        healthTargets.map(async ([name, key, url, screen]) => {
          const started = Date.now();
          const body = await tryCall(`${url}/health`);
          return { key, name, url, screen, up: !!body, ms: Date.now() - started };
        }),
      ),
      tryCall(`${services.webshop}/status-feed`),
      tryCall(`${services.warehouse}/warehouse/orders`),
      tryCall(`${services.warehouse}/warehouse/receipts`),
      tryCall(`${services.warehouse}/warehouse/exceptions?status=OPEN`),
      tryCall(`${services.warehouse}/warehouse/inventory`),
      tryCall(`${services.printz}/printz/orders`),
      tryCall(`${services.printz}/printz/issues`),
      tryCall(`${services.dhl}/shipments`),
      token ? tryCall(`${services.novelty}/supplier-orders?scope=all`, { headers: { Authorization: `Bearer ${token}` } }) : null,
    ]);

  const webOrders: any[] = webshopFeed?.orders ?? [];
  const warehouseOrders: any[] = whOrders?.data ?? [];
  const receipts: any[] = whReceipts?.data ?? [];
  const printzOrders: any[] = Array.isArray(przOrders) ? przOrders : [];
  const supplierOrders: any[] = noveltyOrders?.data ?? [];
  const shipmentFor = (orderNo: string) => shipments.find((s) => s.sourceOrderNo === orderNo);
  const przNo = (id: number) => `PRZ-${String(id).padStart(4, '0')}`;
  // Every DHL shipment counts, simulated requests included. Only DHL's built-in demo history
  // (order numbers in the 9000 range, e.g. PRZ-9028) is left out: nobody here can act on it.
  const shipments: any[] = (Array.isArray(dhlShipments) ? dhlShipments : []).filter(
    (s) => !/^(PRZ|SUP|WH)-9\d{3}$/.test(String(s.sourceOrderNo ?? '')),
  );

  // ---------- customer orders ----------
  const customerJourneys = webOrders
    .sort((a, b) => new Date(b.orderedAt).getTime() - new Date(a.orderedAt).getTime())
    .map((order) => {
      const wh = warehouseOrders.find((o) => o.externalId === order.webOrderNo);
      const prz = printzOrders.find((o) => o.externalRef === order.webOrderNo);
      const dhl = prz ? shipmentFor(przNo(prz.id)) : undefined;
      const final = ['COMPLETED', 'DELIVERED'].includes(order.status);
      const stages: Stage[] = [
        {
          service: 'Webshop',
          ref: order.webOrderNo,
          status: order.status,
          state: order.status === 'CANCELLED' ? 'problem' : final ? 'done' : 'active',
          note: `${order.priority}, ${order.customer?.companyName ?? order.customer?.name ?? ''}`,
        },
        wh
          ? {
              service: 'Warehouse',
              ref: `#${wh.id}`,
              status: wh.status,
              state: wh.status === 'DISPATCHED' ? 'done' : 'active',
              action: wh.status === 'DISPATCHED' ? undefined : { id: `warehouse:${wh.id}`, label: nextWarehouseLabel(wh.status) },
            }
          : waiting('Warehouse', order.status === 'PLACED' ? 'Warehouse picks it up within 10 s' : 'Order history, before go-live'),
        wh?.status === 'DISPATCHED'
          ? { ...dhlStage(shipmentFor(`WH-${order.webOrderNo}`)), service: 'DHL to PrintZ' }
          : waiting('DHL to PrintZ', 'Booked when the warehouse dispatches'),
        prz
          ? {
              service: 'PrintZ',
              ref: przNo(prz.id),
              status: prz.status?.name ?? '?',
              state: ['Shipped', 'Delivered'].includes(prz.status?.name) ? 'done' : prz.issues?.some((i: any) => i.isActive) ? 'problem' : 'active',
              action: prz.status?.name === 'Received' ? { id: `printz:${prz.id}`, label: 'Start printing' } : prz.status?.name === 'In production' ? { id: `printz:${prz.id}`, label: 'Mark shipped' } : undefined,
            }
          : waiting('PrintZ', 'Arrives when DHL delivers the blanks'),
        prz ? { ...dhlStage(dhl), service: 'DHL to customer' } : waiting('DHL to customer', 'Booked when PrintZ ships'),
      ];
      // Finished: closed in the webshop, or DHL delivered it to the customer
      const archived = ['COMPLETED', 'DELIVERED', 'CANCELLED'].includes(order.status) || stages[stages.length - 1].state === 'done';
      const search = [
        order.webOrderNo, order.status, order.priority, order.customer?.name, order.customer?.companyName, order.customer?.email,
        ...(order.lines ?? []).map((l: any) => l.sku), ...stages.map((st) => st.ref ?? ''),
      ].join(' ').toLowerCase();
      return {
        id: order.webOrderNo,
        priority: order.priority,
        orderedAt: order.orderedAt,
        customer: { ...order.customer, accountType: order.priority },
        archived,
        issue: stages.some((st) => st.state === 'problem'),
        search,
        stages,
      };
    });

  // ---------- supplier orders ----------
  const supplierIds = new Set<string>([
    ...receipts.filter((r) => r.reference?.startsWith('SUP-')).map((r) => r.reference),
    // All Novelty Goods orders are listed; only our own (with a goods receipt) raise alerts
    ...supplierOrders.map((o) => o.id),
  ]);
  const supplierJourneys = [...supplierIds]
    .map((id) => {
      const receipt = receipts.find((r) => r.reference === id);
      const ng = supplierOrders.find((o) => o.id === id);
      const dhl = shipmentFor(id);
      const ngAction = !ng
        ? undefined
        : ng.status === 'RECEIVED'
          ? { id: `novelty:${id}`, label: 'Start preparing' }
          : ng.status === 'PROCESSING'
            ? { id: `novelty:${id}`, label: 'Mark prepared' }
            : ng.status === 'READY_FOR_PICKUP' && ng.shipment?.pickupStatus === 'REQUESTED'
              ? { id: `novelty:${id}`, label: 'Book DHL pickup' }
              : undefined;
      const stages: Stage[] = [
        receipt
          ? { service: 'Warehouse', ref: id, status: 'ORDERED', state: 'done', note: receipt.lines?.map((l: any) => `${l.expectedQty}× ${l.product?.sku}`).join(', ') }
          : { service: 'Warehouse', ref: id, status: 'not from this warehouse', state: 'waiting', note: 'Demo order in Novelty Goods' },
        ng
          ? {
              service: 'Novelty Goods',
              ref: ng.id,
              status: ng.status,
              state: ng.exceptions?.some((e: any) => !e.resolvedAt) ? 'problem' : ng.status === 'HANDED_OVER_TO_DHL' ? 'done' : 'active',
              note: ng.shipment?.pickupStatus ? `pickup ${ng.shipment.pickupStatus}` : undefined,
              action: ngAction,
            }
          : waiting('Novelty Goods', 'Not received by the supplier'),
        dhlStage(dhl),
        receipt
          ? {
              service: 'Goods-in',
              ref: `#${receipt.id}`,
              status: receipt.status,
              state: receipt.status === 'RECEIVED' ? 'done' : dhl?.status === 'DELIVERED' ? 'active' : 'waiting',
              note: receipt.notes ?? undefined,
              action: dhl?.status === 'DELIVERED' && receipt.status !== 'RECEIVED' ? { id: `receive:${receipt.id}`, label: 'Receive goods' } : undefined,
            }
          : waiting('Goods-in', '—'),
      ];
      const archived = receipt ? receipt.status === 'RECEIVED' : ng?.status === 'HANDED_OVER_TO_DHL' && dhl?.status === 'DELIVERED';
      const search = [id, ng?.status, receipt?.status, dhl?.shipmentNo, ...(receipt?.lines ?? []).map((l: any) => l.product?.sku), ...(ng?.lines ?? []).map((l: any) => l.sku)]
        .join(' ')
        .toLowerCase();
      return { id, createdAt: ng?.createdAt ?? receipt?.createdAt, archived, issue: stages.some((st) => st.state === 'problem'), search, stages };
    })
    .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime());

  // ---------- alerts ----------
  const alerts: { service: string; text: string; key?: string }[] = [];
  for (const e of whExceptions?.data ?? []) alerts.push({ service: 'Warehouse', text: `${e.type}: ${e.description}`, key: `whx|${e.id}` });
  for (const i of Array.isArray(przIssues) ? przIssues : []) {
    if (i.isActive) alerts.push({ service: 'PrintZ', text: `${i.issueType?.name ?? 'Issue'} on order ${przNo(i.orderId)}${i.description ? `: ${i.description}` : ''}` });
  }
  for (const s of shipments) {
    for (const inc of s.incidents ?? []) alerts.push({ service: 'DHL', text: `${s.shipmentNo} (${s.sourceOrderNo}): ${String(inc.type).toLowerCase()}, affects ${String(inc.effect).toLowerCase()}` });
  }
  for (const o of supplierOrders) {
    // Only our own orders matter here. Novelty Goods also holds demo orders of other customers,
    // and their supplier-side problems are not something the warehouse can act on.
    if (!receipts.some((r) => r.reference === o.id)) continue;
    for (const ex of o.exceptions ?? []) {
      if (ex.resolvedAt) continue; // fixed at the supplier, nothing to watch
      const what = String(ex.type).toLowerCase().replace(/_/g, ' ');
      alerts.push({ service: 'Novelty Goods', text: `${o.id}: ${what}${ex.sku ? ` (${ex.sku})` : ''}${ex.description ? `. ${ex.description}` : ''}` });
    }
  }
  if (webshopFeed?.openComplaints) alerts.push({ service: 'Webshop', text: `${webshopFeed.openComplaints} open complaint(s) or return(s)` });

  for (const a of alerts) a.key ??= `${a.service}|${a.text}`;
  const openAlerts = alerts.filter((a) => !dismissed.has(a.key!));
  alerts.length = 0;
  alerts.push(...openAlerts);

  // Webshop catalogue, for the selling prices behind best and worst sellers
  const catalogue: any[] | null = await tryCall(`${services.webshop}/products`);

  // Stock per product over all locations, compared with its reorder level
  const products = await tryCall(`${services.warehouse}/warehouse/products`);
  const available = new Map<number, number>();
  for (const row of whInventory?.data ?? []) available.set(row.productId, (available.get(row.productId) ?? 0) + row.available);
  // Stock per product: on hand, reserved, available, on its way from Novelty Goods
  const incoming = new Map<number, number>();
  for (const r of receipts) {
    if (r.status === 'RECEIVED') continue;
    for (const l of r.lines ?? []) incoming.set(l.productId, (incoming.get(l.productId) ?? 0) + Math.max(0, l.expectedQty - l.receivedQty));
  }
  // Low stock is only a problem while nothing is on its way: once an order at Novelty Goods covers it,
  // the product shows as "ordered" instead. Fully received stock above the reorder level is fine again.
  const lowStock = (products?.data ?? [])
    .filter((p: any) => p.reorderLevel > 0 && (available.get(p.id) ?? 0) <= p.reorderLevel)
    .filter((p: any) => (available.get(p.id) ?? 0) + (incoming.get(p.id) ?? 0) <= p.reorderLevel)
    .filter((p: any) => !dismissed.has(`low|${p.sku}`))
    .map((p: any) => ({ sku: p.sku, name: p.name, available: available.get(p.id) ?? 0, reorderLevel: p.reorderLevel, key: `low|${p.sku}` }));

  const stock = (products?.data ?? [])
    .map((p: any) => {
      const rows = (whInventory?.data ?? []).filter((r: any) => r.productId === p.id);
      const onHand = rows.reduce((n: number, r: any) => n + r.quantity, 0);
      const reserved = rows.reduce((n: number, r: any) => n + r.reserved, 0);
      const free = onHand - reserved;
      return {
        sku: p.sku,
        name: p.name,
        onHand,
        reserved,
        available: free,
        incoming: incoming.get(p.id) ?? 0,
        reorderLevel: p.reorderLevel,
        locations: rows.filter((r: any) => r.quantity > 0).map((r: any) => `${r.location?.code ?? '?'}: ${r.quantity}`),
        status:
          free > p.reorderLevel ? 'ok' : free + (incoming.get(p.id) ?? 0) > p.reorderLevel ? 'ordered' : free <= 0 ? 'out' : 'low',
      };
    })
    .sort((a: any, b: any) => ['out', 'low', 'ordered', 'ok'].indexOf(a.status) - ['out', 'low', 'ordered', 'ok'].indexOf(b.status) || a.sku.localeCompare(b.sku));

  const counts = {
    customerOrders: webOrders.length,
    openCustomerOrders: webOrders.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status)).length,
    inPrinting: printzOrders.filter((o) => ['Received', 'In production'].includes(o.status?.name)).length,
    shipmentsMoving: shipments.filter((s) => !['DELIVERED', 'RETURNED'].includes(s.status)).length,
    // KPI: on-time delivery rate, share of delivered DHL shipments that arrived by their ETA
    ...onTimeDelivery(shipments),
    // Finance KPIs from the webshop's orders (the only service that records money)
    finance: finance(webOrders, webshopFeed?.complaints ?? []),
    sellers: sellers(webOrders, catalogue ?? []),
    supplierOrdersOpen: supplierJourneys.filter((j: any) => !j.archived).length,
    alerts: alerts.length,
  };

  // ---------- route map ----------
  // Services are the stops; DHL shipments are the lines between them (one line per active shipment).
  const up = (key: string) => health.find((h) => h.key === key)?.up ?? false;
  const roleOf = (party: any) => party?.role ?? 'customer';
  const ROUTES = [
    { id: 'novelty-warehouse', from: 'supplier', to: 'warehouse' },
    { id: 'warehouse-printz', from: 'warehouse', to: 'printz' },
    { id: 'printz-customer', from: 'printz', to: 'customer' },
  ];
  const routes = ROUTES.map((route) => {
    const onRoute = shipments.filter(
      (s) => roleOf(s.sender) === route.from && roleOf(s.receiver) === route.to && !['DELIVERED', 'RETURNED'].includes(s.status),
    );
    return {
      id: route.id,
      shipments: onRoute.map((s) => ({
        shipmentNo: s.shipmentNo,
        orderNo: s.sourceOrderNo,
        status: s.status,
        // Blue on the map: DHL does not know where the shipment is
        unknown: s.status === 'UNKNOWN' && !(s.incidents?.length > 0),
        problem: s.incidents?.length > 0 || (DHL_PROBLEMS.includes(s.status) && s.status !== 'UNKNOWN'),
      })),
    };
  });
  const problemsOf = (service: string) => alerts.filter((a) => a.service === service).map((a) => ({ text: a.text, key: a.key! }));
  const node = (key: string, isUp: boolean, items: { text: string; key: string }[]) => ({
    key,
    up: isUp,
    // green = fine, red = running but has a problem, blue = unknown (service down or not answering)
    state: !isUp ? 'unknown' : items.length ? 'bad' : 'good',
    problems: isUp ? items.map((i) => i.text) : ['Not responding'],
    keys: isUp ? items.map((i) => i.key) : [''],
  });
  const network = {
    nodes: [
      node('customer', up('webshop'), problemsOf('Webshop')),
      node('webshop', up('webshop'), []),
      node('warehouse', up('warehouse'), [...problemsOf('Warehouse'), ...lowStock.map((p: any) => ({ text: `Low stock: ${p.sku} (${p.available} left)`, key: p.key }))]),
      node('printz', up('printz'), problemsOf('PrintZ')),
      node('novelty', up('novelty'), problemsOf('Novelty Goods')),
    ],
    routes,
    dhlUp: up('dhl'),
  };

  return {
    at: new Date(),
    network,
    health,
    counts,
    customerJourneys,
    supplierJourneys,
    stock,
    alerts,
    lowStock,
    events: events.slice(0, 40),
    noveltyVisible: !!noveltyOrders,
  };
}

function nextWarehouseLabel(status: string) {
  switch (status) {
    case 'RECEIVED':
      return 'Reserve stock';
    case 'RESERVED':
    case 'PICKING':
      return 'Pick';
    case 'PICKED':
      return 'Pack';
    case 'PACKED':
      return 'Ready for dispatch';
    case 'READY_FOR_DISPATCH':
      return 'Dispatch (DHL to PrintZ)';
    default:
      return 'Next step';
  }
}

function onTimeDelivery(shipments: any[]) {
  const delivered = shipments.filter((s) => s.status === 'DELIVERED' && s.deliveredAt && s.eta);
  const onTime = delivered.filter((s) => new Date(s.deliveredAt) <= new Date(s.eta)).length;
  const now = new Date();
  // still on the road but already past their ETA: these will pull the rate down
  const lateOpen = shipments.filter((s) => s.eta && new Date(s.eta) < now && !['DELIVERED', 'RETURNED'].includes(s.status)).length;
  return {
    onTimeRate: delivered.length ? Math.round((onTime / delivered.length) * 100) : null,
    onTimeDelivered: onTime,
    deliveredTotal: delivered.length,
    lateOpen,
  };
}

// Money figures. Only the webshop stores prices; no service records costs, so there is no margin yet.
function finance(orders: any[], complaints: any[]) {
  const counted = orders.filter((o) => o.status !== 'CANCELLED');
  const sum = (list: any[], key = 'totalCents') => list.reduce((n, o) => n + (o[key] ?? 0), 0);
  const revenue = sum(counted);
  const closed = ['COMPLETED', 'DELIVERED'];
  const returned = new Set(complaints.filter((c) => c.type === 'return' && c.status !== 'closed').map((c) => c.webOrderNo));
  return {
    revenueCents: revenue,
    orders: counted.length,
    averageOrderCents: counted.length ? Math.round(revenue / counted.length) : 0,
    b2bCents: sum(counted.filter((o) => o.priority === 'B2B')),
    b2cCents: sum(counted.filter((o) => o.priority === 'B2C')),
    // sold but not delivered yet: money tied up in the chain
    inProgressCents: sum(counted.filter((o) => !closed.includes(o.status))),
    discountCents: sum(counted, 'discountCents'),
    deliveryFeesCents: sum(counted, 'deliveryCents'),
    // orders with an open return request: revenue that may have to be refunded
    returnsAtRiskCents: sum(counted.filter((o) => returned.has(o.webOrderNo))),
    returnsAtRisk: returned.size,
  };
}

// Best and worst sellers over all webshop orders (cancelled ones left out).
// Revenue per product = units sold x its current webshop price.
function sellers(orders: any[], catalogue: any[]) {
  const units = new Map<string, number>();
  for (const o of orders) {
    if (o.status === 'CANCELLED') continue;
    for (const l of o.lines ?? []) units.set(l.sku, (units.get(l.sku) ?? 0) + l.quantity);
  }
  const rows = catalogue.map((p: any) => ({
    sku: p.sku,
    name: p.name,
    units: units.get(p.sku) ?? 0,
    revenueCents: (units.get(p.sku) ?? 0) * (p.priceCents ?? 0),
  }));
  const byRevenue = [...rows].sort((a, b) => b.revenueCents - a.revenueCents || b.units - a.units);
  return {
    best: byRevenue.filter((r) => r.units > 0).slice(0, 3),
    worst: [...rows].sort((a, b) => a.units - b.units || a.revenueCents - b.revenueCents || a.sku.localeCompare(b.sku)).slice(0, 3),
  };
}

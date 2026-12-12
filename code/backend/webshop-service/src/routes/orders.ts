import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { requireCustomer } from '../lib/auth.js';
import {
  OrderStatus,
  PROMISED_WORKING_DAYS,
  addWorkingDays,
  canComplain,
  canConfirmReceived,
  checkPaymentMethod,
  checkoutSchema,
  complaintSchema,
  formatInvoiceNo,
  formatOrderNo,
  highestNumber,
  nextOrderStatus,
  orderStatusSchema,
  discountPercent,
  priceOrder,
} from '../domain/order.js';
import { checkPersonalisation } from '../domain/personalisation.js';
import { transportRequest } from '../domain/transport.js';

export const ordersRouter = Router();

// Seeded demo orders start at WEB-1040 (design document example: WEB-1042)
const FIRST_ORDER_NO = 1000;
const FIRST_INVOICE_NO = 5000;

export const orderDetail = {
  address: true,
  customer: { select: { id: true, accountType: true, name: true, companyName: true, email: true, phone: true } },
  lines: { include: { product: true, personalisation: true }, orderBy: { id: 'asc' as const } },
  payments: { orderBy: { id: 'asc' as const } },
  invoice: true,
  complaints: { orderBy: { createdAt: 'desc' as const } },
};

async function ownOrder(customerId: number, webOrderNo: string) {
  const order = await prisma.customerOrder.findFirst({ where: { webOrderNo, customerId } });
  if (!order) throw new HttpError(404, `Order ${webOrderNo} not found`);
  return order;
}

/** Stock problems in the basket (use case A2), as one readable message, or null when all is available. */
function stockProblem(items: { quantity: number; product: { sku: string; name: string; availableQty: number } }[]) {
  const wanted = new Map<string, { name: string; qty: number; available: number }>();
  for (const i of items) {
    const w = wanted.get(i.product.sku) ?? { name: i.product.name, qty: 0, available: i.product.availableQty };
    w.qty += i.quantity;
    wanted.set(i.product.sku, w);
  }
  const short = [...wanted.entries()].filter(([, w]) => w.qty > w.available);
  if (!short.length) return null;
  return (
    'Not enough stock, please change your basket: ' +
    short.map(([sku, w]) => `${w.name} (${sku}): ${w.available} available`).join('; ')
  );
}

// ---------- Customer: complete order (use case 5.4) ----------

// POST /orders  { email, phone, deliveryAddress, invoiceAddress?, paymentMethod, simulatePaymentFailure? }
ordersRouter.post(
  '/',
  requireCustomer,
  asyncHandler(async (req, res) => {
    const input = checkoutSchema.parse(req.body);
    const customerId = req.customerId!;
    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new HttpError(401, 'Please log in again');

    const methodError = checkPaymentMethod(customer.accountType, input.paymentMethod);
    if (methodError) throw new HttpError(400, methodError);

    const basket = await prisma.basket.findUnique({
      where: { customerId },
      include: { items: { include: { product: true }, orderBy: { id: 'asc' } } },
    });
    const items = basket?.items ?? [];
    if (!items.length) throw new HttpError(400, 'Your basket is empty');

    const problem = stockProblem(items);
    if (problem) throw new HttpError(409, problem);

    if (input.discountCode && discountPercent(input.discountCode) === null) {
      throw new HttpError(400, `Discount code ${input.discountCode} is not valid`);
    }
    const discountCode = input.discountCode?.toUpperCase();
    const { totalCents, deliveryCents, discountCents } = priceOrder(
      items.map((i) => ({ quantity: i.quantity, priceCents: i.product.priceCents })),
      discountCode,
    );
    const now = new Date();

    // A1: the payment does not go through → no order, the customer stays on the checkout
    if (input.simulatePaymentFailure) {
      await prisma.payment.create({ data: { method: input.paymentMethod, amountCents: totalCents, status: 'failed' } });
      throw new HttpError(402, 'The payment did not go through. Nothing was charged; please try again or choose another payment method.');
    }

    if (input.email !== customer.email) {
      const taken = await prisma.customer.findUnique({ where: { email: input.email } });
      if (taken) throw new HttpError(409, 'This e-mail address belongs to another account');
    }

    const webOrderNo = await prisma.$transaction(async (tx) => {
      // Lower the stock only if it is still there (another customer may have been faster: A2)
      for (const item of items) {
        const updated = await tx.product.updateMany({
          where: { sku: item.sku, availableQty: { gte: item.quantity } },
          data: { availableQty: { decrement: item.quantity } },
        });
        if (updated.count === 0) throw new HttpError(409, `${item.product.name} is no longer available in this quantity, please change your basket`);
      }

      const orders = await tx.customerOrder.findMany({ select: { webOrderNo: true } });
      const orderNo = formatOrderNo(highestNumber(orders.map((o) => o.webOrderNo), FIRST_ORDER_NO) + 1);
      const invoices = await tx.invoice.findMany({ select: { invoiceNo: true } });
      const invoiceNo = formatInvoiceNo(highestNumber(invoices.map((i) => i.invoiceNo), FIRST_INVOICE_NO) + 1);

      await tx.customer.update({
        where: { id: customerId },
        data: { email: input.email, phone: input.phone, ...(input.name ? { name: input.name } : {}) },
      });
      const delivery = await tx.address.create({ data: { ...input.deliveryAddress, customerId, type: 'delivery' } });
      if (input.invoiceAddress) await tx.address.create({ data: { ...input.invoiceAddress, customerId, type: 'invoice' } });

      await tx.customerOrder.create({
        data: {
          webOrderNo: orderNo,
          customerId,
          addressId: delivery.id,
          status: 'PLACED',
          priority: customer.accountType,
          totalCents,
          deliveryCents,
          discountCents,
          discountCode: discountCents ? discountCode : null,
          orderedAt: now,
          promisedAt: addWorkingDays(now, PROMISED_WORKING_DAYS),
        },
      });
      for (const item of items) {
        const personalised = !!(item.customText || item.imageUrl);
        // Checked again here: the limits may have changed since the item was put in the basket
        const check = checkPersonalisation(item.customText ?? undefined, item.imageUrl ?? undefined);
        await tx.orderLine.create({
          data: {
            webOrderNo: orderNo,
            sku: item.sku,
            quantity: item.quantity,
            unitPriceCents: item.product.priceCents,
            personalisation: personalised
              ? { create: { customText: item.customText, imageUrl: item.imageUrl, checkStatus: check.approved ? 'approved' : 'rejected', checkedAt: now } }
              : undefined,
          },
        });
      }
      await tx.payment.create({ data: { webOrderNo: orderNo, method: input.paymentMethod, amountCents: totalCents, status: 'paid', paidAt: now } });
      await tx.invoice.create({ data: { invoiceNo, webOrderNo: orderNo, totalCents, issuedAt: now } });
      await tx.basketItem.deleteMany({ where: { basketId: basket!.id } });
      return orderNo;
    });

    res.status(201).json(await prisma.customerOrder.findUnique({ where: { webOrderNo }, include: orderDetail }));
  }),
);

// GET /orders  (my orders, newest first)
ordersRouter.get(
  '/',
  requireCustomer,
  asyncHandler(async (req, res) => {
    const orders = await prisma.customerOrder.findMany({
      where: { customerId: req.customerId },
      include: { lines: { include: { product: true } }, invoice: true },
      orderBy: { orderedAt: 'desc' },
    });
    res.json(orders);
  }),
);

// GET /orders/:no  (order confirmation / invoice page)
ordersRouter.get(
  '/:webOrderNo',
  requireCustomer,
  asyncHandler(async (req, res) => {
    await ownOrder(req.customerId!, req.params.webOrderNo);
    res.json(await prisma.customerOrder.findUnique({ where: { webOrderNo: req.params.webOrderNo }, include: orderDetail }));
  }),
);

// POST /orders/:no/received  (UCD: "Confirm order received")
ordersRouter.post(
  '/:webOrderNo/received',
  requireCustomer,
  asyncHandler(async (req, res) => {
    const order = await ownOrder(req.customerId!, req.params.webOrderNo);
    if (!canConfirmReceived(order.status)) {
      throw new HttpError(409, order.status === 'COMPLETED' ? 'You already confirmed this order' : 'This order has not been shipped yet');
    }
    res.json(
      await prisma.customerOrder.update({
        where: { webOrderNo: order.webOrderNo },
        data: { status: 'COMPLETED', completedAt: new Date() },
        include: orderDetail,
      }),
    );
  }),
);

// POST /orders/:no/complaints  { type: complaint|return, message }  (UCD: "Submit complaint or return")
ordersRouter.post(
  '/:webOrderNo/complaints',
  requireCustomer,
  asyncHandler(async (req, res) => {
    const { type, message } = complaintSchema.parse(req.body);
    const order = await ownOrder(req.customerId!, req.params.webOrderNo);
    if (!canComplain(order.status)) throw new HttpError(409, 'You can send a complaint or return once the order has been shipped');
    await prisma.complaint.create({ data: { customerId: order.customerId, webOrderNo: order.webOrderNo, type, message } });
    // Touch the order so the control tower picks the complaint up with the order
    res.status(201).json(
      await prisma.customerOrder.update({ where: { webOrderNo: order.webOrderNo }, data: { updatedAt: new Date() }, include: orderDetail }),
    );
  }),
);

// ---------- Other services and the demo: order status ----------
// DHL / warehouse / PRINTZ report progress here (DFD: "Order status (shipped / delivered)").

async function setStatus(webOrderNo: string, status: OrderStatus) {
  const order = await prisma.customerOrder.findUnique({ where: { webOrderNo } });
  if (!order) throw new HttpError(404, `Order ${webOrderNo} not found`);
  if (order.status === status) throw new HttpError(409, `Order is already ${status}`);
  return prisma.customerOrder.update({
    where: { webOrderNo },
    data: { status, completedAt: status === 'COMPLETED' ? new Date() : null },
    include: orderDetail,
  });
}

// POST /orders/:no/status  { status }
ordersRouter.post(
  '/:webOrderNo/status',
  asyncHandler(async (req, res) => {
    const { status } = orderStatusSchema.parse(req.body);
    res.json(await setStatus(req.params.webOrderNo, status));
  }),
);

// POST /orders/:no/advance  (next step of the normal flow, for the demo)
ordersRouter.post(
  '/:webOrderNo/advance',
  asyncHandler(async (req, res) => {
    const order = await prisma.customerOrder.findUnique({ where: { webOrderNo: req.params.webOrderNo } });
    if (!order) throw new HttpError(404, `Order ${req.params.webOrderNo} not found`);
    const next = nextOrderStatus(order.status);
    if (!next) throw new HttpError(409, `No next step after ${order.status}`);
    res.json(await setStatus(order.webOrderNo, next));
  }),
);

// GET /orders/:no/transport-request
// What DHL needs to book the delivery to the customer (sender, receiver, order no., items, size, weight).
ordersRouter.get(
  '/:webOrderNo/transport-request',
  asyncHandler(async (req, res) => {
    const order = await prisma.customerOrder.findUnique({
      where: { webOrderNo: req.params.webOrderNo },
      include: { customer: true, address: true, lines: { include: { product: true } } },
    });
    if (!order) throw new HttpError(404, `Order ${req.params.webOrderNo} not found`);
    res.json(
      transportRequest({
        ...order,
        lines: order.lines.map((l) => ({ sku: l.sku, quantity: l.quantity, productType: l.product.productType })),
      }),
    );
  }),
);


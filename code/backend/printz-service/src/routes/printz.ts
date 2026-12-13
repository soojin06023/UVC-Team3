import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { IssueService } from '../services/IssueService.js';
import { OrderService } from '../services/OrderService.js';
import { ShipmentService } from '../services/ShipmentService.js';
import { bookDhl, reportToWebshop } from '../integrations/links.js';
import { integrationRouter } from '../integrations/routes.js';

const router = Router();
const issueService = new IssueService();
const orderService = new OrderService();
const shipmentService = new ShipmentService();

// ids arrive as strings in the URL, so convert and validate them
const idSchema = z.coerce.number().int().positive();

// Endpoints for the other services: new orders from the warehouse, DHL intake and status updates
router.use(integrationRouter);

// Orders
router.get('/orders', asyncHandler(async (_req, res) => {
  res.json(await orderService.getAll());
}));

router.get('/orders/:id', asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const order = await orderService.getById(id);
  if (!order) throw new HttpError(404, 'Order not found');
  res.json(order);
}));

router.patch('/orders/:id/status', asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const { status } = z.object({ status: z.string().min(1) }).parse(req.body);
  const order = await orderService.updateStatus(id, status);
  // Keep the customer order in the webshop up to date; a shipped order is booked with DHL
  if (status === 'In production') await reportToWebshop(order.externalRef, 'PRINTING');
  if (status === 'Shipped') {
    await reportToWebshop(order.externalRef, 'SHIPPED');
    await bookDhl(order.id);
  }
  res.json(order);
}));

//shipments
router.get('/shipments', asyncHandler(async (_req, res) => {
  res.json(await shipmentService.getAll());
}));

router.get('/shipments/:id', asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const shipment = await shipmentService.getById(id);
  if (!shipment) throw new HttpError(404, 'Shipment not found');
  res.json(shipment);
}));

//issues
router.get('/issues', asyncHandler(async (_req, res) => {
  res.json(await issueService.getAll());
}));

router.get('/issues/:id', asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const issue = await issueService.getById(id);
  if (!issue) throw new HttpError(404, 'issue not found');
  res.json(issue);
}));

router.patch('/issues/:id', asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
  res.json(await issueService.setActive(id, isActive));
}));

export default router;

import { Router } from 'express';
import { requireMonitor, requireService } from '../middleware/access.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { SupplierOrderService } from '../services/SupplierOrderService.js';
import { createOrderSchema, orderQuerySchema } from '../validation/schemas.js';

const router = Router();
const service = new SupplierOrderService();

router.get(
  '/',
  requireMonitor,
  asyncHandler(async (req, res) => {
    const data = await service.list(orderQuerySchema.parse(req.query));
    res.json({ meta: { count: data.length }, data });
  }),
);
router.get(
  '/:id',
  requireMonitor,
  asyncHandler(async (req, res) => {
    const data = await service.get(req.params.id);
    res.json({ data });
  }),
);
router.post(
  '/',
  requireService,
  asyncHandler(async (req, res) => {
    const data = await service.create(createOrderSchema.parse(req.body));
    res
      .status(201)
      .location(`/supplier-orders/${encodeURIComponent(data.id)}`)
      .json({ data });
  }),
);
export { router as supplierOrdersRouter };

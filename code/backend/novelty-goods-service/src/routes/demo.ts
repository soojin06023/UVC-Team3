import { Router } from 'express';
import { z } from 'zod';
import { demoScenarios } from '../domain/lifecycleRules.js';
import { requireAdmin } from '../middleware/access.js';
import { bookingSchema } from '../domain/dhlContract.js';
import { DhlService } from '../services/DhlService.js';
import { HttpError, asyncHandler } from '../middleware/errorHandling.js';
import { LifecycleService } from '../services/LifecycleService.js';

const router = Router();
router.use(requireAdmin);
const dhl = new DhlService();
function requireOfflineDemo() {
  if (process.env.DHL_SERVICE_URL)
    throw new HttpError(
      409,
      'DHL_CONNECTED',
      'Use the real DHL booking and pickup flow when DHL is configured',
    );
}
const service = new LifecycleService();
router.post(
  '/orders',
  asyncHandler(async (req, res) => {
    const { scenario } = z
      .object({ scenario: z.enum(demoScenarios) })
      .strict()
      .parse(req.body);
    const data = await service.createDemo(scenario);
    res.status(201).json({ data });
  }),
);
router.post(
  '/orders/:id/advance',
  asyncHandler(async (req, res) => {
    res.json({ data: await service.advance(req.params.id) });
  }),
);
router.post(
  '/orders/:id/recover',
  asyncHandler(async (req, res) => {
    res.json({ data: await service.recover(req.params.id) });
  }),
);
router.post(
  '/orders/:id/confirm-pickup',
  asyncHandler(async (req, res) => {
    requireOfflineDemo();
    const { trackingNumber } = z
      .object({ trackingNumber: z.string().trim().min(1).max(100) })
      .strict()
      .parse(req.body);
    res.json({ data: await service.confirmPickup(req.params.id, trackingNumber) });
  }),
);
router.post(
  '/orders/:id/collect',
  asyncHandler(async (req, res) => {
    requireOfflineDemo();
    res.json({ data: await service.collect(req.params.id) });
  }),
);
router.post(
  '/orders/:id/book-dhl',
  asyncHandler(async (req, res) => {
    res.json({ data: await dhl.book(req.params.id, bookingSchema.parse(req.body), true) });
  }),
);
export { router as demoRouter };

import { Router } from 'express';
import { requireService } from '../middleware/access.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { bookingSchema } from '../domain/dhlContract.js';
import { DhlService } from '../services/DhlService.js';
import { PreparationService, preparationSchema } from '../services/PreparationService.js';
import { SimulationService, scenarioSchema, recoverySchema } from '../services/SimulationService.js';
const router = Router();
const dhl = new DhlService();
const preparation = new PreparationService();
const simulation = new SimulationService();
router.use(requireService);
router.post('/orders/:id/start', asyncHandler(async (req, res) => {
  res.json({ data: await preparation.start(req.params.id) });
}));
router.post('/orders/:id/preparation', asyncHandler(async (req, res) => {
  res.json({ data: await preparation.prepare(req.params.id, preparationSchema.parse(req.body)) });
}));
router.post('/orders/:id/book-dhl', asyncHandler(async (req, res) => {
  res.json({ data: await dhl.book(req.params.id, bookingSchema.parse(req.body)) });
}));
router.post('/orders/:id/sync-dhl', asyncHandler(async (req, res) => {
  res.json({ data: await dhl.sync(req.params.id) });
}));
router.post('/orders/:id/simulation/prepare', asyncHandler(async (req, res) => {
  res.json({ data: await simulation.prepare(req.params.id, scenarioSchema.parse(req.body)) });
}));
router.post('/orders/:id/simulation/resolve', asyncHandler(async (req, res) => {
  res.json({ data: await simulation.resolve(req.params.id, recoverySchema.parse(req.body)) });
}));
export { router as integrationsRouter };

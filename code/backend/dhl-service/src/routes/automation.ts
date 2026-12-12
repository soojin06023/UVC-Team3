import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { automationSchema } from '../domain/shipment.js';
import { automation, intake } from '../services/automation.js';
import { controlTowerStatus } from '../lib/controlTower.js';

export const automationRouter = Router();

const status = () => ({ autoProcessing: automation, intake, controlTower: controlTowerStatus() });

automationRouter.get('/', (_req, res) => {
  res.json(status());
});

// Switch auto-processing on/off or change its speed: { "enabled": false } / { "stepSeconds": 10 }
automationRouter.put(
  '/',
  asyncHandler(async (req, res) => {
    const changes = automationSchema.parse(req.body);
    if (changes.enabled && !automation.enabled) automation.since = new Date();
    Object.assign(automation, changes);
    res.json(status());
  }),
);

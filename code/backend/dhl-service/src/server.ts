import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shipmentsRouter } from './routes/shipments.js';
import { partiesRouter } from './routes/parties.js';
import { statusFeedRouter } from './routes/statusFeed.js';
import { transportRequestsRouter } from './routes/transportRequests.js';
import { automationRouter } from './routes/automation.js';
import { startAutoProcessing } from './jobs/autoProcess.js';
import { startIntake } from './jobs/intake.js';
import { errorHandler } from './middleware/errorHandling.js';

const PORT = process.env.PORT || 4002;
const NODE_ENV = process.env.NODE_ENV || 'development';

// public/ sits next to src/ and dist/, so this works for both `npm run dev` and `npm start`
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

const app = express();

app.use(express.json());
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dhl-service', environment: NODE_ENV });
});

app.use('/shipments', shipmentsRouter);
app.use('/parties', partiesRouter);
app.use('/status-feed', statusFeedRouter);
app.use('/transport-requests', transportRequestsRouter);
app.use('/automation', automationRouter);

// DHL planner screen: International and Local (Netherlands) tabs
app.use(express.static(publicDir));

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`DHL service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
  console.log(`Control tower push: ${process.env.CONTROL_TOWER_URL || 'off (set CONTROL_TOWER_URL); pull via GET /status-feed'}`);
  startIntake();
  startAutoProcessing();
});

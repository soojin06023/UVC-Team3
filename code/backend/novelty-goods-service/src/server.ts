import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { supplierOrdersRouter } from './routes/supplierOrders.js';
import { errorHandler } from './middleware/errorHandling.js';
import { prisma } from './lib/prisma.js';
import { integrationsRouter } from './routes/integrations.js';
import { startDhlScheduler } from './services/DhlService.js';
import { demoRouter } from './routes/demo.js';
import { startProcessingScheduler } from './services/ProcessingScheduler.js';

const app = express();
const port = Number(process.env.PORT ?? 4005);
const host = process.env.HOST ?? '127.0.0.1';
app.use(cors({ origin: ['http://localhost:5175', 'http://127.0.0.1:5175'] }));
app.use(express.json({ limit: '100kb' }));
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'novelty-goods-service' });
});
app.use('/supplier-orders', supplierOrdersRouter);
app.use('/integrations', integrationsRouter);
const demoMode =
  process.env.DEMO_MODE === 'true' && host === '127.0.0.1' && process.env.NODE_ENV !== 'production';
if (demoMode) app.use('/demo', demoRouter);
const autoDemo = demoMode && process.env.DEMO_AUTO_PROCESS === 'true';
let stopScheduler = () => {};
let stopDhl = () => {};
app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
});
app.use(errorHandler);
const server = app.listen(port, host, () => {
  console.log(`Novelty Goods API: http://${host}:${port} (demo mode: ${demoMode})`);
  stopScheduler = startProcessingScheduler(autoDemo);
  stopDhl = startDhlScheduler();
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    stopScheduler();
    stopDhl();
    server.close(() => {
      void prisma.$disconnect();
    });
  });
}

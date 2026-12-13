import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { productsRouter } from './routes/products.js'
import { locationsRouter } from './routes/locations.js';
import { inventoryRouter } from './routes/inventory.js';
import { suppliersRouter } from './routes/suppliers.js';
import { receiptsRouter } from './routes/receipts.js';
import { exceptionsRouter } from './routes/exceptions.js';
import { ordersRouter } from './routes/orders.js';
import { printingTransfersRouter } from './routes/printingTransfers.js';
import { supplierOrdersRouter } from './integrations/novelty.js';
import { startWebshopIntake, webshopIntake } from './integrations/webshopIntake.js';
import { links } from './integrations/links.js';

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 4004;

app.use(cors());
app.use(express.json());

app.get('/health', (_request, response) => {
  response.json({
    status: 'ok',
    service: 'warehouse-service',
    links: { webshop: links.webshop() || null, printz: links.printz() || null, novelty: links.novelty() || null },
    webshopIntake: webshopIntake.lastRun,
  });
});

app.use('/warehouse', productsRouter);

app.use('/warehouse', locationsRouter);

app.use('/warehouse', inventoryRouter);

app.use('/warehouse', suppliersRouter);

app.use('/warehouse', receiptsRouter);

app.use('/warehouse', exceptionsRouter);

app.use('/warehouse', ordersRouter);

app.use('/warehouse', printingTransfersRouter);

app.use('/warehouse', supplierOrdersRouter);

app.listen(port, () => {
console.log(`Warehouse service is running at http://localhost:${port}`);
  startWebshopIntake();
});
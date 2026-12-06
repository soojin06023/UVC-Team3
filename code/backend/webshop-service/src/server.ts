import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { customersRouter } from './routes/customers.js';
import { discountCodesRouter, productsRouter } from './routes/products.js';
import { basketRouter } from './routes/basket.js';
import { ordersRouter } from './routes/orders.js';
import { statusFeedRouter } from './routes/statusFeed.js';
import { errorHandler } from './middleware/errorHandling.js';
import { limits } from './domain/personalisation.js';

const PORT = process.env.PORT || 4003;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

// Images are sent as base64 data: URLs, which are ~4/3 of the file size
app.use(express.json({ limit: Math.ceil(limits().maxImageBytes * 1.4) + 100_000 }));
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'webshop-service', environment: NODE_ENV });
});

app.use('/customers', customersRouter);
app.use('/products', productsRouter);
app.use('/discount-codes', discountCodesRouter);
app.use('/basket', basketRouter);
app.use('/orders', ordersRouter);
app.use('/status-feed', statusFeedRouter);

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Webshop service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});

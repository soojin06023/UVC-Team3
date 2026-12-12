import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import printzRouter from './routes/printz.js';
import { errorHandler } from './middleware/errorHandling.js';

const PORT = process.env.PORT || 4003;
const NODE_ENV = process.env.NODE_ENV || 'development';

const app = express();

app.use(express.json());
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'printz-service', environment: NODE_ENV });
});

app.use('/printz', printzRouter);

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`PrintZ service running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
});

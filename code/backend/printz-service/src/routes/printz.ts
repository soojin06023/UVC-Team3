import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js'
import { OrderService } from './printz.ts';
import { ShipmentService } from './printz.ts';
export { IssueService } from '../services/IssueService.ts';
export { OrderService } from '../services/OrderService.ts';
export { ShipmentService } from '../services/ShipmentService.ts';

const router = Router();
const issueService = new IssueService();
const orderService = new OrderService();
const shipmentService = new ShipmentService();



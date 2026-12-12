import { z } from 'zod';
import { exceptionTypes, orderStatuses } from '../domain/orderRules.js';

export const createOrderSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/),
    expectedReadyAt: z.string().datetime({ offset: true }).optional(),
    lines: z
      .array(
        z
          .object({
            sku: z.string().trim().min(1).max(80),
            orderedQuantity: z.number().int().positive().max(1000000),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict()
  .superRefine((order, ctx) => {
    const skus = new Set<string>();
    order.lines.forEach((line, index) => {
      if (skus.has(line.sku))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines', index, 'sku'],
          message: 'SKU must be unique within an order',
        });
      skus.add(line.sku);
    });
  });
export type CreateOrder = z.infer<typeof createOrderSchema>;

export const orderQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    status: z.enum(orderStatuses).optional(),
    exception: z.enum(exceptionTypes).optional(),
    scope: z.enum(['active', 'history', 'all']).default('all'),
    hasException: z.enum(['true', 'false']).optional(),
  })
  .strict();
export type OrderQuery = z.infer<typeof orderQuerySchema>;

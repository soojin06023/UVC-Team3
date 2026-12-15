import { prisma } from '../lib/prisma.js';
import { demoOrderPrefix, isDemoOrder } from '../domain/lifecycleRules.js';
import { isProcessingDelayed } from '../domain/orderRules.js';
import { LifecycleService } from './LifecycleService.js';

const lifecycle = new LifecycleService();
export function startProcessingScheduler(autoDemo: boolean, intervalMs = 15000, standaloneDemoEnabled = autoDemo) {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const candidates = await prisma.supplierOrder.findMany({ where: { status: { in: ['RECEIVED', 'PROCESSING'] } }, include: { exceptions: { where: { resolvedAt: null } } } });
      for (const order of candidates) {
        if (!standaloneDemoEnabled && isDemoOrder(order.id)) continue;
        try {
          if (order.status === 'PROCESSING' && isProcessingDelayed(order.processingStartedAt, null)) {
            await lifecycle.detectDelay(order.id);
          } else if (autoDemo && order.id.startsWith(demoOrderPrefix) && !order.exceptions.length) {
            await lifecycle.advance(order.id);
          }
        } catch (error) { console.error(`Processing check failed for ${order.id}:`, error); }
      }
    } catch (error) { console.error('Processing scheduler failed:', error); }
    finally { busy = false; }
  }, intervalMs);
  return () => clearInterval(timer);
}

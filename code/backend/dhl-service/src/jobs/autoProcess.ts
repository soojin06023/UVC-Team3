import { prisma } from '../lib/prisma.js';
import { automation } from '../services/automation.js';
import { changeStatus } from '../services/shipments.js';
import { FINAL_STATUSES, autoNextStatus } from '../domain/shipment.js';

const TICK_MS = 5000;

/**
 * One round: an unfinished shipment moves one step once it has been in its status for stepSeconds
 * (counted from when auto-processing started, for older data). `spread` (0..1) is the chance it moves
 * in this round once it's due, so shipments don't all change at the same moment.
 */
export async function autoProcessOnce(now = new Date(), spread = 0.5) {
  const cutoff = new Date(now.getTime() - automation.stepSeconds * 1000);
  if (automation.since > cutoff) return 0;
  const shipments = await prisma.shipment.findMany({
    where: { status: { notIn: [...FINAL_STATUSES] } },
    include: { events: { orderBy: { occurredAt: 'desc' } } },
  });

  let moved = 0;
  for (const s of shipments) {
    const last = s.events[0];
    if (last && last.occurredAt > cutoff) continue;
    if (Math.random() > spread) continue;
    const wasAtCustoms = s.events.some((e) => e.status === 'HELD_AT_CUSTOMS');
    const next = autoNextStatus(s.scope, s.status, wasAtCustoms, Math.random(), automation.customsChance);
    if (!next) continue;
    await changeStatus(s.shipmentNo, next, 'auto', undefined, 'Processed automatically');
    moved++;
  }
  return moved;
}

export function startAutoProcessing() {
  let running = false;
  setInterval(async () => {
    if (!automation.enabled || running) return;
    running = true;
    try {
      const moved = await autoProcessOnce();
      if (moved) console.log(`[auto] moved ${moved} shipment(s) one step`);
    } catch (err) {
      console.error('[auto] failed:', err);
    } finally {
      running = false;
    }
  }, TICK_MS).unref();
}

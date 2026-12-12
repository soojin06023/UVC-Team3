import { prisma } from '../lib/prisma.js';
import { automation } from '../services/automation.js';
import { changeStatus } from '../services/shipments.js';
import { FINAL_STATUSES, autoNextStatus, nextAutoAt } from '../domain/shipment.js';

// Checked every second, so a shipment moves within a second of its progress bar filling up
const TICK_MS = 1000;

/** One round: every unfinished shipment without an open incident whose time is up (see nextAutoAt) moves one step. */
export async function autoProcessOnce(now = new Date()) {
  const shipments = await prisma.shipment.findMany({
    where: { status: { notIn: [...FINAL_STATUSES] } },
    include: { events: { orderBy: { occurredAt: 'desc' } }, incidents: { where: { status: 'open' } } },
  });

  let moved = 0;
  for (const s of shipments) {
    if (s.incidents.length) continue; // waits for the planner to resolve the incident
    const lastUpdate = s.events[0]?.occurredAt ?? s.createdAt;
    if (nextAutoAt(s.shipmentNo, lastUpdate, automation.since, automation.stepSeconds) > now) continue;
    const next = autoNextStatus(s.scope, s.status, s.events.map((e) => e.status), Math.random(), {
      customs: automation.customsChance, strike: automation.strikeChance, unknown: automation.unknownChance,
    });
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

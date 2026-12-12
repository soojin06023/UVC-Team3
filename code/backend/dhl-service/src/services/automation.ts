// Runtime settings of the background jobs. Start values come from .env; the planner screen can change them.

const num = (v: string | undefined, fallback: number) => (v && Number.isFinite(Number(v)) ? Number(v) : fallback);

export const automation = {
  /** Auto-processing: shipments move to the next status by themselves */
  enabled: process.env.AUTO_PROCESS !== 'false',
  /** Seconds a shipment stays in a status before auto-processing moves it on (demo speed) */
  stepSeconds: num(process.env.AUTO_STEP_SECONDS, 30),
  /** Chance (0..1) that an international shipment is held at customs once */
  customsChance: num(process.env.AUTO_CUSTOMS_CHANCE, 0.2),
  /** Chance (0..1) that a shipment in transit runs into strikes in the region, once */
  strikeChance: num(process.env.AUTO_STRIKE_CHANCE, 0.1),
  /** Chance (0..1) that DHL loses track of a shipment in transit (status unknown), once */
  unknownChance: num(process.env.AUTO_UNKNOWN_CHANCE, 0.1),
  /** When auto-processing was (re)started: old seed data waits one step after this instead of all moving at once */
  since: new Date(),
};

export const intake = {
  /** Services that offer transport requests at GET <url>/transport-requests: "http://x:4004" or "WH=http://x:4004" */
  sources: (process.env.SOURCE_SERVICES || '').split(',').map((s) => s.trim()).filter(Boolean),
  intervalSeconds: num(process.env.INTAKE_INTERVAL_SECONDS, 15),
  lastRun: null as null | { at: Date; results: { source: string; ok: boolean; registered: number; error?: string }[] },
};

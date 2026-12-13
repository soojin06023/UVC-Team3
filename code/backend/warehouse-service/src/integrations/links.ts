// Links to the other Gifts4U services. Each one is optional: leave the URL empty and that link is off.
//   WEBSHOP_URL  e.g. http://localhost:4003   (customer orders in, status updates back)
//   PRINTZ_URL   e.g. http://localhost:4006   (picked goods go to PrintZ for printing)
//   NOVELTY_URL  e.g. http://localhost:4005   (supplier orders for new stock)
//   DHL_URL      e.g. http://localhost:4002   (DHL carries the blanks from the warehouse to PrintZ)
//   NOVELTY_SERVICE_KEY  service key Novelty Goods expects in x-service-key

const clean = (url?: string) => (url ?? '').trim().replace(/\/$/, '');

export const links = {
  webshop: () => clean(process.env.WEBSHOP_URL),
  printz: () => clean(process.env.PRINTZ_URL),
  novelty: () => clean(process.env.NOVELTY_URL),
  dhl: () => clean(process.env.DHL_URL),
};

/** Calls another service and returns its JSON. Throws with the service's error message when it fails. */
export async function callService(url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-source-service': 'Gifts4U Warehouse', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(5000),
  });
  const body: any = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message ?? body?.error ?? body?.message ?? `HTTP ${response.status}`;
    throw new Error(`${url}: ${typeof message === 'string' ? message : JSON.stringify(message)}`);
  }
  return body;
}

/**
 * Tells the webshop how a customer order is doing (POST /orders/:no/status).
 * Best effort: the warehouse keeps working when the webshop is down. 409 = already that status.
 */
export async function reportToWebshop(webOrderNo: string | null | undefined, status: 'PICKING' | 'PRINTING') {
  const url = links.webshop();
  if (!url || !webOrderNo?.startsWith('WEB-')) return;
  try {
    await callService(`${url}/orders/${encodeURIComponent(webOrderNo)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('already')) console.warn(`[webshop] status ${status} for ${webOrderNo} not sent: ${message}`);
  }
}

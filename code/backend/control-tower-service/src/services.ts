// Where every Gifts4U service runs. Override any of these in .env (docker-compose uses service names).
const clean = (url: string | undefined, fallback: string) => (url || fallback).trim().replace(/\/$/, '');

export const services = {
  gateway: clean(process.env.GATEWAY_URL, 'http://localhost:3000'),
  auth: clean(process.env.AUTH_SERVICE_URL, 'http://localhost:4001'),
  dhl: clean(process.env.DHL_URL, 'http://localhost:4002'),
  webshop: clean(process.env.WEBSHOP_URL, 'http://localhost:4003'),
  warehouse: clean(process.env.WAREHOUSE_URL, 'http://localhost:4004'),
  novelty: clean(process.env.NOVELTY_URL, 'http://localhost:4005'),
  printz: clean(process.env.PRINTZ_URL, 'http://localhost:4006'),
};

// Links for the browser (the screens of each service), always on localhost
export const screens = {
  webshop: process.env.WEBSHOP_SCREEN || 'http://localhost:5173',
  warehouse: process.env.WAREHOUSE_SCREEN || 'http://localhost:5174',
  novelty: process.env.NOVELTY_SCREEN || 'http://localhost:5175',
  printz: process.env.PRINTZ_SCREEN || 'http://localhost:5176',
  dhl: process.env.DHL_SCREEN || 'http://localhost:4002',
};

export const noveltyKey = () => process.env.NOVELTY_SERVICE_KEY ?? '';

/** GET/POST another service; returns parsed JSON or throws with the service's own error text. */
export async function call(url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-source-service': 'Control tower', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(5000),
  });
  const body: any = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message ?? body?.error ?? body?.message ?? `HTTP ${response.status}`;
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return body;
}

/** Same as call(), but returns null instead of throwing (a service that is down just shows as down). */
export async function tryCall(url: string, init: RequestInit = {}) {
  try {
    return await call(url, init);
  } catch {
    return null;
  }
}

// Novelty Goods only shows its orders to a monitoring user, so the control tower logs in once.
let token: { value: string; at: number } | null = null;
export async function monitorToken(): Promise<string | null> {
  if (token && Date.now() - token.at < 60 * 60 * 1000) return token.value;
  const login = await tryCall(`${services.auth}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email: process.env.MONITOR_EMAIL || 'student@example.com',
      password: process.env.MONITOR_PASSWORD || 'supersecret1',
    }),
  });
  token = login?.token ? { value: login.token, at: Date.now() } : null;
  return token?.value ?? null;
}

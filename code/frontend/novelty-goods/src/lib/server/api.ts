import * as env from '$app/env/private';
import { error, redirect, type Cookies } from '@sveltejs/kit';
export const cookieName = 'ng_session';
export const authUrl = () => (env.AUTH_SERVICE_URL || 'http://localhost:4001').replace(/\/$/, '');
export const supplierUrl = () =>
  (env.SUPPLIER_API_URL || 'http://127.0.0.1:4005').replace(/\/$/, '');
export function refreshSeconds() {
  const n = Number(env.REFRESH_SECONDS || 15);
  return Number.isFinite(n) ? Math.min(300, Math.max(5, n)) : 15;
}
export async function request(url: string, init?: RequestInit) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(8000), redirect: 'error' });
  } catch {
    error(503, 'The service is temporarily unavailable. Please try again.');
  }
}
export function token(cookies: Cookies) {
  const t = cookies.get(cookieName);
  if (!t) redirect(303, '/login');
  return t;
}
export async function authenticated<T>(cookies: Cookies, url: string): Promise<T> {
  const r = await request(url, { headers: { Authorization: `Bearer ${token(cookies)}` } });
  if (r.status === 401) {
    cookies.delete(cookieName, { path: '/' });
    redirect(303, '/login');
  }
  if (r.status === 403) error(403, 'Your account does not have monitoring access.');
  if (r.status === 404) error(404, 'The requested order could not be found.');
  if (!r.ok) error(503, 'Unable to retrieve live monitoring data.');
  try {
    return (await r.json()) as T;
  } catch {
    error(502, 'The service returned an invalid response.');
  }
}

import { dev } from '$app/env';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { authUrl, supplierUrl, request, cookieName } from '#lib/server/api.ts';
export const actions: Actions = {
  default: async ({ request: incoming, cookies }) => {
    const form = await incoming.formData();
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    if (!email || email.length > 254 || !password || password.length > 256)
      return fail(400, { email, message: 'Enter your email and password.' });
    const r = await request(authUrl() + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (r.status === 401 || r.status === 400)
      return fail(400, { email, message: 'Invalid email or password.' });
    if (!r.ok) return fail(503, { email, message: 'Login is temporarily unavailable.' });
    const data = await r.json();
    if (typeof data.token !== 'string')
      return fail(502, { email, message: 'Invalid authentication response.' });
    const permitted = await request(supplierUrl() + '/supplier-orders', {
      headers: { Authorization: `Bearer ${data.token}` },
    });
    if (permitted.status === 403)
      return fail(403, {
        email,
        message: 'This account does not have access to Novelty Goods monitoring.',
      });
    if (!permitted.ok)
      return fail(503, { email, message: 'Monitoring access could not be verified.' });
    cookies.set(cookieName, data.token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: !dev,
      maxAge: 60 * 60 * 8,
    });
    redirect(303, '/');
  },
};

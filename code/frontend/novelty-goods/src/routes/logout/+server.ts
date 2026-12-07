import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cookieName } from '#lib/server/api.ts';
export const POST: RequestHandler = ({ cookies }) => {
  cookies.delete(cookieName, { path: '/' });
  redirect(303, '/login');
};

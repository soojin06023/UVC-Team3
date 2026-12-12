import type { LayoutServerLoad } from './$types';
import { authenticated, authUrl, refreshSeconds } from '#lib/server/api.ts';
import type { User } from '#lib/types.ts';
export const load: LayoutServerLoad = async ({ cookies }) => {
  const { user } = await authenticated<{ user: User }>(cookies, authUrl() + '/auth/me');
  return { user, refreshSeconds: refreshSeconds() };
};

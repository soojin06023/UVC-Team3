import type { PageServerLoad } from './$types';
import { authenticated, supplierUrl } from '#lib/server/api.ts';
import type { Order } from '#lib/types.ts';
export const load: PageServerLoad = async ({ cookies }) => {
  const { data } = await authenticated<{ data: Order[] }>(
    cookies,
    supplierUrl() + '/supplier-orders',
  );
  return { orders: data, loadedAt: new Date().toISOString() };
};

import type { PageServerLoad } from './$types';
import { authenticated, supplierUrl } from '#lib/server/api.ts';
import type { Order } from '#lib/types.ts';
export const load: PageServerLoad = async ({ cookies, params }) => {
  const { data } = await authenticated<{ data: Order }>(
    cookies,
    supplierUrl() + '/supplier-orders/' + encodeURIComponent(params.id),
  );
  return { order: data, loadedAt: new Date().toISOString() };
};

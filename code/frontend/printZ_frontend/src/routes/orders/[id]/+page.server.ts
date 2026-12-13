import { error } from '@sveltejs/kit';
import { PRINTZ_API_URL } from '$env/static/private';
import type { Order } from '$lib/data';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, fetch }) => {
  const response = await fetch(`${PRINTZ_API_URL}/printz/orders/${encodeURIComponent(params.id)}`);

  if (response.status === 404) {
    error(404, 'This order does not exist.');
  }
  if (!response.ok) {
    error(503, 'Could not load the order. Please try again later.');
  }
  const order: Order = await response.json();

  return { order };
};

import { error } from '@sveltejs/kit';
import { PRINTZ_API_URL } from '$env/static/private';
import type { Issue, Order } from '$lib/data';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
  const ordersResponse = await fetch(`${PRINTZ_API_URL}/printz/orders`);
  if (!ordersResponse.ok) {
    error(503, 'Could not load the orders. Is the PrintZ service running?');
  }
  const orders: Order[] = await ordersResponse.json();

  const issuesResponse = await fetch(`${PRINTZ_API_URL}/printz/issues`);
  if (!issuesResponse.ok) {
    error(503, 'Could not load the issues. Is the PrintZ service running?');
  }
  const issues: Issue[] = await issuesResponse.json();

  return { orders, issues: issues.filter((issue) => issue.isActive) };
};

import { error, fail } from '@sveltejs/kit';
import { PRINTZ_API_URL } from '$env/static/private';
import { statusSteps, type Order } from '$lib/data';
import type { Actions, PageServerLoad } from './$types';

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

// Runs when one of the status boxes is clicked. Afterwards SvelteKit runs load
// again, so the page shows what is now in the database.
export const actions: Actions = {
  default: async ({ params, request, fetch }) => {
    const form = await request.formData();
    const status = String(form.get('status') ?? '');

    if (!statusSteps.includes(status)) {
      return fail(400, { error: 'Choose one of the statuses in the list.' });
    }

    const response = await fetch(`${PRINTZ_API_URL}/printz/orders/${encodeURIComponent(params.id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });

        if (!response.ok) {
      console.log('PATCH failed:', response.status, await response.text());
      return fail(503, { error: 'Could not save the status. Please try again later.' });
    }
  },
};

import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
  AUTH_SERVICE_URL: {
    schema: (value) => value || 'http://localhost:4001',
  },
  SUPPLIER_API_URL: {
    schema: (value) => value || 'http://127.0.0.1:4005',
  },
  REFRESH_SECONDS: {
    schema: (value) => value || '15',
  },
});

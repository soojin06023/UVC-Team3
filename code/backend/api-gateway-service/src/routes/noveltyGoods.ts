import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware';
import type { ServerResponse } from 'http';

// Keep the supplier namespace distinct from the other partners. Demo mutations
// intentionally stay local to the supplier service and are never proxied.
const target = process.env.NOVELTY_GOODS_SERVICE_URL || 'http://127.0.0.1:4005';
export const noveltyGoodsProxy = createProxyMiddleware({
  target,
  changeOrigin: true,
  pathFilter: (path) => /^\/novelty-goods\/(?:health$|supplier-orders(?:\/|$)|integrations\/orders(?:\/|$))/.test(path),
  pathRewrite: { '^/novelty-goods': '' },
  proxyTimeout: 20000,
  on: {
    proxyReq: fixRequestBody,
    proxyRes: (response) => {
      const location = response.headers.location;
      if (typeof location === 'string' && location.startsWith('/supplier-orders/')) {
        response.headers.location = `/novelty-goods${location}`;
      }
    },
    error: (_err, _req, res) => {
      const response = res as ServerResponse;
      if (response.headersSent) { response.end(); return; }
      response.writeHead(502, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: { code: 'SUPPLIER_UNAVAILABLE', message: 'Novelty Goods service is unavailable' } }));
    },
  },
});

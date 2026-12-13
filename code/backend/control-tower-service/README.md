# control-tower-service (port 4000)

A light control tower: one screen at http://localhost:4000 that follows every order across the
webshop, warehouse, PrintZ, Novelty Goods and DHL, with service health, alerts, low stock and a live event feed.

- `GET /api/overview` reads every service's API and links the records into journeys
  (customer: `WEB-nnnn` → warehouse order → `PRZ-nnnn` → DHL; supplier: `SUP-…` → Novelty Goods → DHL → goods receipt)
- `POST /events` receives DHL's shipment updates (`CONTROL_TOWER_URL` in the DHL service)
- `POST /api/actions/:action` and `POST /api/reorder` are demo buttons that move an order one step on through the services' own APIs

```bash
cp .env.example .env
npm install
npm run dev
```

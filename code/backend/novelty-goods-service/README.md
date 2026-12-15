# Novelty Goods service

Standalone supplier-order service for the Gifts4U supply chain. Node.js 24, Express, TypeScript, Prisma 7, SQLite, Zod and Vitest, following the existing auth-service conventions. Each service owns its database.

## Local development (Windows PowerShell)

```powershell
Copy-Item .env.example .env
npm install
npm run prisma:migrate -- --name init
npm run prisma:seed
npm run type-check
npm test
npm run build
npm run dev
```

Keep the generated `package-lock.json` and `prisma/migrations` in Git. Do not commit `.env`, the database, or generated client. The seed no longer creates standalone fixtures. Existing orders are preserved by default. A one-time data migration removes only the nine retired reserved IDs (`SUP-0101`–`SUP-0109`) and their dependent supplier records. Fresh databases start empty; create regular orders through Warehouse in the shared stack. Optional `NOVELTY_RESET_TEST_ORDERS=true` is only for explicitly cleaning isolated supplier smoke-test records.

## Initial API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Liveness |
| GET | `/supplier-orders` | Orders and details, active exceptions first |
| GET | `/supplier-orders/:id` | A single order |
| POST | `/supplier-orders` | Receive a new replenishment order from Warehouse (or an authorised partner) |

Optional list parameters: `scope=active|history|all`, `q` (order ID or SKU), `status`, `exception` (active type), `hasException=true|false`. Status and exception values are uppercase enum values in the schema. Lists return `{meta:{count},data:[...]}`; detail/create return `{data:{...}}`; errors return `{error:{code,message}}`.

An order contains one or more distinct SKU lines and at most one shipment. Exceptions can refer to an order or one of its lines; the composite foreign key prevents referencing a different order's line. Outstanding units and impact categories are derived, not stored. `READY_FOR_PICKUP` requires all ordered units prepared and no open exceptions (provisional conservative rule). Processing delay is measured from actual processing start, using a provisional Hong Kong weekday calendar; public holidays are not implemented.

## Local simulation and lifecycle

Set `DEMO_MODE=true` in the local `.env` to enable the demo API (loopback only, not production). Set `DEMO_AUTO_PROCESS=true` to advance newly generated demo orders every 15 seconds. The scheduler detects overdue regular orders (and standalone demo orders when enabled), using actual processing start, and avoids adding an already active delay exception. The standalone demo API changes only reserved demo IDs; integrated simulation is described below.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/demo/orders` | Create a demo order with `{ "scenario": "NORMAL" }`. Other scenarios: `QUANTITY_SHORTAGE`, `WRONG_SKU`, `QUALITY_ISSUE`, `PROCESSING_DELAY`, `MULTIPLE_EXCEPTIONS`. |
| POST | `/demo/orders/:id/advance` | Received → processing → preparation and readiness, or open exceptions |
| POST | `/demo/orders/:id/recover` | Simulate replacement/replenishment and resolve all active exceptions, then mark ready |
| POST | `/demo/orders/:id/confirm-pickup` | Simulate DHL confirmation with `{ "trackingNumber": "DEMO-123" }` |
| POST | `/demo/orders/:id/collect` | Simulate actual DHL collection, only after confirmation and full preparation |

The shipment is requested when an order becomes ready; no partial handover is permitted. The delay scenario uses an intentionally historical start time so a demo does not need to wait a working day. Demo preparation may be partial but is never a partial shipment. Demo recovery resolves all exceptions together; this is a simulation convenience, not an operator workflow. The simulation API is separate from the monitoring interface.


## Authentication and authorization

The shared auth-service is the authority for users and JWTs. Novelty Goods forwards Bearer credentials to its `/auth/me` endpoint (5 second timeout, fails closed). No password or JWT secret is stored by this service. Start auth-service on port 4001 or configure `AUTH_SERVICE_URL`. `GET /health` is public. Read APIs accept an authenticated admin, a user explicitly listed in `MONITOR_EMAILS`, or a valid partner service key. Existing `USER` and `ADMIN` roles are used provisionally; the final SCM role must be agreed with the team. In local development the existing seeded `student@example.com` is allowed unless the environment overrides it. Demo mutations require ADMIN and loopback demo mode; production disables them. Partner mutations require `x-service-key` matching `SUPPLIER_SERVICE_KEY` (at least 24 characters). An unset key denies partner requests. This is a proposed POC integration credential; separate partner identities and HTTPS are required for deployment.

## Partner integration contract

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/supplier-orders` | Warehouse order intake (service key) |
| POST | `/integrations/orders/:id/start` | Supplier processing begins (service key) |
| POST | `/integrations/orders/:id/preparation` | Full snapshot of current prepared quantities and SKU exceptions (service key) |
| POST | `/integrations/orders/:id/book-dhl` | Send a complete ready order to DHL (service key) |
| POST | `/integrations/orders/:id/sync-dhl` | Poll DHL for confirmed collection (service key) |
| POST | `/integrations/orders/:id/simulation/prepare` | Apply a local scenario to a fresh processing order (service key and simulation flag) |
| POST | `/integrations/orders/:id/simulation/resolve` | Recover a specific active exception (service key and simulation flag) |
| POST | `/demo/orders/:id/book-dhl` | Same real DHL booking for a newly generated demo order (admin) |

Preparation snapshot example: `{"lines":[{"sku":"MUG-WHITE","preparedQuantity":80}],"exceptions":[{"sku":"MUG-WHITE","type":"QUANTITY_SHORTAGE","description":"20 units missing"}]}`. All ordered SKUs must be supplied exactly once. Removed SKU exceptions are resolved, not deleted. Delay detection is independent; on successful complete preparation the delay is resolved. Normal preparation endpoints reject reserved standalone demo IDs, including the retired sample references. These endpoints are not presented as controls to the SCM.

DHL booking request body: `{"sender":{"name":"Novelty Goods Inc.","address":"Hong Kong demo warehouse","country":"HK"},"receiver":{"name":"Gifts4U Warehouse","address":"Middelburg demo warehouse","country":"NL"},"package":{"lengthCm":60,"widthCm":40,"heightCm":40,"weightKg":20}}`. These addresses and measurements are illustrative only; actual transport input must be supplied by the calling service. DHL's current branch accepts order IDs up to 40 characters; longer IDs return a validation error. Novelty Goods supplies B2B priority, order ID and complete SKU quantities. `DHL_SERVICE_URL=http://127.0.0.1:4002` enables actual HTTP booking using the DHL `POST /transport-requests` contract. The returned shipment must match order ID, route and all SKU quantities. Booking acceptance means CONFIRMED, not collection. Polling `GET /shipments/:shipmentNo` every 15 seconds only records handover if a real PICKED_UP tracking event exists after complete preparation. A failed network call leaves the order unchanged; retry booking uses DHL's existing idempotent order number. No manual simulated pickup/collect is allowed while DHL integration is configured. Create a regular linked Warehouse order for the shared stack. DHL branch currently has no authentication on these endpoints; use only the trusted local demo network.

Existing automated tests cover rules, schemas, auth checks and DHL payload/event mapping. Live integration is exercised by `scripts/smoke-test.mjs` (local demo stack) and `scripts/docker-smoke.mjs` (container gateway and regular intake). The supplier frontend is in `../../frontend/novelty-goods`. Warehouse delivery notification, goods receipt and Control Tower alert changes are exercised by the integrated test; see the integration guide. The local audit was clean after applying the Effect 3.22.6 override. Re-run `npm audit` after dependency changes.


## Docker and gateway (local POC)

See `../docker-compose.novelty-goods.yml` and the [stack guide](DOCKER.md). The shared gateway exposes `/novelty-goods/health`, `/novelty-goods/supplier-orders` and `/novelty-goods/integrations/orders/...`. It forwards credentials; authorization stays in the supplier API. Demo endpoints are not exposed by the gateway or enabled in the container. `NOVELTY_GOODS_SERVICE_URL` configures the gateway target. The Docker overlay avoids clashes with the running native stack; it uses separate named volumes. Container builds use committed lockfiles and migrations. CI automatically discovers the supplier backend, and the frontend has a dedicated workflow.

## Integration status and limits

- The local test suite covers domain rules, schemas, access, DHL payloads and integrated HTTP scenarios. Run the tests and smoke scripts after rebuilding; see the integration guide for the full-chain check.
- Real DHL connection uses the verified contract of `feature/dhl-service`; the Docker overlay leaves it unconfigured unless `NOVELTY_DHL_URL` is explicitly supplied. This is not a full five-partner deployment.
- Final SCM role, partner credentials, resilient cross-service delivery and Control Tower action permissions require coordination. No warehouse receipt is fabricated. Polling reads monitoring snapshots; a durable event log is not implemented.
- SQLite is a single-service POC datastore. The working-day calculation excludes weekends but does not model public holidays. Simulated test records and transport addresses/measurements are illustrative.
- The standalone overlay is intended for local use; keep the shared stack on a trusted development network. Development credentials are not deployment credentials; production requires HTTPS, appropriate roles and per-partner credentials, and security findings addressed.

## Requirement coverage

See [REQUIREMENTS.md](REQUIREMENTS.md) for traceability and integration limits. Regular supplier intake accepts order IDs up to 40 characters to match DHL. An identical preparation snapshot does not recreate exceptions, update timestamps or recreate a shipment; repeated start requests do not reset the clock. A confirmed booking is returned on retry; changing parcel details after booking is not supported. Out-of-order snapshots are not versioned, so partners must send updates in order. The `REQUESTED` shipment state represents a local pending pickup record, not evidence that DHL has received a booking.

## Integrated simulation (Sprint 3)

See [INTEGRATED-SIMULATION.md](INTEGRATED-SIMULATION.md) for the updated Warehouse / Novelty Goods / DHL / Control Tower contract, scenario and individual recovery endpoints, safety boundaries, and end-to-end verification instructions. The shared Compose stack integrates Warehouse, Novelty Goods, DHL and Control Tower. The standalone overlay remains available for independent development. The existing monitoring APIs remain compatible; standalone examples are explicitly identified by `demoOnly`, and the new simulation routes require `SIMULATION_MODE=true` plus the partner service key.

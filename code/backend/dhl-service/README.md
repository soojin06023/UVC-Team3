# dhl-service

The DHL service of the control tower. It holds DHL shipments, split into **International** and **Local (Netherlands)**, and has a planner screen where every shipment can be seen and changed.

Changing shipments by hand is what makes the demo work: instead of waiting two weeks for a package to arrive, you move it to the next step yourself. Every change is stored as a tracking event, so other services can pick it up from `GET /status-feed`.

The data model follows the DHL ERD in the design document: `Party`, `Shipment`, `ShipmentLine`, `TrackingEvent` and `Incident`. The statuses follow the DHL activity diagram.

## Running it

```bash
cp .env.example .env
npm install            # also generates the Prisma client
npm run prisma:migrate
npm run prisma:seed    # loads the demo shipments (and resets them, see below)
npm run dev
```

Open **http://localhost:4002** for the planner screen. With Docker Compose (from `code/backend`) it runs on the same port, and the demo shipments are reset on every start.

### Resetting the demo

`npm run prisma:seed` puts all shipments back to their starting point. Run it before a demo, or after you've played with the statuses. In Docker, restarting the container does the same (`SEED_DATABASE=true`).

## The planner screen

- **+ New shipment** receives a transport request: pick sender and receiver, order number, priority, size, weight, dates and items. The screen shows whether it becomes International or Local, and it is registered as *Booked* with the next number (e.g. `DHL-L-0006`).
- Two tabs: **International** (`DHL-I-nnnn`) and **Local (Netherlands)** (`DHL-L-nnnn`), each with its number of shipments.
- Per row: sender → receiver, order number of the other service, priority (B2B first), status, ETA (red when late) and the last tracking event.
- **Next step** moves a shipment along the normal flow: Booked → Picked up → In transit → Out for delivery → Delivered.
- The status dropdown sets any status directly, e.g. *Held at customs* or *Failed* to show an incident.
- Click a row for the details: contents, a status form with location and note, planning (ETA, planned pickup, priority), incidents and the full tracking history.
- The list refreshes every 10 seconds, so changes made elsewhere show up too.

## Statuses

| Status | Next step | Notes |
| --- | --- | --- |
| `BOOKED` | `PICKED_UP` | Shipment registered |
| `PICKED_UP` | `IN_TRANSIT` | |
| `IN_TRANSIT` | `OUT_FOR_DELIVERY` | |
| `HELD_AT_CUSTOMS` | `IN_TRANSIT` | International only. Opens a *customs* incident; leaving it resolves the incident |
| `OUT_FOR_DELIVERY` | `DELIVERED` | |
| `DELIVERED` | – | Sets `deliveredAt` |
| `FAILED` | `OUT_FOR_DELIVERY` | Delivery failed. Opens a *failed* incident; leaving it resolves the incident |
| `RETURNED` | – | Sent back to the sender |

Any status can be set from any other (so the demo can jump ahead), except `HELD_AT_CUSTOMS` for local shipments.

## API

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/health` | `{ status: "ok" }` |
| `GET` | `/shipments?scope=international\|local&status=…` | List shipments, B2B first |
| `POST` | `/shipments` | Register a shipment (transport request): `{ senderId, receiverId, sourceOrderNo, priority?, lengthCm, widthCm, heightCm, weightKg, plannedPickupAt?, eta?, lines: [{ sku, quantity }] }`. Scope and number are set automatically: both parties in NL → `DHL-L-nnnn`, otherwise `DHL-I-nnnn`. Returns 201 |
| `GET` | `/parties` | Senders and receivers to choose from |
| `GET` | `/shipments/:shipmentNo` | One shipment with lines, tracking events and incidents |
| `PATCH` | `/shipments/:shipmentNo` | Change planning: `{ eta?, plannedPickupAt?, priority? }` |
| `POST` | `/shipments/:shipmentNo/status` | Set a status: `{ status, location?, note? }` |
| `POST` | `/shipments/:shipmentNo/advance` | Move to the next step of the normal flow |
| `GET` | `/status-feed?since=<ISO time>` | All status changes after `since`, plus open incidents and `serverTime` (pass it as `since` next time) |

Errors are JSON: `{ "error": "..." }` with 400 (invalid input), 404 (unknown shipment) or 409 (status change not allowed).

## Tests

```bash
npm test           # unit tests (Vitest) for the status rules, numbering and input validation
npm run test:api   # smoke test against a running, seeded server (adds a shipment and changes DHL-L-0001; reseed after)
```

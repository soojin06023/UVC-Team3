# dhl-service

The DHL service of the control tower. It holds DHL shipments, split into **International** and **Local (Netherlands)**, and has a planner screen where every shipment can be seen and changed.

How shipments flow through DHL:

1. **In:** other services (Novelty Goods, Warehouse, PRINTZ, …) send a transport request. They push it to `POST /transport-requests`, or DHL pulls it from them (`SOURCE_SERVICES`). DHL registers it as *Booked* and gives it a tracking number.
2. **Processing:** auto-processing moves each shipment to the next status by itself, at demo speed (every 30 s by default). While in transit, a shipment can run into a problem: held at customs (international only), strikes in the region, or status unknown. A shipment with an open incident (one of those, a failed delivery, damage, …) stops there and waits for the planner: resolving a customs hold, strike or unknown status sets it back to *In transit*, resolving a failed delivery retries it (*Out for delivery*), other incidents just let it continue. The planner can pause this and change any shipment by hand. In the demo you don't have to wait two weeks for a package.
3. **Out:** every change is stored as a tracking event and passed to the control tower: pushed to `CONTROL_TOWER_URL` when it's set, and always available at `GET /status-feed`.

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

- **Auto-processing** switch and speed (top right): shipments move on by themselves, or pause it and do everything by hand.
- A **progress bar** under each status fills up until auto-processing moves that shipment on ("Next step in 12 s"). It restarts when you change the shipment by hand, shows "Waiting for planner" while an incident is open, and disappears when auto-processing is paused. Shipments that were already there when auto-processing started get their first step spread over half to one step, so they don't all change at once.
- **Simulate incoming request** pretends Novelty Goods, the Warehouse or PRINTZ sent a transport request, for demos before those services exist.
- **+ New shipment** receives a transport request: pick sender and receiver, order number, priority, size, weight, dates and items. The screen shows whether it becomes International or Local, and it is registered as *Booked* with the next number (e.g. `DHL-L-0006`).
- An **overall status light** next to *+ New shipment* (right side) shows at a glance if something is wrong: **green** = all shipments on track, **orange** = shipments past their ETA or a connected service (control tower, source) unreachable, **red** (pulsing) = open incidents. It says what's wrong ("2 open incidents · 1 shipment late"). Click it to show only the shipments that need attention, in the selected folder; click again for all. The folders in the tree have the same coloured dot.
- A **route tree** on the left, like folders: *International* / *Local (Netherlands)* → *From* origin → *→* destination. International routes are grouped by country (Hong Kong → Netherlands), local ones by city (Vlissingen → Utrecht). The folders come from the shipments themselves, so a new route appears by itself; with 50 routes you collapse folders or type in the filter box. Every folder shows its number of shipments and open incidents (⚠). Click a folder to see its shipments.
- Per row: sender → receiver, order number of the other service, priority (B2B first), status, ETA (red when late) and the last tracking event.
- **Resolve incident** replaces *Next step* while a shipment has an open incident (customs hold, failed delivery, damage, …). It resolves the incident; a customs hold then goes back to *In transit* and a failed delivery is retried.
- **Next step** moves a shipment along the normal flow: Booked → Picked up → In transit → Out for delivery → Delivered.
- The status dropdown sets any status directly, e.g. *Held at customs* or *Failed* to show an incident.
- Click a row for the details: contents, a status form with location and note, planning (ETA, planned pickup, priority), incidents (report an exception, resolve it) and the full tracking history.
- The list refreshes every 5 seconds, so automatic and outside changes show up by themselves.
- The table has two sections: **Ongoing** on top and **Completed** (delivered or returned) below, most recent first. A shipment that gets delivered stays in Ongoing for 6 seconds (green, "Moving to Completed…") so you see it arrive, then moves down. Click the Completed header to fold it.
- At the bottom: which services DHL pulls from and whether the control tower push works.

## Statuses

| Status | Next step | Notes |
| --- | --- | --- |
| `BOOKED` | `PICKED_UP` | Shipment registered |
| `PICKED_UP` | `IN_TRANSIT` | |
| `IN_TRANSIT` | `OUT_FOR_DELIVERY` | |
| `HELD_AT_CUSTOMS` | `IN_TRANSIT` | International only. Opens a *customs* incident; leaving it resolves the incident |
| `STRIKE` | `IN_TRANSIT` | Shown as *Strikes in the region*. Opens a *strike* incident; works like a customs hold |
| `UNKNOWN` | `IN_TRANSIT` | Shown as *Status unknown*. Opens an *unknown* incident; works like a customs hold |
| `OUT_FOR_DELIVERY` | `DELIVERED` | |
| `DELIVERED` | – | Sets `deliveredAt` |
| `FAILED` | `OUT_FOR_DELIVERY` | Delivery failed. Opens a *failed* incident; leaving it resolves the incident |
| `RETURNED` | – | Sent back to the sender |

Any status can be set from any other (so the demo can jump ahead), except `HELD_AT_CUSTOMS` for local shipments.

## API

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/health` | `{ status: "ok" }` |
| `GET` | `/shipments?scope=international\|local&origin=…&destination=…&status=…&attention=true` | List shipments, B2B first. `attention=true`: only those with an open incident or past their ETA. Each has `route` (origin, destination) and `auto` (time left until the next automatic step) |
| `GET` | `/shipments/health` | Overall status: `{ level: green\|orange\|red, problems: [...], openIncidents, late }` |
| `GET` | `/shipments/routes` | The route tree: scope → origin → destination, with `count` and `openIncidents` per folder |
| `POST` | `/shipments` | Register a shipment (transport request): `{ senderId, receiverId, sourceOrderNo, priority?, lengthCm, widthCm, heightCm, weightKg, plannedPickupAt?, eta?, lines: [{ sku, quantity }] }`. Scope and number are set automatically: both parties in NL → `DHL-L-nnnn`, otherwise `DHL-I-nnnn`. Returns 201 |
| `GET` | `/parties` | Senders and receivers to choose from |
| `GET` | `/shipments/:shipmentNo` | One shipment with lines, tracking events and incidents |
| `PATCH` | `/shipments/:shipmentNo` | Change planning: `{ eta?, plannedPickupAt?, priority? }` |
| `POST` | `/shipments/:shipmentNo/status` | Set a status: `{ status, location?, note? }` |
| `POST` | `/shipments/:shipmentNo/advance` | Move to the next step of the normal flow |
| `POST` | `/transport-requests` | Another service asks DHL to ship an order (see below). Returns the shipment: 201 when new, 200 when that order was already registered |
| `POST` | `/transport-requests/pull` | Pull from `SOURCE_SERVICES` now, instead of waiting for the next round |
| `POST` | `/transport-requests/simulate` | Demo: register a random request as if another service sent it (off with `DEMO_MODE=false`) |
| `POST` | `/shipments/:shipmentNo/incidents` | Report a transport exception: `{ type: customs\|strike\|unknown\|damage\|delay\|failed\|capacity, effect: time\|quality\|amount, location? }` |
| `POST` | `/shipments/:shipmentNo/incidents/:id/resolve` | Resolve an incident |
| `GET` / `PUT` | `/automation` | Auto-processing settings `{ enabled, stepSeconds }`, intake and control tower status |
| `GET` | `/status-feed?since=<ISO time>` | All status changes after `since`, plus open incidents and `serverTime` (pass it as `since` next time) |

Errors are JSON: `{ "error": "..." }` with 400 (invalid input), 404 (unknown shipment) or 409 (status change not allowed).

## Working with the other services

### Transport request (in)

```json
{
  "orderNo": "WH-0413",
  "priority": "B2C",
  "sender":   { "name": "Gifts-4-U Warehouse", "address": "Havenweg 12, Vlissingen", "country": "NL" },
  "receiver": { "name": "S. Jansen", "address": "Oudegracht 140, Utrecht", "country": "NL" },
  "package":  { "lengthCm": 30, "widthCm": 20, "heightCm": 10, "weightKg": 1.5 },
  "lines":    [{ "sku": "MUG-RED", "quantity": 2 }],
  "eta": "2026-12-08T12:00:00Z"
}
```

`priority`, `eta`, `plannedPickupAt` and the parties' `role` and `contactPhone` are optional. The sizes may also be sent at the top level (`lengthCm`, …) and `sourceOrderNo` may be used instead of `orderNo`. Both parties in NL → Local (`DHL-L-nnnn`), otherwise International (`DHL-I-nnnn`). Without an ETA, DHL sets one: 1 day locally, 10 days internationally.

**Push:** the service calls `POST /transport-requests` with this body.
**Pull:** put the service's base URL in `SOURCE_SERVICES`. DHL calls `GET <url>/transport-requests` (a list of these objects) every `INTAKE_INTERVAL_SECONDS`. An order is only registered once.

### Status back to the sending service (out)

Give a source an order prefix, e.g. `SOURCE_SERVICES=SUP=http://novelty-goods:4005,WH=http://warehouse-service:4004`. Then every status change of an order with that prefix is sent back to that service:

`POST <url>/transport-requests/<orderNo>/status` with `{ shipmentNo, status, location, occurredAt }`

*Booked* gives the sender its tracking number, *Picked up* confirms the handover (Novelty Goods: `pickupStatus` Collected) and *Delivered* tells it the goods arrived. The endpoint is optional for the other service: if it isn't there, DHL just carries on.

### Control tower (out)

With `CONTROL_TOWER_URL` set, every registration and status change is POSTed there:

```json
{ "service": "dhl", "type": "shipment.status_changed", "shipmentNo": "DHL-I-0002", "scope": "international",
  "status": "HELD_AT_CUSTOMS", "location": "Schiphol customs", "occurredAt": "…", "sourceOrderNo": "SUP-0102",
  "priority": "B2B", "eta": "…", "incident": { "type": "customs", "effect": "time" }, "changedBy": "auto" }
```

`type` is `shipment.registered`, `shipment.status_changed`, `shipment.incident` or `shipment.incident_resolved`; `changedBy` is `intake`, `auto` or `planner`. A failed push is logged and never blocks DHL. The control tower can also pull `GET /status-feed?since=…`.

### Settings (.env)

| Variable | Default | Meaning |
| --- | --- | --- |
| `CONTROL_TOWER_URL` | – | Where updates are pushed |
| `SOURCE_SERVICES` | – | Comma-separated base URLs DHL pulls transport requests from, optionally with an order prefix (`WH=http://…`) to send status updates back |
| `INTAKE_INTERVAL_SECONDS` | 15 | How often it pulls |
| `AUTO_PROCESS` | true | Auto-processing on at start |
| `AUTO_STEP_SECONDS` | 30 | Time in each status before it moves on |
| `AUTO_CUSTOMS_CHANCE` | 0.2 | Chance an international shipment is held at customs (once) |
| `AUTO_STRIKE_CHANCE` | 0.1 | Chance a shipment in transit runs into strikes in the region (once) |
| `AUTO_UNKNOWN_CHANCE` | 0.1 | Chance DHL loses track of a shipment in transit: status unknown (once) |
| `DEMO_MODE` | true | Enables the Simulate button |

## Tests

```bash
npm test           # unit tests (Vitest) for the status rules, numbering and input validation
npm run test:api   # smoke test against a running, seeded server (adds a shipment and changes DHL-L-0001; reseed after)
```

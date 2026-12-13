# Run everything locally

All 7 backend services and 4 frontends, each on its own port:

| App | URL |
| --- | --- |
| **Control tower** | **http://localhost:4000** |
| Webshop | http://localhost:5173 |
| Warehouse | http://localhost:5174 |
| Novelty Goods | http://localhost:5175 (log in: `student@example.com` / `supersecret1`) |
| PrintZ | http://localhost:5176 |
| DHL planner | http://localhost:4002 |
| API gateway | http://localhost:3000 |

| Backend | Port |
| --- | --- |
| control-tower-service | 4000 |
| api-gateway-service | 3000 |
| auth-service | 4001 |
| dhl-service | 4002 |
| webshop-service | 4003 |
| warehouse-service | 4004 |
| novelty-goods-service | 4005 |
| printz-service | 4006 |

## Run it

1. Have Docker Desktop running.
2. In PowerShell, in this `code` folder:

```powershell
docker compose up --build
```

3. Open the control tower: http://localhost:4000

First build takes ~5 minutes. Stop with `Ctrl+C`. `docker compose down -v` also wipes all databases (every start re-seeds the demo data anyway).
Each service has its own `Dockerfile`; `docker-compose.yml` builds and runs all of them with the right links between them.

## Why it didn't work before

- **Code lives on different branches.** `dev` has no warehouse or PrintZ frontend; they were only on `warehouse-backend` and `109-printZ-frontend`. This folder is `dev` + those two branches merged (no conflicts).
- **`npm install` failed on Windows for warehouse and PrintZ.** Both depended on `better-sqlite3` 13, which ships no installer and makes npm compile C++ (needs Visual Studio C++ tools). Every other service uses 12.11.1, which downloads a ready-made binary. Both now use 12.11.1 too.
- **Port clashes.** Warehouse also used 4002 (DHL) and PrintZ also used 4003 (webshop); the three Vite frontends all used 5173. Warehouse is now 4004, PrintZ 4006, frontends 5173–5176. The warehouse UI's hard-coded `localhost:4002` is now `localhost:4004`.
- **Webshop Docker image crashed on seed** (it only copied `src/generated`); fixed.

## How the services talk to each other

```
Customer order   Webshop ──pull status-feed──▶ Warehouse ──POST /printz/orders──▶ PrintZ ──POST /transport-requests──▶ DHL ──▶ customer
                    ▲            PICKING / PRINTING ◀───┘        SHIPPED ◀──┘        DELIVERED ◀── (DHL callback to PrintZ) ──┘
Supplier order   Warehouse ──POST /supplier-orders──▶ Novelty Goods ──book DHL──▶ DHL ──callback──▶ Warehouse goods-in
Everything       DHL ──POST /events──▶ Control tower ◀── reads every service's API every 4 s
```

| From → to | Call | Links on |
| --- | --- | --- |
| Warehouse → Webshop | `GET /status-feed` every 10 s; new `PLACED` orders become warehouse orders (`externalId = WEB-nnnn`) | `WEBSHOP_URL` |
| Warehouse → Webshop | `POST /orders/:no/status` `PICKING` (stock reserved) and `PRINTING` (dispatched) | `WEBSHOP_URL` |
| Warehouse → PrintZ | `POST /printz/orders { externalRef, shipToName, shipToAddress, deadline, details[] }` on dispatch | `PRINTZ_URL` |
| PrintZ → Webshop | `POST /orders/:no/status` `PRINTING` / `SHIPPED` / `DELIVERED` | `WEBSHOP_URL` |
| PrintZ → DHL | `POST /transport-requests` as `PRZ-nnnn` when an order is marked Shipped (uses the webshop's `GET /orders/:no/transport-request`) | `DHL_URL` |
| DHL → PrintZ / Warehouse | `GET <url>/transport-requests` and `POST <url>/transport-requests/:orderNo/status` | DHL `SOURCE_SERVICES=PRZ=…/printz,SUP=…/warehouse` |
| Warehouse → Novelty Goods | `POST /supplier-orders { id: SUP-Wnnnn, lines[] }` (service key) + an EXPECTED goods receipt | `NOVELTY_URL`, `NOVELTY_SERVICE_KEY` |
| Novelty Goods → DHL | `POST /transport-requests` (book pickup), `GET /shipments/:no` (sync) | `DHL_SERVICE_URL` |
| DHL → Control tower | `POST /events` for every shipment update | `CONTROL_TOWER_URL` |

Every link is switched off when its URL is empty, so each service still runs on its own.

## Control tower

http://localhost:4000 shows a **supply chain map** at the top: every service is an icon (green = fine, red = down or a problem, hover for details) and every DHL shipment on the road is one line between them (red = customs, strike, unknown location or an open incident). Below it: service health, every customer and supplier order through all services, alerts, low stock and a live DHL feed.

## Demo in 2 minutes

1. Open the control tower: http://localhost:4000
2. WEB-1043 is already in the warehouse. Click its warehouse button until it says *Dispatched*, then the PrintZ buttons (*Start printing*, *Mark shipped*). DHL takes it from there (a step every 30 s; speed it up on the DHL screen) and the webshop order ends as *Delivered*.
3. Place an order in the webshop (http://localhost:5173, `customer@example.com` / `supersecret1`). It shows up in the control tower within 10 s.
4. Under *Low stock*, click *Order 50 at Novelty Goods*, then the Novelty Goods buttons. When DHL delivers, click *Receive goods*.

The buttons call the services' real APIs; you can do the same steps on each service's own screen.

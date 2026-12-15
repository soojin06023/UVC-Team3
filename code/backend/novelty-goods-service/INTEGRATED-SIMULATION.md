# Integrated supplier simulation (Sprint 3)

## Why this change

The monitoring UI is deliberately read-only. The nine retired static samples (`SUP-0101` through `SUP-0109`) are removed by a targeted data migration and are no longer seeded. Existing `SUP-DEMO-*` records belong to the separate standalone development API, not Warehouse; they are not actionable integrated shipments. In the shared stack the legacy `/demo` API remains disabled. The new simulation operates on **regular orders created by Warehouse**, so the same order reference can be correlated with its receipt and its actual DHL shipment.

## Configuration and security

- `SIMULATION_MODE=true` enables the integrated simulation endpoints. The shared local Compose config uses `${NOVELTY_SIMULATION_MODE:-true}`; set `NOVELTY_SIMULATION_MODE=false` for an environment that should not simulate supplier activity.
- Calls require the existing `x-service-key` (`SUPPLIER_SERVICE_KEY`, at least 24 characters). Never expose it in browser JavaScript, commit a production key or forward it to end users. The frontend does not contain simulation controls or partner credentials.
- The existing local-only demo API retains its restrictions; enabling the integrated simulation does not enable that API.
- Control Tower demo actions are currently unauthenticated in the team POC. Keep the stack on a trusted local network. Authenticate and authorise any future production actions; a read-only Supply Chain Manager should not automatically gain supplier-operator rights.
- Apply both new Prisma migrations before starting the updated backend. Existing retained exceptions get a nullable affected quantity, not an invented number. The second migration removes only the nine reserved static sample orders and their dependent supplier records.
- Seeding no longer creates example orders; regular orders and test orders are preserved by default. The existing `NOVELTY_RESET_TEST_ORDERS=true` retains its restricted, opt-in cleanup of isolated supplier smoke-test records. A fresh database has no orders until intake or explicit local demo generation. Other teams' seed behaviour is unchanged: Warehouse and DHL may reset their own databases when recreated. Do not recreate those services merely to update this supplier.

## Partner API contract

All previous endpoints and status values remain available. Direct supplier base `http://novelty-goods-service:4005` inside Compose; via the gateway `/novelty-goods` prefix (e.g. `http://localhost:3000/novelty-goods`). Response envelope is `{ "data": { ... } }` for individual orders and writes, `{ "meta": { "count": n }, "data": [...] }` for lists, `{ "error": { "code": "...", "message": "..." } }` for failures. `GET /supplier-orders/:id` and `GET /supplier-orders?scope=all` retain the existing contract and add:

| Field | Meaning |
| --- | --- |
| `demoOnly` | `true` for standalone examples. Do not show regular preparation or DHL booking buttons for these IDs. |
| `simulationEnabled` | Integrated scenario API enabled for this order (not a guarantee that its current status allows every action). |
| `exceptions[].affectedQuantity` | Known affected unit count, or `null` when not specified / not applicable. Multiple real exceptions may overlap; do not sum them blindly. |

Use `active` or `resolvedAt === null` to identify active issues, and `receivedAt` as the order intake timestamp. An exception belongs to an order and optionally a SKU; resolved entries remain in history. Do not equate `READY_FOR_PICKUP` or `REQUESTED` with DHL collection.

### Integrated example: damaged T-shirts

1. Warehouse creates a regular replenishment order using `POST /warehouse/supplier-orders` (Warehouse owns the supplier reference and receipt). Example body: `{"lines":[{"sku":"SHIRT-CUSTOM-M-WHT","quantity":100}]}`. Use the `data.reference` returned by Warehouse as `<id>` in all supplier calls. This SKU matches the current Warehouse seed catalogue. Do not invent a separate supplier ID or use an old standalone fixture for this test.
2. `POST /integrations/orders/<id>/start` with `{}` and the service key. Returns `PROCESSING` with actual start time and deadline.
3. `POST /integrations/orders/<id>/simulation/prepare` with:

```json
{"scenario":"QUALITY_ISSUE","sku":"SHIRT-CUSTOM-M-WHT","affectedQuantity":10}
```

This produces 90/100 prepared, an active `QUALITY_ISSUE` with the recorded affected quantity, no shipment and `PROCESSING`. Read the returned `data.exceptions` to obtain the exception ID. Control Tower can read the same order and alert. DHL booking at this point returns HTTP 409.

4. `POST /integrations/orders/<id>/simulation/resolve` with `{"exceptionId":<returned exception ID>}`. This simulates the correct replacement units becoming available, not an arbitrary dismissal. The response has 100/100, the same exception with `active:false` and `resolvedAt`, `READY_FOR_PICKUP`, and a single local `REQUESTED` shipment.
5. Existing `POST /integrations/orders/<id>/book-dhl` with the real demo transport input (sender, receiver, parcel) books through DHL. A confirmed booking is not a pickup. The existing scheduler checks for a real `PICKED_UP` tracking event before `HANDED_OVER_TO_DHL`. Warehouse handles delivery notification and receipt/inventory. No fake delivery is generated.

### Scenario options

`POST /integrations/orders/:id/simulation/prepare`

| `scenario` | Behaviour |
| --- | --- |
| `NORMAL` | Prepare all SKU lines. |
| `QUALITY_ISSUE` | Hold defective units and report quality issue. |
| `QUANTITY_SHORTAGE` | Hold unavailable units and report shortage. |
| `WRONG_SKU` | Hold incorrectly picked units and report wrong SKU. |
| `MULTIPLE_EXCEPTIONS` | Create shortage + quality issue on separate lines, or disjoint quantities on one line (at least two units required). |
| `PROCESSING_DELAY` | Simulate delayed preparation and add an order-level delay exception without changing the actual clock. |

For the three SKU scenarios and simulated delay, `sku` and `affectedQuantity` are optional; default target is the first order line and default quantity is 20% rounded up (at least one). The target must belong to the order. The multiple and normal scenarios do not accept these optional inputs. Scenarios only run after `start`, before existing preparation or active exceptions; reapplying a scenario returns a conflict rather than overwriting work. Use fresh orders for repeatable scenarios. Normal preparation snapshots remain the API for arbitrary real partner updates.

`POST /integrations/orders/:id/simulation/resolve` accepts `exceptionId` and optional `replacementQuantity`. For a known count, omitting the latter restores that count. For a legacy unknown count, provide the actual simulated replacement quantity explicitly. Zero is allowed to close an issue without inventing restored units; other outstanding units must still be prepared. If an overlapping issue or an unknown remaining count makes the restoration ambiguous, the API rejects the simulation and requires a verified preparation snapshot. This endpoint closes exactly the requested SKU issue, leaving others active. Processing delay is closed when the order is fully prepared; to simulate finishing a delay directly, resolve the delay ID after any SKU issues have been resolved. Transactions build the simulation update from current stored state, preventing an external read/replace race inside the simulation operation.

### Normal integration remains compatible

`POST /integrations/orders/:id/preparation` is still a full snapshot of all ordered SKUs and all active SKU exceptions. An omitted exception is considered resolved. Optional `affectedQuantity` on each exception is validated against that SKU's outstanding units; omitted or null is unknown. To resolve one issue through this original endpoint, include the other still-active exceptions and their correct prepared quantities. `exceptions: []` clears all SKU issues, so do not send it just to dismiss an individual alert. An order cannot ship until all SKU quantities are prepared and every active issue is resolved. Actual time-based delay detection is unchanged for regular orders.

## Test and deployment instructions

Run `npm run prisma:generate`, `npm run type-check`, `npm test` and `npm run build` in the supplier backend. The new tests exercise pure scenario/recovery planning and actual HTTP endpoints with an isolated temporary SQLite database, including service-key protection, feature flag, legacy snapshots, affected quantities and single-shipment invariants. Test files do not access the team's actual database.

Apply the new migrations using your normal deployment mechanism (`prisma migrate deploy` in the migration container). Do not use `migrate reset`, `docker compose down -v`, or delete SQLite files. An active old backend should be stopped during the migration. Start the new supplier after migration completes.

The cross-service check below is **write-enabled** and creates a real local test replenishment order. Run only on a trusted development stack; it intentionally retains the order, and with `--receive` it adds test inventory. By default it checks through readiness and Control Tower alert changes, not actual delivery. `--book-dhl` also tests actual booking and pickup using DHL's simulation, and `--receive` waits for delivery and records goods-in. Automatic delivery requires DHL auto-processing, a quiet stack and working partner integrations. For a deterministic full-chain test, use the manual DHL option below.

```powershell
$env:SUPPLIER_SERVICE_KEY = 'the same configured key as Compose'
node scripts/integrated-simulation.mjs --confirm-test-order
# Optional, explicitly write test shipment and inventory as well:
node scripts/integrated-simulation.mjs --confirm-test-order --book-dhl --receive --manual-dhl
```

The `--manual-dhl` option temporarily pauses random DHL automation, advances the actual local DHL planner through the happy path, and restores the previous enabled state in a `finally` block. Use a quiet development stack only; interrupting the process may require restoring automation manually. Automatic delivery without this option can encounter transport exceptions. The test uses simulated business events, not physical shipments.

The existing `docker-smoke.mjs` supports the shared stack via `NG_GATEWAY_URL=http://127.0.0.1:3000` and `NG_FRONTEND_URL=http://localhost:5175`.

## Control Tower changes to coordinate

Use `demoOnly` to suppress partner actions for standalone fixtures. Read `receivedAt` and filter active exceptions by `active` or `resolvedAt`. A regular preparation snapshot with `exceptions: []` clears all SKU issues, so do not use that action to dismiss one issue. For local scenario recovery, call `/simulation/resolve` with the active exception ID under `/integrations/orders/:id`. Keep demo actions separate from the read-only SCM experience. The Control Tower owns its presentation and orchestration; this supplier change does not modify its source code.

## Quick start (shared local Compose)

Apply the migrations and start the updated supplier service with `NOVELTY_SIMULATION_MODE=true`. Start the existing shared stack according to the repository instructions. From the backend directory, run the following PowerShell example with the same configured development service key. It creates a new 10-unit test order and leaves the recovered order ready for booking. It does not reset or delete data. Use only a local development environment.

```powershell
$headers = @{ 'x-service-key' = $env:SUPPLIER_SERVICE_KEY }
$ng = 'http://localhost:3000/novelty-goods'
$wh = 'http://localhost:4004/warehouse'
$receipt = (Invoke-RestMethod -Method Post -Uri "$wh/supplier-orders" -ContentType 'application/json' -Body '{"lines":[{"sku":"SHIRT-CUSTOM-M-WHT","quantity":10}]}').data
$id = $receipt.reference
$path = "$ng/integrations/orders/$id"
Invoke-RestMethod -Method Post -Uri "$path/start" -Headers $headers -ContentType 'application/json' -Body '{}'
$order = (Invoke-RestMethod -Method Post -Uri "$path/simulation/prepare" -Headers $headers -ContentType 'application/json' -Body '{"scenario":"QUALITY_ISSUE","affectedQuantity":2}').data
$order.exceptions | Format-Table id,type,sku,affectedQuantity,active
# Inspect the order and exception in the Control Tower before recovery.
$issue = $order.exceptions | Where-Object { $_.active -and $_.type -eq 'QUALITY_ISSUE' }
$body = @{ exceptionId = $issue.id } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$path/simulation/resolve" -Headers $headers -ContentType 'application/json' -Body $body
```

The SCM frontend remains read-only. Scenario execution is available through the partner API and the integration test script, not a frontend development page.

## Remaining limits

The system simulates replacement availability; it does not model an actual supplier inventory database. The regular external full-snapshot contract still has no monotonic version number; callers must submit snapshots in order. Regular order creation is not automatically retried as an idempotent success, because existing Warehouse logic uses conflicts to distinguish already-used references. A newly discovered issue after `READY_FOR_PICKUP` is not accepted yet; safely reopening requires coordinating DHL booking/cancellation to avoid an orphan shipment. No change has been made to Warehouse transaction/reseed behaviour, DHL scheduling or Control Tower authentication. These are separate integration concerns. The local integration run verified Warehouse intake, separate exception recovery, Control Tower alerts, DHL booking/pickup/delivery and a 50-unit inventory increase. Re-run the script on the current stack after integration changes.

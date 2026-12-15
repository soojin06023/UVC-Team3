# Local container verification

Run from the repository root in PowerShell. Use Docker Desktop with the Linux container engine. The overlay requires Compose 2.24.4+ (`!override`); the project was prepared for the installed Compose v5. It is not a shared production deployment.

```powershell
$env:JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:SUPPLIER_SERVICE_KEY = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$compose = @('-p','novelty-goods','-f','code/backend/docker-compose.yml','-f','code/backend/docker-compose.novelty-goods.yml')
docker compose @compose config --quiet
docker compose @compose up -d --build
node code/backend/novelty-goods-service/scripts/docker-smoke.mjs
```

Open http://localhost:5185 (use localhost, not 127.0.0.1, because the configured SvelteKit origin is localhost). Sign in with the local seed account. The frontend calls the gateway on the internal Compose network; the gateway routes to Auth Service and Novelty Goods. Browser requests do not receive the service key. Auth and supplier backend ports are not published by the overlay. The gateway is http://127.0.0.1:3015.

The migration container runs migrations before the runtime starts. A one-time data migration removes the nine reserved legacy supplier samples. Seeding no longer creates orders and preserves existing regular records by default. Fresh databases start empty until orders are created (the auth base service independently seeds its demo users). The smoke script creates one new regular test order and retains it. The separate Docker volume never points at the native development database. Stop the stack with `docker compose @compose down` (without `-v` to retain data).

Inspect problems with `docker compose @compose ps -a` and `docker compose @compose logs --tail 80`. If the gateway patch conflicts with newer team changes, manually add the import and middleware registration from the patch rather than replacing the entire shared server file.

For the actual DHL test use the native stack and `scripts/smoke-test.mjs`. DHL is not started by this overlay. Once the group merges DHL, agree on the shared Compose target and set `NOVELTY_DHL_URL` to its service DNS URL. Do not mix independent seed data with real bookings. This overlay tests production-mode supplier access and regular intake, not loopback-only simulation endpoints.

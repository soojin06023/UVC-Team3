# Novelty Goods Inc. monitoring frontend

Independent SvelteKit / Svelte 5 / TypeScript frontend for the Supply Chain Manager. Visual identity is a proposed green supplier brand, not a confirmed reproduction of the final Figma screens. Uses the existing Auth Service and supplier API over server-side HTTP. The token stays in an HttpOnly cookie; no JWT or API service key is exposed to client code. This frontend only reads monitoring data, even for admins. Demo mutations are performed through the separate backend test API.

## Run (PowerShell)

Start auth-service and novelty-goods-service first. From this directory:

```powershell
Copy-Item .env.example .env
npm install
npm run type-check
npm run build
npm run dev
```

Open http://localhost:5175 and sign in with the locally seeded `student@example.com` / `supersecret1` account. Only development demo credentials; never use in a public deployment. Configure AUTH_SERVICE_URL and SUPPLIER_API_URL to the gateway routes when agreed with the team. REFRESH_SECONDS (5–300; default 15) controls live refresh. All timestamps are displayed in Hong Kong time. Production deployment requires HTTPS and secure cookies.

## Verification

- Unauthenticated access redirects to login; wrong password fails; unauthorized account cannot monitor.
- Active and completed lists; search by ID/SKU, status and active exception filters; exception orders first (backend sort).
- Order details, SKU quantities, multiple exceptions and resolved history, complete handover, timestamps.
- Keyboard navigation, text alongside colour, responsive layout, error and empty states.

Run `npm run type-check` and `npm run build`, then perform browser verification. Commit the locally generated package-lock.json. No database or credentials should be committed. For gateway and Docker instructions, see `../../backend/novelty-goods-service/DOCKER.md`. The frontend workflow runs type-check and build on pull requests affecting this app.

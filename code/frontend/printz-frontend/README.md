# PrintZ frontend

SvelteKit, Svelte 5, TypeScript and Tailwind CSS 4.

## Getting started

Start the PrintZ service first (`code/backend/printz-service`, port 4003), then:

```bash
cp .env.example .env   # first time only
npm install
npm run dev
npm run check          # type-check
npm run build          # production build
```

## Pages

- `/`: warning banner, all orders (most urgent first) and the open issues
- `/orders/[id]`: products, status and pictures of one order

## Good to know

- Priority is not in the database. The rules are in `src/lib/priority.ts`:
  an open issue or due within 3 days is High, within 7 days Medium, otherwise Low.
  Shipped and delivered orders without an issue are Low.
- Pictures are read from `static/pictures/`, using the file name stored in the database.
- The status list in `src/lib/data.ts` must match the statuses in the backend seed.
- Clicking a status box on an order saves it with `PATCH /printz/orders/:id/status`.
  That route must be enabled in the backend. There is no login.

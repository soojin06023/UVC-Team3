# webshop-service

The webshop service of the control tower. It holds the Gifts4U customers, the product catalogue with stock, baskets and customer orders (`WEB-nnnn`) with their payment, invoice, personalisation and complaints. The customer-facing shop that uses it is in [`code/frontend/webshop`](../../frontend/webshop/).

The data model follows the Webshop ERD in the design document, plus a few columns the wireflow needs (`Product.originalPriceCents`, `collection`, `personalisable`; `CustomerOrder.deliveryCents`, `discountCents`, `discountCode`): `Customer`, `Address`, `Product`, `Basket`, `BasketItem`, `CustomerOrder`, `OrderLine`, `Personalisation`, `Payment`, `Invoice` and `Complaint`. The endpoints follow the webshop UCD, the level 0 DFD and the *Complete order* use case (5.4).

## Running it

```bash
cp .env.example .env
npm install            # also generates the Prisma client
npm run prisma:migrate
npm run prisma:seed    # loads the demo data (and resets it, see below)
npm run dev
```

The API runs on **http://localhost:4003**. With Docker Compose (from `code/backend`) it runs on the same port, and the demo data is reset on every start.

### Demo data and resetting it

`npm run prisma:seed` resets **all** webshop data, also accounts you registered yourself:

- 12 products, as in the wireflow: custom gifts (mug, photo frame, plush, T-shirt, cushion), discounted gifts with a fixed design (art print mug, chocolate box, giraffe plush) and the Christmas selection (mug, chocolates, teddy). `PLUSH-GIRAFFE` is sold out and `MUG-XMAS-RED` almost, to show WS-01.
- Two customers, password `supersecret1`: `customer@example.com` (private, B2C, with a custom mug and plush already in the basket) and `business@example.com` (business, B2B).
- Orders `WEB-1040` (completed), `WEB-1041` (shipped), `WEB-1042` (being printed, the example of the design document) and `WEB-1043` (just placed). New orders continue at `WEB-1044`.

## Rules

| Rule | Where |
| --- | --- |
| WS-01: a SKU can't be put in the basket or ordered above its available stock; stock drops on every order | `routes/basket.ts`, `routes/orders.ts` |
| WS-02: custom text max. 60 characters, image max. 2 MB (PNG, JPEG, WebP, GIF). Both configurable (`MAX_CUSTOM_TEXT`, `MAX_IMAGE_MB`). Text goes through a simple word filter that stands in for the *Content check* system | `domain/personalisation.ts` |
| WS-03: every order gets `WEB-nnnn`, and an invoice `INV-nnnn` | `domain/order.ts` |
| WS-04: sign-up as B2B (with company name) or B2C, with e-mail and phone | `domain/customer.ts` |
| Promised date = order date + 5 working days (CT-13) | `domain/order.ts` |
| Standard delivery €4,99; discount codes `WELCOME10` (10%) and `XMAS15` (15%) off the items | `domain/order.ts` (`priceOrder`) |
| Gifts with a fixed design (discounted gifts, Christmas selection) can't get a photo or text | `domain/personalisation.ts` |
| B2B orders get priority `B2B` and are listed first in the status feed (CT-14). Only B2B can pay on invoice | `domain/order.ts` |
| Customers only see their own basket and orders | `lib/auth.ts` (`requireCustomer`) |

## Order statuses

| Status | Shown to the customer as | Next step |
| --- | --- | --- |
| `PLACED` | Ordered | `PICKING` |
| `PICKING` | Being prepared (warehouse) | `PRINTING` |
| `PRINTING` | Being printed (PRINTZ) | `SHIPPED` |
| `SHIPPED` | On its way (DHL) | `DELIVERED` |
| `DELIVERED` | Delivered | `COMPLETED` |
| `COMPLETED` | Completed: the customer confirmed receipt | – |
| `CANCELLED` | Cancelled | – |

The customer can confirm receipt once the order is `SHIPPED` or `DELIVERED`, and send a complaint or return from `SHIPPED` on.

## API

Endpoints marked 🔒 need `Authorization: Bearer <token>` from register or login. Customers log in to the webshop itself (the ERD keeps the password hash on `Customer`); the token is signed with `TOKEN_SECRET`.

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/health` | `{ status: "ok" }` |
| `POST` | `/customers/register` | `{ accountType: B2B\|B2C, name, companyName?, email, phone, password }` → `{ token, customer }` |
| `POST` | `/customers/login` | `{ email, password }` → `{ token, customer }` |
| `GET` | `/customers/me` 🔒 | The logged-in customer with their addresses |
| `GET` | `/products?type=mug&collection=christmas&discounted=true&personalisable=true&q=teddy` | Catalogue with `availableQty` per SKU; every filter is optional |
| `GET` | `/products/:sku` | One product, the other products of its type and the personalisation limits |
| `GET` | `/discount-codes/:code` | `{ code, percent }`, or 404 for an unknown code |
| `GET` | `/basket` 🔒 | My basket: items, count, subtotal, delivery and total |
| `POST` | `/basket/items` 🔒 | `{ sku, quantity, customText?, imageUrl? }`. `imageUrl` is a `data:` URL. 409 when out of stock, 422 when the content check fails |
| `PATCH` | `/basket/items/:id` 🔒 | `{ quantity }` |
| `DELETE` | `/basket/items/:id` 🔒 | Remove an item |
| `POST` | `/orders` 🔒 | Checkout: `{ email, name?, phone, deliveryAddress, invoiceAddress?, paymentMethod: CARD\|PAYPAL\|APPLEPAY\|GOOGLEPAY\|IDEAL\|INVOICE, discountCode?, simulatePaymentFailure? }` → the new order. 402 when the payment fails (A1), 409 when stock ran out (A2) |
| `GET` | `/orders` 🔒 | My orders |
| `GET` | `/orders/:webOrderNo` 🔒 | One of my orders with lines, personalisation, payment, invoice and complaints |
| `POST` | `/orders/:webOrderNo/received` 🔒 | Confirm the order arrived → `COMPLETED` |
| `POST` | `/orders/:webOrderNo/complaints` 🔒 | `{ type: complaint\|return, message }` |
| `POST` | `/orders/:webOrderNo/status` | For other services and the demo: `{ status }` |
| `POST` | `/orders/:webOrderNo/advance` | For the demo: next step of the normal flow |
| `GET` | `/orders/:webOrderNo/transport-request` | For DHL: sender (PRINTZ), receiver (customer and address), `sourceOrderNo`, lines, parcel size and weight, priority and ETA, in the shape of the DHL `Party`/`Shipment` model |
| `GET` | `/status-feed?since=<ISO time>` | For the control tower: orders changed after `since` (order no., B2B/B2C, product types, dates, status, customer contact), new complaints and returns, the number of open complaints and `serverTime` (pass it as `since` next time) |

Errors are JSON: `{ "error": "..." }` with 400 (invalid input), 401 (not logged in), 402 (payment failed), 404 (unknown or not yours), 409 (not allowed now, or not enough stock), 413 (upload too large) or 422 (content check failed).

The status, advance and transport-request endpoints have no login: they are meant for the other services behind the API gateway.

## Not done yet

- **Stock comes from the warehouse.** In the ERD, `available_qty` belongs to the Warehouse service. Until that service exists, the webshop keeps its own copy in `Product.availableQty`.
- **Sending the order on.** Use case step 6 sends the new order to the warehouse. The control tower already gets it from `/status-feed`; the call to the warehouse is added when the warehouse service exists.
- **Gateway route.** `/webshop` in `api-gateway-service` (issue #96).

## Tests

```bash
npm test           # unit tests (Vitest): order rules, content check, sign-up, tokens, transport request
npm run test:api   # smoke test against a running, seeded server (places an order and changes WEB-1041; reseed after)
```

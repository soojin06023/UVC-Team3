# Gifts4U webshop (frontend)

The customer-facing webshop of Gifts4U, built with SvelteKit (as in the component diagram of the design document). Customers browse products with their available stock, personalise them with text or a photo, fill a basket, check out and follow their order. All data comes from [`webshop-service`](../../backend/webshop-service/).

The look and the screens follow the team's wireflow: a soft pink page with white cards, deep raspberry buttons, italic serif headings and the **g4u** header with search, account, basket and menu. It also follows the webshop use cases (UCD), the *Complete order* use case (design document 5.4) and requirements WS-01 to WS-04.

## Running it

Start the backend first (see [webshop-service/README.md](../../backend/webshop-service/README.md)), then:

```bash
cp .env.example .env   # VITE_WEBSHOP_API_URL, default http://localhost:4003
npm install
npm run dev
```

Open **http://localhost:5173**. Log in with a demo account (password `supersecret1`):

| E-mail | Account |
| --- | --- |
| `customer@example.com` | Private (B2C), with one product already in the basket |
| `business@example.com` | Business (B2B), can pay on invoice |

## Pages

| Wireflow screen | Path | What the customer does there |
| --- | --- | --- |
| Home | `/` | An editorial take on the Figma prototype: a big split hero (the welcome question with *Make yours now* and *Browse all gifts*, next to the woman on a pink panel with the photo collage and a turning *made personal* badge), a scrolling gift ticker, *Shop by category* with the four round categories, *Gifts for every moment* with the Christmas, couple, chocolates and pet pillow tiles, and a *Your photos* block. Its images are in `static/home/`, each used once |
| Custom gifts | `/custom` | Gifts that take your own photo or text |
| Discounted gifts | `/discounts` | Gifts with a lower price and a fixed design; sold-out gifts are greyed out (WS-01) |
| Christmas selection | `/christmas` | The festive gifts |
| Search / all gifts | `/shop?q=teddy`, `/shop?type=mug` | The search box in the header, and every gift by type |
| Product | `/shop/:sku` | Custom gifts: *Upload your photo*, a text of max. 60 characters with a live preview (WS-02). Fixed designs: *Find your favorite mug* with the original price and % off. Both: quantity, *Add to basket* and *Choose your mug* (the other products of that type, by SKU, issue #57) |
| Choose your photo | `/shop/:sku/photo` | 1 Choose photo, 2 Adjust (zoom in), 3 Preview, then *Use image*. The photo is cropped and shrunk in the browser, so it stays under 2 MB |
| Basket | `/basket` | Quantities, remove, order summary with standard delivery, *Continue to checkout* |
| Checkout | `/checkout` | Fast checkout (PayPal, Apple Pay, Google Pay), 01 your details, 02 delivery address, your order with a discount code, 03 payment (card, iDEAL, or invoice for business accounts). A demo checkbox makes the payment fail (alternative path A1); stock problems send you back to the basket (A2) |
| Thank you / receipt | `/orders/:webOrderNo?new=1` | *Thank you for your order!*, the receipt with `WEB-nnnn` (WS-03), payment and delivery, order progress, *Download receipt*. Later: *I received my order* and a complaint or return form |
| My orders | `/orders` | All orders of the logged-in customer (account icon) |
| Log in / sign up | `/login`, `/register` | Sign-up asks for business (B2B) or private (B2C), e-mail and phone (WS-04) |

Discount codes for the demo: `WELCOME10` (10% off) and `XMAS15` (15% off). Card details are only checked in the browser (try `4242 4242 4242 4242`) and never sent: there's no payment provider in the demo.

The images in `static/home/` are WebP versions of the team's photos, resized for the web (each under 160 KB). Each image is used only once; the Christmas page header uses the woman in the Christmas hat.

Products are drawn as simple pictures with the customer's text or photo on them (`src/lib/components/ProductArt.svelte`), because there are no product photos yet. Prices are in euros, as Gifts4U is in the Netherlands (the wireflow shows dollars).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload on port 5173 |
| `npm run build` | Static build in `build/` (single-page app, every route falls back to `index.html`) |
| `npm run preview` | Serves the build |
| `npm run type-check` | `svelte-check` on all Svelte and TypeScript files |
| `npm test` | Unit tests (Vitest) for the formatting, catalogue and card checks |

## Moving an order along in the demo

The steps after *Ordered* are set by the other services (warehouse, PRINTZ, DHL). Until they call the webshop, move an order yourself:

```bash
curl -X POST http://localhost:4003/orders/WEB-1044/advance
```

Then reload the order page. Once it is *On its way* or *Delivered*, the customer can confirm receipt or send a complaint or return.

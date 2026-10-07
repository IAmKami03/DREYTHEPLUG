# Dreytheplug

Online store for Dreytheplug gadgets: phones, laptops, tablets, accessories, audio/wearables and gaming.

> Full setup, environment and deployment guide (Vercel, Render, MongoDB Atlas) is written in Phase 6.
> This is the short version for local development.

## Stack

| Part              | Tech                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| `apps/web`        | React 19, React Router 7 framework mode (SSR, Vercel preset), Tailwind CSS 4, TanStack Query, Zustand |
| `apps/api`        | Node, Express 5, Mongoose 9, Zod, JWT cookies, Brevo email, Cloudinary                                |
| `packages/shared` | Shared Zod schemas, TypeScript types, enums, `formatMoney` and brand colours                          |

## Requirements

- Node.js 22.12+ (Node 24 LTS recommended, see `.nvmrc`)
- A MongoDB database: a local `mongod`, or a free MongoDB Atlas cluster

## Run locally

```bash
npm install
cp apps/api/.env.example apps/api/.env   # then fill in MONGO_URI and the two JWT secrets
cp apps/web/.env.example apps/web/.env
npm run dev                              # API on :4000, storefront on :5173
```

The storefront calls the API at `/api`, which Vite proxies to `API_PROXY_TARGET` in development
(and a Vercel rewrite forwards to Render in production). Keeping the API on the same origin is
what lets the httpOnly `SameSite=Lax` auth cookies work, including during server rendering.

Load the sample catalogue, delivery zones and a WELCOME10 coupon (**replaces** existing catalogue data):

```bash
npm run seed -w @dtp/api
```

Create the first admin account, then sign in and open `/admin`:

```bash
ADMIN_PASSWORD='choose-a-strong-one' npm run create-admin -w @dtp/api -- --email you@example.com --name "Your Name"
```

### Local database

Placing orders uses MongoDB **transactions** (so stock can never be oversold), which need a replica
set. A free MongoDB Atlas cluster works out of the box. For a local `mongod`, start it as a
single-node replica set once:

```bash
mongod --replSet rs0 --dbpath ./data
```

```bash
mongosh --eval "rs.initiate()"
```

### Catalogue notes

- **Images** upload straight from the browser to Cloudinary with a signature from the API, so
  files never pass through the Render server. Without `CLOUDINARY_*` keys you can still add
  images by pasting an https link. Sample products have no photos; the store shows a neutral
  placeholder until you add them.
- **Search** uses MongoDB's text index by default (`SEARCH_MODE=text`). On Atlas, create the
  search index with `npm run search:index -w @dtp/api` (or paste
  `apps/api/src/modules/catalog/atlas-search-index.json` into the Atlas UI), then set
  `SEARCH_MODE=atlas` for typo-tolerant, as-you-type results.
- **CSV import** lives at `/admin/products/import`, with a downloadable template. It always
  checks the file first and shows problems by row before anything is saved.

## Scripts

| Command                | What it does                                                               |
| ---------------------- | -------------------------------------------------------------------------- |
| `npm run dev`          | API and web together, with reload                                          |
| `npm run lint`         | ESLint across the repo                                                     |
| `npm run format`       | Prettier (Tailwind classes sorted)                                         |
| `npm run typecheck`    | TypeScript strict mode in every workspace                                  |
| `npm test`             | Vitest in every workspace                                                  |
| `npm run build`        | Production builds of the API (tsup) and web (React Router)                 |
| `npm run test:e2e`     | Playwright: browse → cart → bank-transfer checkout → admin confirms → paid |
| `npm run brand:assets` | Regenerate logo, favicon and app-icon files from `assets/images`           |

### API tests and MongoDB

API tests run against an in-memory MongoDB replica set (`mongodb-memory-server`). Its binary is
downloaded on the first test run (about 780 MB on Windows, much smaller on Linux CI) and cached in
`~/.cache/mongodb-binaries`. To use an existing replica set instead, set `MONGO_TEST_URI`.

## Branding

Logo files live in `assets/images/`. `npm run brand:assets` only crops their white margin and
resizes them into `apps/web/public/brand/`; the artwork is never redrawn. Colours and fonts are
Tailwind tokens in `apps/web/app/app.css` (mirrored in `packages/shared/src/brand.ts` for emails
and PDFs).

### Orders and payments

- **Bank transfer** is the live payment method. Bank details, the payment window (default 24 h),
  free-delivery threshold, pickup and order-alert emails are edited at `/admin/settings`
  (admins only). Every change to the bank details emails all admins as a security alert.
- Unpaid transfers are cancelled and their stock released when their window passes. This runs
  whenever an order is read, and every 15 minutes via `.github/workflows/expire-orders.yml`,
  which calls `POST /api/v1/jobs/expire-orders` with the `JOBS_SECRET` header. Add the
  `API_BASE_URL` and `JOBS_SECRET` repository secrets to switch it on.
- Receipts are PDFs generated on demand; preview the design with
  `npm run receipt:preview -w @dtp/api -- receipt.pdf`.
- Without `BREVO_API_KEY`, emails are written to the API log instead of being sent.

### Order management and accounts

- **Roles:** staff confirm payments, fulfil orders and add internal notes. Only admins can change
  settings, record refunds and change roles (at `/admin/customers`).
- **Fulfilment:** paid orders go processing → shipped (courier + optional tracking) → delivered,
  or processing → ready for pickup → collected. The customer is emailed at each step.
- **Refunds** are full refunds recorded after you send the money back from your bank; you choose
  whether the items go back into stock. Card refunds arrive with Paystack.
- **Customers** lists everyone with an account or an order, matched by email. Guest orders are not
  attached to an account created later with the same email, because emails aren't verified.
- **Sales overview** (`/admin`) uses `STORE_TIMEZONE` (default `Africa/Lagos`) for daily figures.
- **Customer accounts** (`/account`): order history with receipts, saved addresses (filled in at
  checkout), wishlist, profile and password. Guests can check progress at `/track-order` with the
  reference and email; that view shows no address or contact details.

### Paystack (card, bank and USSD payments)

Paystack is off until you switch it on. Customers are sent to Paystack's hosted page, so card
details never touch our servers.

1. In the Paystack dashboard, copy the **test** secret key (`sk_test_…`) into `apps/api/.env` as
   `PAYSTACK_SECRET_KEY`, and set `PAYSTACK_ENABLED=true`.
2. Set the webhook URL (Settings → API Keys & Webhooks) to
   `https://<your-api-domain>/api/v1/payments/paystack/webhook`. Paystack can't reach
   `localhost`; to try it locally, expose the API with a tunnel (e.g. `cloudflared` or `ngrok`).
3. Tick "Card, bank or USSD (Paystack)" at `/admin/settings`. The settings page shows
   **Test mode** or **Live**.
4. To go live, swap in the `sk_live_…` key and update the webhook URL for live mode.

How it stays safe:

- An order is marked paid only when Paystack says so: a webhook with a valid
  `x-paystack-signature` (HMAC-SHA512) that is then re-checked with Paystack's verify API and
  must match the order total and currency exactly. The return from Paystack's page never marks
  anything paid.
- Redelivered webhooks are recognised and skipped, and overlapping ones send one receipt.
- Unpaid card orders release their stock after `PAYSTACK_PAYMENT_WINDOW_MINUTES` (default 60).
  Before cancelling one, the expiry job asks Paystack whether it was actually paid, in case a
  webhook was missed.
- Payments that arrive late, twice, for a cancelled order or for the wrong amount are never
  silently accepted or lost: staff get an email and a note on the order.
- Admins refund card orders from the order page; Paystack sends the money back and its refund
  webhooks update the order.

Automated tests and `npm run test:e2e` use a local fake Paystack (`apps/api/src/dev/fake-paystack.ts`),
so they need no keys.

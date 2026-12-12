# Dreytheplug

Online store for Dreytheplug gadgets: phones, laptops, tablets, accessories, audio/wearables and
gaming. Customers pay by bank transfer, or by card, bank or USSD through Paystack, and get a PDF
receipt by email.

- [Stack](#stack)
- [Quick look (no setup)](#quick-look-no-setup)
- [Run it locally](#run-it-locally)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [How the store works](#how-the-store-works)
- [Deploying](#deploying) (MongoDB Atlas → Render → Vercel)
- [Go-live checklist](#go-live-checklist)
- [Troubleshooting](#troubleshooting)

## Stack

| Part              | Tech                                                                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`        | React 19, React Router 7 framework mode (server-rendered for SEO, deployed with Vercel's preset), Tailwind CSS 4, TanStack Query, Zustand |
| `apps/api`        | Node 22+, Express 5, Mongoose 9, Zod, JWT cookies, PDFKit receipts, Brevo email, Cloudinary, Paystack                                     |
| `packages/shared` | Zod schemas, TypeScript types, enums, `formatMoney`, brand colours. `@dtp/shared/core` is the Zod-free part for the browser               |

Hosting: storefront on **Vercel**, API on **Render**, database on **MongoDB Atlas**. The browser only
ever talks to the storefront's own domain: Vercel forwards `/api/*` to Render, which keeps the
httpOnly auth cookies first-party.

## Quick look (no setup)

```bash
npm install
npm run demo
```

Open <http://localhost:5173>. This runs everything against an in-memory database loaded with
sample products, delivery zones and the `WELCOME10` coupon, plus a fake Paystack (nothing is
charged). The admin dashboard is at `/admin`; sign in with `e2e.admin@dreytheplug.test` /
`E2eAdminPass1`. Nothing is saved: data resets every time you start it.

## Run it locally

You need **Node.js 22.12+** (24 LTS recommended, see `.nvmrc`) and a MongoDB that supports
transactions (a replica set). A free Atlas cluster works as-is; for a local `mongod`, see
[Local database](#local-database).

```bash
npm install
cp apps/api/.env.example apps/api/.env   # set MONGO_URI and the two JWT secrets
cp apps/web/.env.example apps/web/.env
npm run seed -w @dtp/api                 # sample catalogue, delivery zones, WELCOME10 coupon
npm run dev                              # API on :4000, storefront on :5173
```

Generate each secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Create the first admin, then sign in and open <http://localhost:5173/admin>:

```bash
ADMIN_PASSWORD='choose-a-strong-one' npm run create-admin -w @dtp/api -- --email you@example.com --name "Your Name"
```

`npm run seed` **replaces** the catalogue (products, categories, brands, delivery zones and the
sample coupon). Never run it against the production database once real products are in.

Without keys, the optional services degrade gracefully:

| Missing               | What happens                                                                         |
| --------------------- | ------------------------------------------------------------------------------------ |
| `BREVO_API_KEY`       | Emails are written to the API log instead of being sent                              |
| `CLOUDINARY_*`        | Product images can be added by https link; customers send transfer proof on WhatsApp |
| `PAYSTACK_*`          | Only bank transfer is offered                                                        |
| `VITE_GA4_ID` / Pixel | No analytics and no cookie banner                                                    |

### Local database

Placing orders uses MongoDB transactions (so stock is never oversold), which need a replica set.
For a local `mongod`, start it as a single-node replica set once:

```bash
mongod --replSet rs0 --dbpath ./data
```

```bash
mongosh --eval "rs.initiate()"
```

### Scripts

| Command                                              | What it does                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| `npm run demo`                                       | Everything with sample data, no setup (see [Quick look](#quick-look-no-setup)) |
| `npm run dev`                                        | API and storefront together, with reload                                       |
| `npm run build`                                      | Production builds of the API (tsup) and the storefront                         |
| `npm run lint`                                       | ESLint                                                                         |
| `npm run format`                                     | Prettier (Tailwind classes sorted)                                             |
| `npm run typecheck`                                  | TypeScript strict mode everywhere                                              |
| `npm test`                                           | Unit and integration tests (Vitest)                                            |
| `npm run test:e2e`                                   | Playwright end-to-end and accessibility tests                                  |
| `npm run perf`                                       | Lighthouse against a running site (see [Performance](#performance))            |
| `npm run seed -w @dtp/api`                           | Load the sample catalogue (**replaces** catalogue data)                        |
| `npm run create-admin -w @dtp/api`                   | Create or promote an admin account                                             |
| `npm run search:index -w @dtp/api`                   | Create the Atlas Search index                                                  |
| `npm run receipt:preview -w @dtp/api -- receipt.pdf` | Render a sample PDF receipt                                                    |
| `npm run brand:assets`                               | Regenerate logo, favicon and app icons from `assets/images`                    |

## Environment variables

Each app has a `.env.example` with every variable and a comment. `.env` files are git-ignored;
never commit them. The important ones:

### API (`apps/api/.env`, and Render)

| Variable                                                           | Required   | Notes                                                                                                   |
| ------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                         | yes        | `production` on Render                                                                                  |
| `MONGO_URI`                                                        | yes        | Atlas connection string, including the database name                                                    |
| `CLIENT_URL`                                                       | yes        | Storefront URL(s), comma-separated. Used for CORS, the Origin check and links in emails (the first one) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                          | yes        | 32+ random characters each                                                                              |
| `PROXY_SECRET`                                                     | production | 24+ random characters, **same value on Vercel**. Lets the API rate-limit per visitor behind Vercel      |
| `JOBS_SECRET`                                                      | yes        | 24+ characters; authenticates the order-expiry job                                                      |
| `TRUST_PROXY`                                                      |            | `1` on Render                                                                                           |
| `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET`                 |            | Product images and private transfer proofs                                                              |
| `BREVO_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`           |            | Transactional email; the sender must be verified in Brevo                                               |
| `SEARCH_MODE`                                                      |            | `atlas` once the search index exists, else `text`                                                       |
| `PAYSTACK_ENABLED`, `PAYSTACK_SECRET_KEY`                          |            | Card payments; see [Paystack](#paystack)                                                                |
| `PAYSTACK_PAYMENT_WINDOW_MINUTES`                                  |            | Default 60                                                                                              |
| `CURRENCY`, `CURRENCY_LOCALE`, `STORE_TIMEZONE`                    |            | Default `NGN`, `en-NG`, `Africa/Lagos`                                                                  |
| `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `CHECKOUT_RATE_LIMIT_MAX` |            | Requests per 15 minutes per visitor                                                                     |

### Storefront (`apps/web/.env`, and Vercel)

| Variable                                  | Required   | Notes                                                                                              |
| ----------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `API_URL`                                 | yes        | The Render API URL. Used at build time for the `/api` rewrite and at run time for server rendering |
| `PROXY_SECRET`                            | production | Same value as on the API                                                                           |
| `VITE_SITE_URL`                           | yes        | Public storefront URL (canonical links, sitemap, Open Graph)                                       |
| `VITE_BUSINESS_*`, `VITE_WHATSAPP_NUMBER` | yes        | Contact details in the footer, contact page and WhatsApp button                                    |
| `VITE_INSTAGRAM_URL` etc.                 |            | Social links; empty hides the icon                                                                 |
| `VITE_GA4_ID`, `VITE_META_PIXEL_ID`       |            | Analytics, loaded only after the visitor accepts cookies                                           |
| `VITE_CURRENCY`, `VITE_CURRENCY_LOCALE`   |            | Must match the API                                                                                 |
| `API_PROXY_TARGET`                        | dev only   | Where the dev server proxies `/api`                                                                |

`VITE_*` values are public: they're built into the browser code. Never put a secret in one.

Business details live in two places: the `VITE_BUSINESS_*` variables (storefront footer, contact
page) and the admin **Settings** page (emails, receipts, bank details). Keep them in step.

## Testing

```bash
npm test             # ~230 unit and integration tests
npm run test:e2e     # end-to-end + accessibility, on a phone-sized Chrome
```

- **API tests** run against an in-memory MongoDB replica set (`mongodb-memory-server`). Its binary
  downloads on the first run (about 780 MB on Windows, less on Linux) and is cached in
  `~/.cache/mongodb-binaries`. Set `MONGO_TEST_URI` to use your own replica set instead.
- **End-to-end tests** start a throwaway stack: an in-memory database with sample data, a fake
  Paystack, the API on :4100 and the storefront on :5174. They cover bank-transfer checkout →
  admin confirms → shipped → guest tracking, card payment through Paystack, customer accounts,
  and an **axe-core WCAG 2.2 AA scan** of the storefront, account and admin pages.
- **CI** (`.github/workflows/ci.yml`) runs lint, formatting, type-check, tests, builds and the
  end-to-end suite on every push and pull request.

### Performance

Lighthouse (mobile, simulated slow 4G) against the production build with sample data:

```bash
npm run build -w @dtp/web
E2E_API_PORT=4100 E2E_WEB_PORT=5175 npm run e2e:api -w @dtp/api   # terminal 1: API with sample data
API_URL=http://localhost:4100 PORT=5175 npm run perf:serve         # terminal 2: serves the build
npm run perf -- http://localhost:5175 / /category/phones /product/samsung-galaxy-a55-5g
```

Reports land in `test-results/lighthouse/`. Local numbers vary a lot with the machine's load;
after deploying, check the real site with [PageSpeed Insights](https://pagespeed.web.dev/).

What keeps it fast: server rendering with CDN caching of catalogue pages, CSS inlined into each
page (no render-blocking stylesheet), self-hosted fonts (Latin subset only, no third-party
requests), the validation library only on pages with forms, Cloudinary `f_auto,q_auto` images in
responsive sizes with lazy loading below the fold, and long-lived caching for build assets.

## How the store works

### Orders and stock

- Placing an order reserves stock with an atomic conditional update inside a transaction, so two
  customers can never buy the last unit. Each order gets a reference like `DTP-24A7K9`.
- Unpaid orders are cancelled and their stock released when their payment window passes (24 h
  for bank transfer by default, 60 min for card). This happens whenever an order is read, and every
  15 minutes via a scheduled job (see [Scheduled order expiry](#7-scheduled-order-expiry)).

### Bank transfer

The order page and the "order received" email show the bank details, amount and reference. The
customer uploads proof (stored privately on Cloudinary) or sends it on WhatsApp; staff confirm the
payment at `/admin/orders`. Every change to the bank details in Settings emails all admins.

### Paystack

Paystack is off until `PAYSTACK_ENABLED=true` and a secret key are set, **and** it's ticked in
**Settings**. Customers pay on Paystack's hosted page, so card details never touch our servers.

- An order is marked paid only when Paystack confirms it: a webhook with a valid
  `x-paystack-signature` (HMAC-SHA512), re-checked with Paystack's verify API, with an exact
  amount and currency match. Coming back from Paystack's page never marks anything paid.
- Redelivered webhooks are skipped; overlapping ones send one receipt.
- Before the expiry job cancels a card order, it asks Paystack whether it was actually paid (in
  case a webhook was missed).
- Late, duplicate, wrong-amount and after-cancellation payments are never silently accepted or
  lost: staff get an email and a note on the order.
- Admins refund card orders from the order page; Paystack's refund webhooks update the order.

### Receipts and email

When an order is paid, a PDF receipt (`RCP-2026-000123`) is generated and emailed through Brevo;
customers can download it again from their order. All emails share one branded layout. Staff get
alerts for new orders and uploaded proofs (recipients set in Settings).

### Accounts, roles and admin

- Customers: order history with receipts, saved addresses, wishlist, profile and password. Guests
  track orders at `/track-order` with reference + email (no personal details shown).
- **Staff** confirm payments, fulfil orders (shipped with tracking → delivered, or ready for
  pickup → collected) and add internal notes. **Admins** can also change settings, record
  refunds and change roles (`/admin/customers`).

### Security

Helmet headers, CORS and an Origin check locked to the storefront, httpOnly `SameSite=Lax`
cookies with refresh-token rotation and reuse detection, per-visitor rate limits (stricter on
sign-in and checkout), Zod validation on every request, NoSQL-injection-safe queries, role checks
re-read from the database on every admin request, upload type/size checks by file contents, and
error responses without stack traces in production.

### Analytics and privacy

GA4 and the Meta Pixel load only after the visitor accepts cookies (Nigeria Data Protection Act
2023); "Cookie settings" in the footer changes the choice. Events: page views, view item, add to
cart, begin checkout and purchase (once per paid order).

### Content

About, Contact, FAQ and the five policy pages (shipping, returns, warranty, privacy, terms) are
written in `apps/web/app/lib/content.ts`. They are sensible drafts for a Nigerian gadget store:
**have them reviewed, especially privacy and terms, before launch.**

## Deploying

Deploy in this order: database, then API, then storefront. Use the **Frankfurt** region on all
three: it's the closest to Nigeria that all three offer, and keeps them next to each other.

### 1. MongoDB Atlas

1. Create a cluster (the free M0 tier is fine to start) on AWS **Frankfurt (eu-central-1)**.
2. **Database Access:** add a user with a long generated password and the "Read and write to any
   database" role.
3. **Network Access:** add `0.0.0.0/0` (Render's free plan has no fixed outbound IPs). The
   strong password is what protects it; Render's paid plans offer static IPs if you want to
   narrow this later.
4. **Connect → Drivers:** copy the connection string and add the database name, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/dreytheplug?retryWrites=true&w=majority`.
   Atlas clusters are replica sets, so transactions work.

### 2. Brevo and Cloudinary

- **Brevo:** verify your sending domain (or at least the sender address) under **Senders &
  domains**, then create an API key (SMTP & API → API keys).
- **Cloudinary:** copy the cloud name, API key and API secret from the dashboard.

### 3. API on Render

1. Push the repo to GitHub.
2. In Render: **New → Blueprint**, pick the repo. Render reads `render.yaml` and creates the API
   (`dreytheplug-api`).
3. Fill in the values it asks for: `MONGO_URI`, `CLIENT_URL` (your storefront URL, e.g.
   `https://dreytheplug.com`; you can use the `*.vercel.app` URL first and change it later), the
   Cloudinary and Brevo keys and `EMAIL_FROM_ADDRESS`. Leave `PAYSTACK_SECRET_KEY` empty for now.
   The JWT secrets, `JOBS_SECRET` and `PROXY_SECRET` are generated for you.
4. When the deploy finishes, open `https://<api>.onrender.com/health`: it should say
   `{"status":"ok","db":true}`.
5. Open the API's **Environment** tab and copy `PROXY_SECRET`; Vercel needs the same value.
6. Create your admin from your own computer, pointed at the Atlas database (Render's free plan
   has no Shell). In `apps/api/.env`, temporarily set `MONGO_URI` to the Atlas string, then:

   ```bash
   ADMIN_PASSWORD='choose-a-strong-one' npm run create-admin -w @dtp/api -- --email you@example.com --name "Your Name"
   ```

   Put your local `MONGO_URI` back afterwards, so local seeding can never touch production.

7. Optional, recommended: Atlas Search for typo-tolerant search. The same way, run
   `npm run search:index -w @dtp/api` (or paste
   `apps/api/src/modules/catalog/atlas-search-index.json` into Atlas → Search), then set
   `SEARCH_MODE=atlas` on Render.

The free Render plan sleeps after 15 minutes without traffic, and the first request then takes
about a minute. The 15-minute expiry job keeps it mostly awake; for a live shop, the **Starter**
plan stays awake and is worth it.

### 4. Storefront on Vercel

1. **Add New → Project**, import the repo, and set **Root Directory** to `apps/web`. Vercel
   detects React Router; the install and build commands from `package.json` are right as they are.
2. Add environment variables (Production, and Preview if you use it):
   `API_URL` (the Render URL), `PROXY_SECRET` (copied from Render), `VITE_SITE_URL`, the
   `VITE_BUSINESS_*` details, `VITE_WHATSAPP_NUMBER`, social links and, optionally, analytics IDs.
3. Deploy. `apps/web/vercel.ts` forwards `/api/*` to Render with the proxy secret, caches build
   assets for a year, and runs server rendering in Frankfurt (`fra1`).
4. Check it: open the site, then `https://<site>/api/v1/catalog/categories` should return JSON.

### 5. Custom domain

1. Vercel → Project → **Domains**: add `dreytheplug.com` (and `www`) and set the DNS records it
   shows at your registrar.
2. Update `VITE_SITE_URL` on Vercel and `CLIENT_URL` on Render to the new domain, then redeploy
   both (VITE values are baked in at build time).
3. In Google Search Console, add the domain and submit `https://dreytheplug.com/sitemap.xml`.

### 6. Paystack

1. Paystack dashboard → **Settings → API Keys & Webhooks**: copy the **test** secret key into
   `PAYSTACK_SECRET_KEY` on Render and set `PAYSTACK_ENABLED=true`.
2. Set the webhook URL to `https://<api>.onrender.com/api/v1/payments/paystack/webhook`. Webhooks
   go straight to Render, not through the storefront.
3. Tick "Card, bank or USSD (Paystack)" in **Settings**; it shows **Test mode**. Pay with one of
   Paystack's test cards and check the order turns paid and the receipt arrives.
4. To go live: swap in the `sk_live_` key, set the live webhook URL in the dashboard, and confirm
   Settings shows **Live**.

### 7. Scheduled order expiry

Unpaid orders past their window are cancelled by calling `POST /api/v1/jobs/expire-orders` with
the `x-jobs-secret` header every 15 minutes. The **GitHub Actions** workflow
(`.github/workflows/expire-orders.yml`) does this: add the repository secrets `API_BASE_URL` (the
API's URL, e.g. `https://dreytheplug-api.onrender.com`) and `JOBS_SECRET` (copied from the API's
**Environment** tab on Render). Until both are set, the workflow skips without failing.

GitHub may delay scheduled runs at busy times, and pauses them in a public repository after 60
days without commits (re-enable it on the **Actions** tab).

Orders are also expired whenever they're read, so a missed run is harmless.

### 8. Store settings

Sign in at `/admin/settings` and set the real bank account(s), business details, payment window,
free-delivery threshold, pickup details and order-alert emails. Add your delivery zones and fees
at `/admin/delivery-zones`.

## Go-live checklist

- [ ] Real bank details, business details and order-alert emails in Settings
- [ ] `VITE_BUSINESS_*` and `VITE_WHATSAPP_NUMBER` on Vercel match Settings
- [ ] Delivery zones and fees set; sample products replaced with real ones (and photos)
- [ ] Policy pages reviewed (`apps/web/app/lib/content.ts`), especially privacy and terms
- [ ] Brevo sender domain verified; a test order's emails arrive and aren't in spam
- [ ] Cloudinary keys set; a transfer proof uploads and staff can view it
- [ ] `PROXY_SECRET` identical on Render and Vercel; `CLIENT_URL` and `VITE_SITE_URL` use the real domain
- [ ] Expiry job running (`API_BASE_URL` and `JOBS_SECRET` set as GitHub Actions secrets)
- [ ] Paystack: live key, live webhook URL, Settings shows **Live** (if offering card payments)
- [ ] Atlas: automated backups on (paid tiers) or a regular `mongodump`
- [ ] Render plan that doesn't sleep, for a live shop
- [ ] Sitemap submitted in Google Search Console; PageSpeed Insights checked on mobile
- [ ] Staff accounts created with the right roles; only trusted people are admins

## Troubleshooting

| Symptom                                              | Likely cause                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------- |
| "Our store is waking up" on the first visit          | The free Render plan was asleep; it's back in about a minute                    |
| Sign-in works, then you're signed out                | `CLIENT_URL` on Render doesn't match the storefront URL exactly                 |
| `403 Request origin not allowed`                     | Same: add the domain to `CLIENT_URL` (comma-separated)                          |
| Everyone gets "Too many requests" together           | `PROXY_SECRET` differs between Vercel and Render                                |
| API won't start: "Invalid environment configuration" | The log lists the missing or invalid variables                                  |
| Placing an order fails with a transaction error      | MongoDB isn't a replica set (see [Local database](#local-database))             |
| Emails don't arrive                                  | `BREVO_API_KEY` missing (they're logged instead), or the sender isn't verified  |
| Card payments stay "awaiting payment"                | Webhook URL wrong in Paystack, or a different secret key than the one on Render |

## Branding

Logo files live in `assets/images/`. `npm run brand:assets` only crops their white margin and
resizes them into `apps/web/public/brand/`; the artwork is never redrawn. Colours and fonts are
Tailwind tokens in `apps/web/app/app.css` (mirrored in `packages/shared/src/brand.ts` for emails
and PDFs). Fonts are Inter and Russo One, self-hosted under the SIL Open Font License.

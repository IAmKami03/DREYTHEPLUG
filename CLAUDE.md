# Project: Dreytheplug — e-commerce gadget store

You are building a production-ready online store for Dreytheplug, a gadget seller (phones, laptops, tablets, accessories, audio/wearables, gaming). Read this whole brief, then follow the "How to work" section before writing any code.

## How to work
1. First, propose a plan: folder structure, data models, API routes, page list, and the order you'll build things in. List any questions or assumptions. Wait for my approval before coding.
2. Build in the phases below. At the end of each phase, stop, summarise what's done, tell me how to run it, and wait for my go-ahead.
3. Commit after each meaningful step with clear messages.
4. Never hard-code secrets. Use `.env` files, provide `.env.example` for every app, and keep `.env` in `.gitignore`.
5. Write tests as you go (see Testing). Don't move to the next phase with failing tests.

## Skills, research and comparison
- Check which skills are available in this environment before starting each phase, and use the relevant ones whenever they apply (e.g. frontend/UI design skills for pages and components, PDF skills for receipts, testing skills for test suites). Tell me which skills you're using and why.
- Always research before deciding. For every significant choice (libraries, SSR/prerendering approach, font, PDF tool, auth setup, folder structure), check the current official docs and latest stable versions rather than relying on memory.
- Compare at least two options for each such decision in a short table (pros, cons, cost, fit for this project), give your recommendation, and wait for my approval on major ones.
- If something in this brief is outdated or a better option exists, say so with your reasoning instead of silently following the brief.

## Tech stack (MERN + TypeScript, strict mode everywhere)
- Monorepo with npm workspaces: `apps/web` (storefront + admin), `apps/api`, `packages/shared` (shared TypeScript types and Zod schemas)
- Frontend: React + TypeScript + Vite, Tailwind CSS, React Router, TanStack Query for server data, Zustand for cart/UI state
- SEO: product and category pages must be indexable by Google. A plain SPA isn't enough — propose a prerendering or SSR approach in your plan (e.g. React Router framework mode) that deploys on Vercel
- Admin dashboard: protected routes inside `apps/web` (role-based), unless you recommend a separate app
- Backend: Node.js + Express + TypeScript, REST API, Zod validation on every request
- Database: MongoDB Atlas with Mongoose
- Auth: JWT access + refresh tokens in httpOnly, secure, sameSite cookies; bcrypt password hashing; roles: customer, staff, admin
- Images: Cloudinary (product images and transfer-proof uploads)
- Email: Brevo transactional API
- PDF receipts: PDFKit (or similar) on the API
- Search: MongoDB Atlas Search, with a fallback text index for local dev
- Hosting: frontend on Vercel, API on Render, DB on MongoDB Atlas. The Render free tier sleeps when idle, so don't rely on in-process timers alone for scheduled jobs
- Currency configurable via env (default NGN), formatted everywhere through one helper

## Branding (from the logo)
- Primary deep blue `#005ABF` (buttons, links, prices, header; the only blue that takes white text)
- Secondary bright blue `#117EDD` (hover, icons, active filters)
- Accent sky blue `#27A2F0` (badges, highlights; never text on white)
- Text near-black `#111111`, background `#FFFFFF`, surface ice blue `#EEF5FD`
- Brand gradient `#005ABF → #27A2F0`, bottom-left to top-right, for hero banners, sale tags and the checkout button
- Headings: a rounded, squared tech-style display font (suggest a Google Font), used sparingly. Body: Inter
- Style: clean, mostly white, large product images, mobile-first, fast (<3 s on mobile data), WCAG AA contrast
- Put all colours and fonts in the Tailwind theme as tokens; no stray hex values in components
- Logo files are in the `assets/images/` folder (`assets/images/logo.*` and `assets/images/logo-with-text.*`). Use these files for the header, favicon, emails and PDF receipts. Never redraw, recreate or approximate the Dreytheplug logo in code or SVG. If a format or variant you need is missing (e.g. a white version for blue backgrounds), tell me instead of making one.

## Icons and third-party logos
- Use `lucide-react` for all UI icons (cart, search, user, menu, filters, truck, shield, etc.).
- Use `react-icons` for brand and social logos (WhatsApp, Instagram, TikTok, X, Facebook, Apple, Samsung, payment/card brands, etc.), mainly its Simple Icons set.
- Do not hand-draw or create custom SVG icons or logos. If an icon or logo doesn't exist in either library, use a neutral lucide icon or a text label, and flag it to me.

## Storefront features
- Home: hero banner, featured deals, new arrivals, bestsellers, shop-by-category, shop-by-brand
- Catalog: category and brand pages, search with autosuggest, filters (brand, price, condition, storage, RAM, colour), sorting, pagination
- Product page: gallery, variant picker (storage/colour/RAM), price and sale price, condition badge (New, UK-used, US-used, Refurbished), stock status, warranty, specs table, reviews, related products, JSON-LD Product schema
- Cart (persists for guests and syncs on login), guest checkout and account checkout, coupon codes, delivery zone selection with fees, optional free-delivery threshold, in-store pickup option
- Account: sign up/in, order history with receipt download, saved addresses, wishlist
- Order tracking page (by order reference + email for guests)
- Floating WhatsApp button, contact page, policy pages (returns, warranty, shipping, privacy, terms), About, FAQ
- SEO basics: per-page meta and Open Graph tags, clean slugs, sitemap.xml, robots.txt

## Admin dashboard
- Products: create/edit/archive, variants with their own price/stock/SKU, image upload, featured flag, CSV import
- Orders: list and filter by status, order detail, confirm bank-transfer payments (view uploaded proof), update fulfilment status (processing → shipped with tracking → delivered), cancel and refund
- Coupons, delivery zones and fees, categories and brands
- Settings: bank account details shown to customers, enabled payment methods, transfer payment window (default 24 h), order-alert recipients
- Customers list, and a simple sales overview (revenue, orders, top products)

## Data models (refine in your plan)
User, Product (with variants and a flexible `specs` map, since phones and laptops have different specs), Category, Brand, Order (an item snapshot with prices at time of purchase, totals, delivery info, paymentMethod, paymentStatus, fulfilmentStatus, status history, Paystack reference, transfer proof URL, expiresAt), Coupon, DeliveryZone, Review, Settings.

## Payments and order flow (important — get this right)
Two payment methods: **direct bank transfer** (live at launch) and **Paystack** (built now but behind a `PAYSTACK_ENABLED` flag, switched on later from settings/env).

1. Order placed → stock reserved with an atomic conditional decrement (never oversell) → order gets a unique human-readable reference (e.g. `DTP-24A7K9`).
2. **Bank transfer:** status `awaiting_payment`; the checkout success page and a Brevo "order received" email show bank details, the amount and the reference. The customer can upload a proof of payment (Cloudinary) or message on WhatsApp. An admin confirms it in the dashboard → `paid`.
3. **Unpaid transfers:** cancelled automatically after the payment window, with stock released. Use a Render cron job hitting a protected endpoint, plus a lazy expiry check whenever orders are read.
4. **Paystack:** initialise the transaction server-side and redirect to Paystack. Mark an order `paid` only from the webhook, after verifying the `x-paystack-signature` HMAC-SHA512 and re-checking with Paystack's verify-transaction API. Handle webhooks idempotently, check the amount matches, and never trust the browser redirect alone.
5. **On `paid`** (either path): generate a PDF receipt (receipt number, order reference, date, items, quantities, prices, delivery fee, discount, total, payment method, business details and logo), store it, and send a Brevo "payment confirmed" email with the receipt attached. The receipt can also be downloaded from order history.
6. Other Brevo emails: order shipped (with tracking), delivered, cancelled, password reset, welcome. Use one shared, branded HTML email layout.
7. Admin alerts by email for every new order and every uploaded transfer proof.

## Security
Helmet, CORS locked to the frontend origin, rate limiting (stricter on auth and checkout), NoSQL-injection-safe queries, Zod validation, role checks on every admin route, no card data ever touching our servers, secure file-upload limits (type and size), and structured error handling that never leaks stack traces in production.

## Testing
- API: Vitest or Jest + Supertest. Cover auth, stock reservation (including concurrency), order creation, transfer confirmation, expiry/cancellation, the Paystack webhook (valid, invalid signature, duplicate) and receipt generation
- Frontend: component tests for the cart and checkout logic
- E2E: Playwright for browse → add to cart → checkout (bank transfer) → admin confirms → order shows as paid
- GitHub Actions CI running lint, type-check and tests

## Phases
1. **Foundation:** monorepo, TypeScript/ESLint/Prettier, shared types, Express skeleton, Mongo connection, auth, Tailwind theme with brand tokens, base layout (header with logo, footer, WhatsApp button)
2. **Catalog:** product/category/brand models, admin product management with Cloudinary uploads, storefront home, listing, filters, search, product page, SEO setup, seed script with ~30 realistic sample gadgets
3. **Cart and checkout:** cart, delivery zones, coupons, order creation with stock reservation, the bank-transfer flow end to end, PDF receipts, Brevo emails
4. **Admin and accounts:** order management, settings, customers, sales overview, customer account pages, order tracking
5. **Paystack:** the full integration behind the feature flag, tested with Paystack test keys
6. **Polish and launch:** performance (image optimisation, lazy loading, Lighthouse ≥ 90 on mobile), accessibility pass, policy pages, sitemap, analytics hooks (GA4, Meta Pixel via env IDs), and a README with local setup, env vars, seeding and step-by-step deployment to Vercel, Render and MongoDB Atlas

Start with step 1 of "How to work": give me your plan and questions.

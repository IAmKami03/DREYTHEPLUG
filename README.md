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

Create the first admin account:

```bash
ADMIN_PASSWORD='choose-a-strong-one' npm run create-admin -w @dtp/api -- --email you@example.com --name "Your Name"
```

## Scripts

| Command                | What it does                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| `npm run dev`          | API and web together, with reload                                |
| `npm run lint`         | ESLint across the repo                                           |
| `npm run format`       | Prettier (Tailwind classes sorted)                               |
| `npm run typecheck`    | TypeScript strict mode in every workspace                        |
| `npm test`             | Vitest in every workspace                                        |
| `npm run build`        | Production builds of the API (tsup) and web (React Router)       |
| `npm run brand:assets` | Regenerate logo, favicon and app-icon files from `assets/images` |

### API tests and MongoDB

API tests run against an in-memory MongoDB replica set (`mongodb-memory-server`). Its binary is
downloaded on the first test run (about 780 MB on Windows, much smaller on Linux CI) and cached in
`~/.cache/mongodb-binaries`. To use an existing replica set instead, set `MONGO_TEST_URI`.

## Branding

Logo files live in `assets/images/`. `npm run brand:assets` only crops their white margin and
resizes them into `apps/web/public/brand/`; the artwork is never redrawn. Colours and fonts are
Tailwind tokens in `apps/web/app/app.css` (mirrored in `packages/shared/src/brand.ts` for emails
and PDFs).

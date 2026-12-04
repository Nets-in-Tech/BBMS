# Deployment Guide (Vercel Single-Project Setup)

VitalDrop is configured to deploy as a single full-stack project on Vercel (`client/` static frontend + `server/` Express backend exposed via the `api/index.mjs` serverless entrypoint) connected to PostgreSQL.

---

## Deployment Architecture

- **Frontend (`client/`)**: Built via Vite into static assets under `client/dist`. All requests go to same-origin `/api/*` paths, allowing `httpOnly`, `SameSite=Lax` authentication cookies to operate first-party without cross-origin cookie issues.
- **Backend Application (`server/`) & Serverless Entry (`api/`)**: All Express routes, Prisma models, and business services live in `server/`. At the repository root, [api/index.mjs](api/index.mjs) serves as Vercel's single Serverless Function entrypoint—it lazily instantiates and caches `createApp()` from [server/src/app.ts](server/src/app.ts) (`server/dist/app.js`) without calling `app.listen()`.
- **Routing (`vercel.json`)**:
  - `/api/(.*)` routes directly to `/api/index.mjs`, preserving original request paths.
  - Non-API paths (`/((?!api/).*)`) rewrite to `/index.html` so deep-linking and browser refreshes on React routes (`/nurse/screen`, `/lab`, `/inventory/requests`, `/admin/standards`) resolve cleanly.

---

## Step-by-Step Deployment

### 1. Build & Routing Configuration (`vercel.json` & Root `package.json`)

The root [package.json](package.json) defines `vercel-build` to generate the Prisma Client and compile workspaces in dependency order (`@bloodbank/shared` → `@bloodbank/server` → `@bloodbank/client`):

```json
"vercel-build": "npm run prisma:generate && npm run build"
```

The root [vercel.json](vercel.json) configures Vercel as follows:

- `"framework": null` to prevent Express auto-detection overrides.
- `"installCommand": "npm install --include=dev"` to install TypeScript, type definitions, and Vite build tooling regardless of `NODE_ENV`.
- `"buildCommand": "npm run vercel-build"`
- `"outputDirectory": "client/dist"`
- `"functions"` bundling `server/dist/**`, `packages/shared/dist/**`, and `server/prisma/schema.prisma` into `api/index.mjs`.

### 2. Backend & Prisma Serverless Configuration (`api/` & `server/`)

- [server/prisma/schema.prisma](server/prisma/schema.prisma) specifies `binaryTargets = ["native", "rhel-openssl-3.0.x"]` so Prisma works both locally and in Vercel's Linux runtime.
- [server/src/app.ts](server/src/app.ts) sets `app.set('trust proxy', 1)` for HTTPS reverse-proxy forwarding and automatically includes Vercel's runtime URL environment variables (`VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`) alongside `CLIENT_ORIGIN` in CORS configuration.

### 3. Database Preparation

Before or immediately after deployment, ensure the target PostgreSQL database schema and seeded records exist:

```bash
npm run prisma:push
npm run prisma:seed
```

*(Startup auto-seeding in [server/src/index.ts](server/src/index.ts) is disabled when `NODE_ENV=production`.)*

### 4. Vercel Project Settings & Environment Variables

In **Vercel Dashboard → Project Settings**:

1. **Framework Preset**: Set to **Other** (keep Root Directory as `.` / blank, with no dashboard command overrides blocking `vercel.json`).
2. **Environment Variables**:
   - `NODE_ENV`: `production`
   - `DATABASE_URL`: PostgreSQL / Supabase pooler connection string (with `&pgbouncer=true&connection_limit=1` appended when using transaction pooling)
   - `JWT_SECRET`: Random signing secret (minimum 32 characters)
   - `COOKIE_NAME`: `bb_auth_token`
   - `JWT_EXPIRES_IN`: `8h`

## Issues Resolved During Deployment

### Backend (`server/` & `api/`) Issues

1. **Node ESM `ERR_MODULE_NOT_FOUND` on Startup (`packages/shared`)**
   - *Symptom*: Running compiled Node ESM (`node dist/index.js`) failed with `Cannot find module '.../packages/shared/dist/esm/enums'`.
   - *Resolution*: Added explicit `.js` extensions on all relative imports and exports inside `packages/shared/src/` (`index.ts`, `bagStateMachine.ts`, `schemas.ts`, `dtos.ts`) and rebuilt `@bloodbank/shared`.
2. **Missing `@types/node` During Vercel Build (`TS2688`)**
   - *Symptom*: `tsc -p tsconfig.json` in `server` failed with `error TS2688: Cannot find type definition file for 'node'` because `NODE_ENV=production` caused `npm install` to omit `devDependencies`.
   - *Resolution*: Updated `installCommand` in [vercel.json](vercel.json) to `npm install --include=dev`.
3. **Serverless Reverse-Proxy Trust & Dynamic Preview Origins**
   - *Symptom*: Behind Vercel's reverse proxy, production HTTPS cookie handling and preview URL CORS origins needed explicit proxy and host recognition.
   - *Resolution*: Enabled `app.set('trust proxy', 1)` and `resolveAllowedOrigins` in [server/src/app.ts](server/src/app.ts).
4. **Serverless Prisma Binary & Connection Pooling**
   - *Symptom*: Default Prisma Client binaries only target the build host platform, and serverless invocations can exhaust direct Postgres connection limits.
   - *Resolution*: Added `"rhel-openssl-3.0.x"` to `binaryTargets` in [server/prisma/schema.prisma](server/prisma/schema.prisma) and configured pooled connection parameters (`&pgbouncer=true&connection_limit=1`) on `DATABASE_URL`.

### `client/` Issues

1. **`No entrypoint found in output directory: "client/dist"`**
   - *Symptom*: Vercel's Express framework preset searched the static Vite `client/dist` directory for Node entrypoints (`app.js`, `index.js`, `server.js`) and failed the build.
   - *Resolution*: Added `"framework": null` in [vercel.json](vercel.json) and switched Vercel Project Settings **Framework Preset** to **Other**.
2. **SPA 404 on Client Route Refresh**
   - *Symptom*: Refreshing non-root React Router URLs (`/nurse/screen`, `/lab`, `/inventory`, `/admin/employees`) would fail without a static host fallback.
   - *Resolution*: Configured the non-API rewrite `/((?!api/).*)` → `/index.html` in [vercel.json](vercel.json).
3. **Authentication Cookie Compatibility**
   - *Symptom*: Splitting frontend and backend onto separate domains breaks `SameSite=Lax` `httpOnly` cookies.
   - *Resolution*: Unified `client/dist` and `/api/index.mjs` under one Vercel domain and origin.

# VitalDrop — Blood Bank Management System

VitalDrop is a full-stack clinical operations system designed for internal blood bank workflows, providing end-to-end vein-to-vein traceability from donor intake and screening through laboratory safety verification, First-In, First-Out (FIFO) inventory allocation, and administrative oversight.

---

## Live Deployed URLs

| Service | URL |
| :--- | :--- |
| Web Application | [Live Link](https://bbms-server-virid.vercel.app) |
| API Health Check | [Live Link](https://bbms-server-virid.vercel.app/api/health) |

---

## Features

- **Role-Based Staff Authentication & Access Control**
  - Staff-only authentication using `bcrypt`-hashed passwords and JWT tokens stored in `httpOnly`, `SameSite=Lax` cookies.
  - Strict role-guarded routes and API middleware for `ADMIN`, `COLLECTION_NURSE`, `LAB_TECHNICIAN`, and `INVENTORY_OFFICIAL`.
  - Built-in **Demo Access (Capstone Evaluators)** quick sign-in panel on `/login` for testing all four operational workspaces (`admin`, `nurse.demo`, `lab.demo`, `inventory.demo`).
- **Collection Nurse Workflow (`/nurse`, `/nurse/screen`)**
  - Two-step donor visit intake: Step 1 (**Donor Details**) followed by Step 2 (**Screening Vitals & Medical Check**) with preserved form state on back navigation.
  - Server-authoritative donor eligibility evaluation against `DonorScreeningStandard` (age, weight, gender-specific hemoglobin, blood pressure, pulse, temperature, and medical questionnaire).
  - Collection logging generating a unique `BloodBag.bagCode`, server-calculated `expiresAt` from `LabTestStandard.defaultShelfLifeDays`, and a high-contrast `@media print` Code128 SVG barcode label card without donor PII.
- **Laboratory Technician Workflow (`/lab`, `/lab/bags/:bagId/test`)**
  - Pending testing queue with barcode lookup and status tracking.
  - Confirmed ABO/Rh grouping and infectious disease screening (HIV, HBV, HCV, Syphilis, Malaria, and visual inspection).
  - Server-computed safety release (`AVAILABLE`) or permanent biohazard quarantine (`CONTAMINATED`) and controlled discard (`DISCARDED`).
- **Inventory Official Workflow (`/inventory`, `/inventory/requests`, `/inventory/bags`)**
  - Real-time stock dashboard across all 8 ABO/Rh blood types excluding expired units, with automated low-stock alerts and 7-day expiring unit warnings.
  - Phone and walk-in `BloodRequest` intake with atomic PostgreSQL transaction FEFO allocation (`RESERVED`) preventing concurrent double-booking.
  - Sortable and searchable request handover view (`FULFILLED` → `ISSUED`, or `CANCELLED` restoring non-expired bags to `AVAILABLE`) plus expired bag sweeps and disposal.
- **Administrator Oversight & Configuration (`/admin`, `/admin/employees`, `/admin/standards`)**
  - Operational metrics dashboard (total donations, donor eligibility rate, lab safety counts, live stock, and request pipeline summary).
  - Read-only paginated and filterable audit logs for donor screenings, lab test results, and blood requests.
  - Staff lifecycle management (create staff, update roles, reset passwords, deactivate/reactivate accounts) enforced by a last-active-`ADMIN` guard.
  - Clinical standards editor for `DonorScreeningStandard` and `LabTestStandard` bounds, shelf life, and low-stock alert thresholds.
- **UI & Accessibility**
  - Light theme by default with persistent Light/Dark mode toggle across all workspaces and high-contrast light print output for bag barcode labels.
  - Unified left sidebar navigation across every authenticated role.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, TanStack Router, TanStack Query, TanStack Table, Zod, Lucide React
- **Backend**: Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, Zod, bcrypt, JSON Web Tokens (`jsonwebtoken`)
- **Shared Package**: `@bloodbank/shared` (canonical Zod validation schemas, domain enums, `BloodBag` state machine transitions, and DTO types)
- **Testing & Quality**: Vitest, Supertest, React Testing Library, `@testing-library/jest-dom`, ESLint, Prettier

---

## Repository Structure

```text
/
├── api/                 # Vercel Serverless entrypoint forwarding /api/* to Express
├── client/              # React + Vite + Tailwind + TanStack SPA
├── packages/
│   └── shared/          # Shared Zod schemas, enums, state machine, and DTOs
├── server/              # Express API, Prisma schema/seed, business services, and integration tests
├── package.json         # Root npm workspace scripts
└── vercel.json          # Single-project Vercel build and routing configuration
```

---

## Setup Instructions

### Prerequisites

- Node.js 20+ and npm 10+
- PostgreSQL database (local PostgreSQL or hosted Supabase/Postgres)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root and update values for your environment:

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Random signing secret (minimum 32 characters) |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. `8h`) |
| `COOKIE_NAME` | Session cookie name |
| `CLIENT_ORIGIN` | Allowed frontend origin (default `http://localhost:5173`) |
| `SEED_ADMIN_FULLNAME` | Initial seeded administrator display name |
| `SEED_ADMIN_USERNAME` | Initial seeded administrator username |
| `SEED_ADMIN_PASSWORD` | Initial seeded administrator password |

### 3. Push Database Schema & Seed Initial Data

```bash
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
```

### 4. Run Locally

Start the backend API and frontend client in separate terminals:

**Terminal 1 — Backend API (`http://localhost:4000`)**

```bash
cd server
npm run dev
```

*(Or run the compiled build directly via `npm run build` followed by `node dist/index.js` inside `server/`.)*

**Terminal 2 — Frontend SPA (`http://localhost:5173`)**

```bash
cd client
npm run dev
```

### 5. Build, Lint, Typecheck & Test

Run all workspace verifications from the repository root:

```bash
npm run build
npm run typecheck
npm run lint
npm run test
```

---

## Screenshots

### Application Views

- **Login & Demo Evaluator Access** (`/login`) 

<img width="945" height="536" alt="Screenshot 2026-12-05 000255" src="https://github.com/user-attachments/assets/89ba1ffa-ecd5-42ee-93fa-5b36345106b4" />

- **Collection Nurse Screening** (`/nurse/screen`) 

<img width="960" height="537" alt="Screenshot 2026-12-05 002150" src="https://github.com/user-attachments/assets/9c77c29b-0191-4876-bcf9-678dba2c2d18" />

- **Laboratory Queue & Pathogen Screening** (`/lab`) 

<img width="960" height="536" alt="Screenshot 2026-12-05 002356" src="https://github.com/user-attachments/assets/32208198-0dd3-4323-b650-e80bbc0b2a28" />

- **Inventory Dashboard & Handover** (`/inventory`, `/inventory/requests`) 

<img width="960" height="536" alt="Screenshot 2026-12-05 002618" src="https://github.com/user-attachments/assets/27fc69ed-4d9a-4a7d-8128-6a90ead34a19" />

- **Administrator Oversight & Standards** (`/admin`, `/admin/employees`, `/admin/standards`) 

<img width="960" height="536" alt="Screenshot 2026-12-05 002637" src="https://github.com/user-attachments/assets/efdaa3b4-537b-4530-ae6f-7d61aadb019e" />

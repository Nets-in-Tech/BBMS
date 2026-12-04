# Contributions

This project was designed, implemented, tested, and deployed as an **Individual project**.

## Individual Development Scope

- **Domain Architecture & Database Design (`server/prisma/`, `packages/shared/`)**
  - Designed the PostgreSQL relational schema (`Employee`, `Donor`, `DonorScreening`, `BloodBag`, `LabTest`, `BloodRequest`, `DonorScreeningStandard`, `LabTestStandard`) and idempotent seeding (`seedService.ts` / `seed.ts`).
  - Built `@bloodbank/shared` with dual ESM/CJS output, canonical Zod validation schemas, typed DTO contracts, and the strict `BloodBag` circulation state machine.
- **Backend REST API & Security (`server/`, `api/`)**
  - Implemented `bcrypt` password hashing, `httpOnly` `SameSite=Lax` JWT cookie authentication, `requireAuth` / `requireRole` / `validateRequest` middleware ordering, and centralized error handling.
  - Implemented server-authoritative clinical services: nurse eligibility computation and collection barcode/expiry generation, lab infectious screening and quarantine/release workflows, transactional atomic FEFO blood allocation and cancellation, and administrator oversight queries, staff lifecycle management (with last-active-`ADMIN` guard), and standards configuration.
  - Wrapped Express for single-project serverless deployment via [api/index.mjs](api/index.mjs) and [vercel.json](vercel.json).
- **Frontend Clinical Interface (`client/`)**
  - Implemented role-protected routing with TanStack Router, server state management with TanStack Query, and sortable/filterable oversight and request tables with TanStack Table.
  - Built role-specific workspaces behind a unified sidebar layout (`AppShell`), Light/Dark theme persistence (Light default), two-step Nurse donor screening, vector Code128 SVG barcodes with high-contrast `@media print` bag labels, Lab testing forms, Inventory FEFO intake and native `<dialog>` confirmations, Admin oversight/employee/standards consoles, and Evaluator Demo Access login controls.
- **Automated Testing & Verification**
  - Wrote automated unit, API integration, UI flow, print/theme, and cross-role vein-to-vein end-to-end tests across `@bloodbank/shared`, `@bloodbank/server`, and `@bloodbank/client` using Vitest, Supertest, and React Testing Library.

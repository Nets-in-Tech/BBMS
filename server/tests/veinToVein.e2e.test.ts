import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { DonorScreeningStandard, LabTestStandard, PrismaClient } from '@prisma/client';
import {
  BagStatus,
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  Gender,
  ReactiveResult,
  RequestStatus,
  RequestUrgency,
  RequesterType,
} from '@bloodbank/shared';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/services/seedService.js';

interface EmployeeRecord {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  role: EmployeeRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface DonorRecord {
  id: string;
  fullName: string;
  phone: string;
  nationalId: string | null;
  dateOfBirth: Date;
  gender: Gender;
  address: string | null;
  preliminaryBloodType: BloodType | null;
  createdAt: Date;
}

interface ScreeningRecord {
  id: string;
  donorId: string;
  screenedById: string;
  weightKg: number;
  hemoglobin: number;
  systolicBp: number;
  diastolicBp: number;
  pulse: number;
  temperatureC: number;
  questionnairePassed: boolean;
  isEligible: boolean;
  deferralReasons: string[];
  screenedAt: Date;
}

interface BagRecord {
  id: string;
  bagCode: string;
  donorId: string;
  screeningId: string;
  collectedById: string;
  bloodType: BloodType | null;
  volumeMl: number;
  status: BagStatus;
  collectedAt: Date;
  expiresAt: Date;
  requestId: string | null;
  discardReason: string | null;
}

interface LabTestRecord {
  id: string;
  bloodBagId: string;
  testedById: string;
  confirmedBloodType: BloodType;
  hivResult: ReactiveResult;
  hbvResult: ReactiveResult;
  hcvResult: ReactiveResult;
  syphilisResult: ReactiveResult;
  malariaResult: BinaryTestResult;
  visualCheckPassed: boolean;
  isSafe: boolean;
  problems: string[];
  notes: string | null;
  testedAt: Date;
}

interface RequestRecord {
  id: string;
  bloodType: BloodType;
  quantity: number;
  requesterType: RequesterType;
  requesterName: string;
  contactPhone: string;
  facilityName: string | null;
  patientRef: string | null;
  urgency: RequestUrgency;
  notes: string | null;
  status: RequestStatus;
  createdById: string;
  fulfilledById: string | null;
  createdAt: Date;
  fulfilledAt: Date | null;
}

/**
 * Full-relational transactional in-memory Prisma store seeded via seedDatabase(),
 * supporting end-to-end execution of Demo Login -> Admin -> Nurse -> Lab -> Inventory -> Admin workflows.
 */
function createVeinToVeinPrisma(): PrismaClient {
  const employees: EmployeeRecord[] = [];
  const donors: DonorRecord[] = [];
  const screenings: ScreeningRecord[] = [];
  const bags: BagRecord[] = [];
  const labTests: LabTestRecord[] = [];
  const requests: RequestRecord[] = [];

  let screeningStandard: DonorScreeningStandard = {
    id: 'default',
    minAge: 18,
    maxAge: 65,
    minWeightKg: 50,
    minHemoglobinMale: 13.0,
    minHemoglobinFemale: 12.5,
    minSystolicBp: 90,
    maxSystolicBp: 180,
    minDiastolicBp: 60,
    maxDiastolicBp: 100,
    minPulse: 50,
    maxPulse: 100,
    minTempC: 36.0,
    maxTempC: 37.5,
    updatedById: null,
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  };

  let labStandard: LabTestStandard = {
    id: 'default',
    requireHivNegative: true,
    requireHbvNegative: true,
    requireHcvNegative: true,
    requireSyphilisNegative: true,
    requireMalariaNegative: true,
    requireVisualPass: true,
    defaultShelfLifeDays: 35,
    lowStockThreshold: 5,
    updatedById: null,
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  };

  let seq = 1;
  const nextUuid = (_prefix: string) =>
    `a0000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

  function matchesBagWhere(bag: BagRecord, where?: Record<string, unknown>): boolean {
    if (!where) return true;
    const statusCond = where.status as BagStatus | { in?: BagStatus[] } | undefined;
    if (typeof statusCond === 'string' && bag.status !== statusCond) return false;
    if (statusCond && typeof statusCond === 'object' && Array.isArray(statusCond.in)) {
      if (!statusCond.in.includes(bag.status)) return false;
    }

    const bloodTypeCond = where.bloodType as BloodType | { not?: null } | undefined;
    if (typeof bloodTypeCond === 'string' && bag.bloodType !== bloodTypeCond) return false;
    if (bloodTypeCond && typeof bloodTypeCond === 'object' && bloodTypeCond.not === null) {
      if (bag.bloodType === null) return false;
    }

    const expiresCond = where.expiresAt as { gt?: Date; lte?: Date } | undefined;
    if (expiresCond?.gt && !(bag.expiresAt > expiresCond.gt)) return false;
    if (expiresCond?.lte && !(bag.expiresAt <= expiresCond.lte)) return false;

    const bagCodeCond = where.bagCode as string | { contains?: string } | undefined;
    if (typeof bagCodeCond === 'string' && bag.bagCode !== bagCodeCond) return false;
    if (bagCodeCond && typeof bagCodeCond === 'object' && bagCodeCond.contains) {
      if (!bag.bagCode.toLowerCase().includes(bagCodeCond.contains.toLowerCase())) return false;
    }

    const idCond = where.id as string | { in?: string[] } | undefined;
    if (typeof idCond === 'string' && bag.id !== idCond) return false;
    if (idCond && typeof idCond === 'object' && Array.isArray(idCond.in)) {
      if (!idCond.in.includes(bag.id)) return false;
    }

    if (typeof where.requestId === 'string' && bag.requestId !== where.requestId) return false;
    const collectedCond = where.collectedAt as { gte?: Date } | undefined;
    if (collectedCond?.gte && !(bag.collectedAt >= collectedCond.gte)) return false;

    return true;
  }

  function hydrateBag(bag: BagRecord) {
    return {
      ...bag,
      donor: donors.find((d) => d.id === bag.donorId)!,
      screening: screenings.find((s) => s.id === bag.screeningId)!,
      collectedBy: employees.find((e) => e.id === bag.collectedById)!,
      labTest: labTests.find((t) => t.bloodBagId === bag.id) ?? null,
    };
  }

  function hydrateRequest(req: RequestRecord) {
    return {
      ...req,
      createdBy: employees.find((e) => e.id === req.createdById)!,
      fulfilledBy: req.fulfilledById
        ? (employees.find((e) => e.id === req.fulfilledById) ?? null)
        : null,
      allocatedBags: bags
        .filter((b) => b.requestId === req.id)
        .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime()),
    };
  }

  const clientApi = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    employee: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) return employees.find((e) => e.id === where.id) ?? null;
        if (where.username) return employees.find((e) => e.username === where.username) ?? null;
        return null;
      }),
      findMany: vi.fn(async () => [...employees]),
      count: vi.fn(
        async ({ where }: { where?: { role?: EmployeeRole; isActive?: boolean } } = {}) =>
          employees.filter((e) => {
            if (where?.role !== undefined && e.role !== where.role) return false;
            if (where?.isActive !== undefined && e.isActive !== where.isActive) return false;
            return true;
          }).length,
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<EmployeeRecord, 'id' | 'createdAt' | 'updatedAt'>;
        }) => {
          const now = new Date();
          const created: EmployeeRecord = {
            ...data,
            id: nextUuid('e'),
            createdAt: now,
            updatedAt: now,
          };
          employees.push(created);
          return created;
        },
      ),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<EmployeeRecord> }) => {
          const idx = employees.findIndex((e) => e.id === where.id);
          const existing = employees[idx];
          if (!existing) throw new Error('Employee not found');
          const updated = { ...existing, ...data, updatedAt: new Date() };
          employees[idx] = updated;
          return updated;
        },
      ),
      upsert: vi.fn(
        async ({
          where,
          update,
          create,
        }: {
          where: { username: string };
          update: Partial<EmployeeRecord>;
          create: Omit<EmployeeRecord, 'id' | 'createdAt' | 'updatedAt'>;
        }) => {
          const existing = employees.find((e) => e.username === where.username);
          if (existing) {
            Object.assign(existing, update, { updatedAt: new Date() });
            return existing;
          }
          const now = new Date();
          const created: EmployeeRecord = {
            ...create,
            id: nextUuid('e'),
            createdAt: now,
            updatedAt: now,
          };
          employees.push(created);
          return created;
        },
      ),
    },
    donor: {
      create: vi.fn(async ({ data }: { data: Omit<DonorRecord, 'id' | 'createdAt'> }) => {
        const created: DonorRecord = {
          ...data,
          id: nextUuid('d'),
          createdAt: new Date(),
        };
        donors.push(created);
        return created;
      }),
    },
    donorScreening: {
      count: vi.fn(async ({ where }: { where?: { isEligible?: boolean } } = {}) =>
        screenings.filter((s) =>
          where?.isEligible !== undefined ? s.isEligible === where.isEligible : true,
        ).length,
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const row = screenings.find((s) => s.id === where.id);
        if (!row) return null;
        return {
          ...row,
          bloodBag: bags.find((b) => b.screeningId === row.id) ?? null,
        };
      }),
      findMany: vi.fn(async () =>
        screenings.map((s) => ({
          ...s,
          donor: donors.find((d) => d.id === s.donorId)!,
          screenedBy: employees.find((e) => e.id === s.screenedById)!,
          bloodBag: bags.find((b) => b.screeningId === s.id) ?? null,
        })),
      ),
      create: vi.fn(async ({ data }: { data: Omit<ScreeningRecord, 'id' | 'screenedAt'> }) => {
        const created: ScreeningRecord = {
          ...data,
          id: nextUuid('s'),
          screenedAt: new Date(),
        };
        screenings.push(created);
        return created;
      }),
    },
    bloodBag: {
      count: vi.fn(async () => bags.length),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const bag = bags.find((b) => b.id === where.id);
        return bag ? hydrateBag(bag) : null;
      }),
      findMany: vi.fn(
        async ({
          where,
          orderBy,
          take,
        }: {
          where?: Record<string, unknown>;
          orderBy?: { expiresAt?: 'asc' | 'desc'; collectedAt?: 'asc' | 'desc' };
          take?: number;
        } = {}) => {
          const result = bags
            .filter((b) => matchesBagWhere(b, where))
            .sort((a, b) => {
              if (orderBy?.expiresAt === 'asc') {
                return a.expiresAt.getTime() - b.expiresAt.getTime();
              }
              return a.collectedAt.getTime() - b.collectedAt.getTime();
            })
            .slice(0, take ?? bags.length);
          return result.map(hydrateBag);
        },
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<BagRecord, 'id' | 'requestId' | 'discardReason'>;
        }) => {
          const created: BagRecord = {
            ...data,
            id: nextUuid('b'),
            requestId: null,
            discardReason: null,
          };
          bags.push(created);
          return created;
        },
      ),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<BagRecord> }) => {
          const idx = bags.findIndex((b) => b.id === where.id);
          const existing = bags[idx];
          if (!existing) throw new Error('Bag not found');
          const updated: BagRecord = { ...existing, ...data };
          bags[idx] = updated;
          return updated;
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: Record<string, unknown>;
          data: Partial<BagRecord>;
        }) => {
          let count = 0;
          for (let i = 0; i < bags.length; i += 1) {
            const existing = bags[i];
            if (!existing || !matchesBagWhere(existing, where)) continue;
            bags[i] = { ...existing, ...data };
            count += 1;
          }
          return { count };
        },
      ),
    },
    labTest: {
      count: vi.fn(async ({ where }: { where?: { isSafe?: boolean } } = {}) =>
        labTests.filter((t) =>
          where?.isSafe !== undefined ? t.isSafe === where.isSafe : true,
        ).length,
      ),
      findMany: vi.fn(async () =>
        labTests.map((t) => ({
          ...t,
          bloodBag: bags.find((b) => b.id === t.bloodBagId)!,
          testedBy: employees.find((e) => e.id === t.testedById)!,
        })),
      ),
      create: vi.fn(async ({ data }: { data: Omit<LabTestRecord, 'id' | 'testedAt'> }) => {
        const created: LabTestRecord = {
          ...data,
          id: nextUuid('l'),
          testedAt: new Date(),
        };
        labTests.push(created);
        return created;
      }),
    },
    bloodRequest: {
      count: vi.fn(async ({ where }: { where?: { status?: RequestStatus } } = {}) =>
        requests.filter((r) =>
          where?.status !== undefined ? r.status === where.status : true,
        ).length,
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const row = requests.find((r) => r.id === where.id);
        return row ? hydrateRequest(row) : null;
      }),
      findMany: vi.fn(async () => requests.map(hydrateRequest)),
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<RequestRecord, 'id' | 'createdAt' | 'fulfilledAt' | 'fulfilledById'>;
        }) => {
          const created: RequestRecord = {
            ...data,
            id: nextUuid('r'),
            fulfilledById: null,
            createdAt: new Date(),
            fulfilledAt: null,
          };
          requests.push(created);
          return created;
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id?: string; status?: RequestStatus };
          data: Partial<RequestRecord>;
        }) => {
          let count = 0;
          for (let i = 0; i < requests.length; i += 1) {
            const existing = requests[i];
            if (!existing) continue;
            if (where.id !== undefined && existing.id !== where.id) continue;
            if (where.status !== undefined && existing.status !== where.status) continue;
            requests[i] = { ...existing, ...data };
            count += 1;
          }
          return { count };
        },
      ),
    },
    donorScreeningStandard: {
      findFirst: vi.fn(async () => ({
        ...screeningStandard,
        updatedBy: screeningStandard.updatedById
          ? (employees.find((e) => e.id === screeningStandard.updatedById) ?? null)
          : null,
      })),
      update: vi.fn(async ({ data }: { data: Partial<DonorScreeningStandard> }) => {
        screeningStandard = { ...screeningStandard, ...data, updatedAt: new Date() };
        return {
          ...screeningStandard,
          updatedBy: screeningStandard.updatedById
            ? (employees.find((e) => e.id === screeningStandard.updatedById) ?? null)
            : null,
        };
      }),
      create: vi.fn(async ({ data }: { data: Partial<DonorScreeningStandard> }) => {
        screeningStandard = { ...screeningStandard, ...data, updatedAt: new Date() };
        return {
          ...screeningStandard,
          updatedBy: screeningStandard.updatedById
            ? (employees.find((e) => e.id === screeningStandard.updatedById) ?? null)
            : null,
        };
      }),
      upsert: vi.fn(async ({ create }: { create: Partial<DonorScreeningStandard> }) => {
        screeningStandard = { ...screeningStandard, ...create, updatedAt: new Date() };
        return screeningStandard;
      }),
    },
    labTestStandard: {
      findFirst: vi.fn(async () => ({
        ...labStandard,
        updatedBy: labStandard.updatedById
          ? (employees.find((e) => e.id === labStandard.updatedById) ?? null)
          : null,
      })),
      update: vi.fn(async ({ data }: { data: Partial<LabTestStandard> }) => {
        labStandard = { ...labStandard, ...data, updatedAt: new Date() };
        return {
          ...labStandard,
          updatedBy: labStandard.updatedById
            ? (employees.find((e) => e.id === labStandard.updatedById) ?? null)
            : null,
        };
      }),
      create: vi.fn(async ({ data }: { data: Partial<LabTestStandard> }) => {
        labStandard = { ...labStandard, ...data, updatedAt: new Date() };
        return {
          ...labStandard,
          updatedBy: labStandard.updatedById
            ? (employees.find((e) => e.id === labStandard.updatedById) ?? null)
            : null,
        };
      }),
      upsert: vi.fn(async ({ create }: { create: Partial<LabTestStandard> }) => {
        labStandard = { ...labStandard, ...create, updatedAt: new Date() };
        return labStandard;
      }),
    },
  };

  return {
    ...clientApi,
    $transaction: vi.fn(async (fn: (tx: typeof clientApi) => Promise<unknown>) => fn(clientApi)),
  } as unknown as PrismaClient;
}

describe('Phase 8.1 Cross-Role Vein-to-Vein End-to-End Integration', () => {
  it('completes the full Seeded Demo Accounts -> Admin -> Nurse -> Lab -> Inventory -> Admin oversight lifecycle', async () => {
    const prisma = createVeinToVeinPrisma();
    await seedDatabase(prisma);

    const app = createApp({ prisma });

    // 1. Admin demo account logs in and configures clinical standards
    const adminAgent = request.agent(app);
    const adminLogin = await adminAgent
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'ChangeMe123!' });
    expect(adminLogin.status).toBe(200);

    const stdGet = await adminAgent.get('/api/admin/standards');
    expect(stdGet.status).toBe(200);

    const stdPut = await adminAgent.put('/api/admin/standards').send({
      screeningStandard: {
        minAge: 18,
        maxAge: 65,
        minWeightKg: 50,
        minHemoglobinMale: 13.0,
        minHemoglobinFemale: 12.5,
        minSystolicBp: 90,
        maxSystolicBp: 180,
        minDiastolicBp: 60,
        maxDiastolicBp: 100,
        minPulse: 50,
        maxPulse: 100,
        minTempC: 36.0,
        maxTempC: 37.5,
      },
      labStandard: {
        requireHivNegative: true,
        requireHbvNegative: true,
        requireHcvNegative: true,
        requireSyphilisNegative: true,
        requireMalariaNegative: true,
        requireVisualPass: true,
        defaultShelfLifeDays: 42,
        lowStockThreshold: 3,
      },
    });
    expect(stdPut.status).toBe(200);
    expect(stdPut.body.labStandard.defaultShelfLifeDays).toBe(42);

    // 2. Nurse demo account logs in, screens donor (eligible), and logs 450 mL collection -> PENDING_TEST bag
    const nurseAgent = request.agent(app);
    expect(
      (
        await nurseAgent
          .post('/api/auth/login')
          .send({ username: 'nurse.demo', password: 'NurseDemo123!' })
      ).status,
    ).toBe(200);

    const screeningRes = await nurseAgent.post('/api/nurse/screenings').send({
      fullName: 'Elena Alvarez',
      phone: '+15557778899',
      dateOfBirth: '1993-06-15',
      gender: Gender.FEMALE,
      weightKg: 61,
      hemoglobin: 13.8,
      systolicBp: 118,
      diastolicBp: 74,
      pulse: 68,
      temperatureC: 36.6,
      questionnairePassed: true,
      preliminaryBloodType: BloodType.O_POS,
    });
    expect(screeningRes.status).toBe(201);
    expect(screeningRes.body.isEligible).toBe(true);
    const screeningId = screeningRes.body.screeningId as string;

    const collectionRes = await nurseAgent.post('/api/nurse/collections').send({
      screeningId,
      volumeMl: 450,
    });
    expect(collectionRes.status).toBe(201);
    const bagId = collectionRes.body.label.bagId as string;
    const bagCode = collectionRes.body.label.bagCode as string;
    expect(collectionRes.body.label.status).toBe(BagStatus.PENDING_TEST);

    // Shelf life matches admin's configured 42 days
    const collectedMs = new Date(collectionRes.body.label.collectedAt as string).getTime();
    const expiresMs = new Date(collectionRes.body.label.expiresAt as string).getTime();
    expect(Math.round((expiresMs - collectedMs) / (24 * 60 * 60 * 1000))).toBe(42);

    // 3. Lab Tech demo account logs in, locates bag in queue, runs non-reactive test, and releases bag to AVAILABLE
    const labAgent = request.agent(app);
    expect(
      (
        await labAgent
          .post('/api/auth/login')
          .send({ username: 'lab.demo', password: 'LabDemo123!' })
      ).status,
    ).toBe(200);

    const pendingRes = await labAgent.get(`/api/lab/bags/pending?bagCode=${encodeURIComponent(bagCode)}`);
    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.bags).toHaveLength(1);
    expect(pendingRes.body.bags[0].bagId).toBe(bagId);

    const testRes = await labAgent.post('/api/lab/tests').send({
      bloodBagId: bagId,
      confirmedBloodType: BloodType.O_POS,
      hivResult: ReactiveResult.NON_REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.NON_REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.NEGATIVE,
      visualCheckPassed: true,
      notes: 'Vein-to-vein test passed',
    });
    expect(testRes.status).toBe(201);
    expect(testRes.body.result.isSafe).toBe(true);

    const releaseRes = await labAgent.post(`/api/lab/bags/${bagId}/release`);
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.bag.status).toBe(BagStatus.AVAILABLE);

    // 4. Inventory Official demo account logs in, verifies stock, reserves unit via FEFO, and marks taken (ISSUED / FULFILLED)
    const invAgent = request.agent(app);
    expect(
      (
        await invAgent
          .post('/api/auth/login')
          .send({ username: 'inventory.demo', password: 'InventoryDemo123!' })
      ).status,
    ).toBe(200);

    const invSummaryBefore = await invAgent.get('/api/inventory/summary');
    expect(invSummaryBefore.status).toBe(200);
    expect(invSummaryBefore.body.totalAvailableUnits).toBe(1);

    const reqCreate = await invAgent.post('/api/inventory/requests').send({
      bloodType: BloodType.O_POS,
      quantity: 1,
      requesterType: RequesterType.HOSPITAL,
      requesterName: 'Dr. Samuel Chen',
      contactPhone: '+15554443322',
      facilityName: 'City Trauma Center',
      urgency: RequestUrgency.EMERGENCY,
    });
    expect(reqCreate.status).toBe(201);
    expect(reqCreate.body.request.status).toBe(RequestStatus.RESERVED);
    expect(reqCreate.body.request.assignedBagCodes).toEqual([bagCode]);
    const requestId = reqCreate.body.request.id as string;

    const reqFulfill = await invAgent.post(`/api/inventory/requests/${requestId}/fulfill`);
    expect(reqFulfill.status).toBe(200);
    expect(reqFulfill.body.request.status).toBe(RequestStatus.FULFILLED);
    expect(reqFulfill.body.request.assignedBagCodes).toEqual([bagCode]);

    const bagSearch = await invAgent.get(`/api/inventory/bags?bagCode=${encodeURIComponent(bagCode)}`);
    expect(bagSearch.status).toBe(200);
    expect(bagSearch.body.bags[0].status).toBe(BagStatus.ISSUED);

    // 5. Admin verifies full end-to-end audit trail across dashboard and oversight endpoints
    const adminDashboard = await adminAgent.get('/api/admin/dashboard');
    expect(adminDashboard.status).toBe(200);
    expect(adminDashboard.body).toMatchObject({
      totalDonations: 1,
      totalScreenings: 1,
      eligibleScreenings: 1,
      eligibilityRate: 100,
      safeLabTests: 1,
      contaminatedLabTests: 0,
      activeStaffCount: 4,
      totalAvailableUnits: 0,
      totalReservedUnits: 0,
      requests: {
        reserved: 0,
        fulfilled: 1,
        cancelled: 0,
      },
    });

    const auditScreenings = await adminAgent.get('/api/admin/screenings');
    expect(auditScreenings.status).toBe(200);
    expect(auditScreenings.body.items[0]).toMatchObject({
      donorName: 'Elena Alvarez',
      screenedByName: 'Maya Nurse',
      isEligible: true,
      bagCode,
    });

    const auditLabTests = await adminAgent.get('/api/admin/lab-tests');
    expect(auditLabTests.status).toBe(200);
    expect(auditLabTests.body.items[0]).toMatchObject({
      bagCode,
      confirmedBloodType: BloodType.O_POS,
      testedByName: 'Leo LabTech',
      bagStatus: BagStatus.ISSUED,
      isSafe: true,
    });

    const auditRequests = await adminAgent.get('/api/admin/requests');
    expect(auditRequests.status).toBe(200);
    expect(auditRequests.body.items[0]).toMatchObject({
      requesterName: 'Dr. Samuel Chen',
      createdByName: 'Nora Inventory',
      fulfilledByName: 'Nora Inventory',
      status: RequestStatus.FULFILLED,
      assignedBagCodes: [bagCode],
    });
  });
});

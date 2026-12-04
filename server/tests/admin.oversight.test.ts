import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
import { hashPassword } from '../src/utils/password.js';

interface MockEmployee {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  role: EmployeeRole;
  isActive: boolean;
}

interface MockDonor {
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

interface MockScreening {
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

interface MockBag {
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

interface MockLabTest {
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

interface MockBloodRequest {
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

function createAdminOversightPrisma(employees: MockEmployee[]) {
  const [, nurseEmp, labEmp, invEmp] = employees;
  if (!nurseEmp || !labEmp || !invEmp) {
    throw new Error('Missing seeded mock employees');
  }

  const donors: MockDonor[] = [
    {
      id: 'd1000000-0000-4000-8000-000000000001',
      fullName: 'Grace Donor',
      phone: '+15551001001',
      nationalId: null,
      dateOfBirth: new Date('1992-03-15T00:00:00Z'),
      gender: Gender.FEMALE,
      address: null,
      preliminaryBloodType: BloodType.O_POS,
      createdAt: new Date('2026-12-01T08:00:00Z'),
    },
    {
      id: 'd1000000-0000-4000-8000-000000000002',
      fullName: 'Ben Deferred',
      phone: '+15552002002',
      nationalId: null,
      dateOfBirth: new Date('1990-07-20T00:00:00Z'),
      gender: Gender.MALE,
      address: null,
      preliminaryBloodType: BloodType.A_POS,
      createdAt: new Date('2026-12-02T09:00:00Z'),
    },
  ];

  const [graceDonor, benDonor] = donors as [MockDonor, MockDonor];

  const screenings: MockScreening[] = [
    {
      id: 's1000000-0000-4000-8000-000000000001',
      donorId: graceDonor.id,
      screenedById: nurseEmp.id,
      weightKg: 62,
      hemoglobin: 13.5,
      systolicBp: 118,
      diastolicBp: 76,
      pulse: 72,
      temperatureC: 36.7,
      questionnairePassed: true,
      isEligible: true,
      deferralReasons: [],
      screenedAt: new Date('2026-12-02T10:00:00Z'),
    },
    {
      id: 's1000000-0000-4000-8000-000000000002',
      donorId: benDonor.id,
      screenedById: nurseEmp.id,
      weightKg: 44,
      hemoglobin: 14.0,
      systolicBp: 120,
      diastolicBp: 80,
      pulse: 70,
      temperatureC: 36.6,
      questionnairePassed: true,
      isEligible: false,
      deferralReasons: ['Weight 44 kg is below minimum 50 kg'],
      screenedAt: new Date('2026-12-03T10:00:00Z'),
    },
  ];

  const [graceScreening] = screenings as [MockScreening, MockScreening];

  const futureExpiry = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
  const pastExpiry = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

  const requests: MockBloodRequest[] = [
    {
      id: 'r1000000-0000-4000-8000-000000000001',
      bloodType: BloodType.O_POS,
      quantity: 1,
      requesterType: RequesterType.HOSPITAL,
      requesterName: 'Dr. Rivera',
      contactPhone: '+15559990001',
      facilityName: 'Metro General',
      patientRef: 'P-100',
      urgency: RequestUrgency.URGENT,
      notes: null,
      status: RequestStatus.RESERVED,
      createdById: invEmp.id,
      fulfilledById: null,
      createdAt: new Date('2026-12-03T14:00:00Z'),
      fulfilledAt: null,
    },
    {
      id: 'r1000000-0000-4000-8000-000000000002',
      bloodType: BloodType.A_POS,
      quantity: 1,
      requesterType: RequesterType.CLINIC,
      requesterName: 'Dr. Lin',
      contactPhone: '+15559990002',
      facilityName: 'North Clinic',
      patientRef: null,
      urgency: RequestUrgency.ROUTINE,
      notes: null,
      status: RequestStatus.FULFILLED,
      createdById: invEmp.id,
      fulfilledById: invEmp.id,
      createdAt: new Date('2026-12-01T14:00:00Z'),
      fulfilledAt: new Date('2026-12-01T16:00:00Z'),
    },
  ];

  const [reservedReq] = requests as [MockBloodRequest, MockBloodRequest];

  const bags: MockBag[] = [
    {
      id: 'b1000000-0000-4000-8000-000000000001',
      bagCode: 'BB-20261202-0001',
      donorId: graceDonor.id,
      screeningId: graceScreening.id,
      collectedById: nurseEmp.id,
      bloodType: BloodType.O_POS,
      volumeMl: 450,
      status: BagStatus.AVAILABLE,
      collectedAt: new Date('2026-12-02T10:30:00Z'),
      expiresAt: futureExpiry,
      requestId: null,
      discardReason: null,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000002',
      bagCode: 'BB-20261202-0002',
      donorId: graceDonor.id,
      screeningId: 's1000000-0000-4000-8000-000000000099',
      collectedById: nurseEmp.id,
      bloodType: BloodType.O_POS,
      volumeMl: 450,
      status: BagStatus.RESERVED,
      collectedAt: new Date('2026-12-02T11:30:00Z'),
      expiresAt: futureExpiry,
      requestId: reservedReq.id,
      discardReason: null,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000003',
      bagCode: 'BB-20261120-0003',
      donorId: graceDonor.id,
      screeningId: 's1000000-0000-4000-8000-000000000098',
      collectedById: nurseEmp.id,
      bloodType: BloodType.O_POS,
      volumeMl: 450,
      status: BagStatus.AVAILABLE, // expired, must be excluded from stock count
      collectedAt: new Date('2026-10-20T11:30:00Z'),
      expiresAt: pastExpiry,
      requestId: null,
      discardReason: null,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000004',
      bagCode: 'BB-20261203-0004',
      donorId: graceDonor.id,
      screeningId: 's1000000-0000-4000-8000-000000000097',
      collectedById: nurseEmp.id,
      bloodType: BloodType.A_POS,
      volumeMl: 450,
      status: BagStatus.CONTAMINATED,
      collectedAt: new Date('2026-12-03T11:30:00Z'),
      expiresAt: futureExpiry,
      requestId: null,
      discardReason: null,
    },
    {
      id: 'b1000000-0000-4000-8000-000000000005',
      bagCode: 'BB-20261204-0005',
      donorId: graceDonor.id,
      screeningId: 's1000000-0000-4000-8000-000000000096',
      collectedById: nurseEmp.id,
      bloodType: null,
      volumeMl: 450,
      status: BagStatus.PENDING_TEST,
      collectedAt: new Date('2026-12-04T08:30:00Z'),
      expiresAt: futureExpiry,
      requestId: null,
      discardReason: null,
    },
  ];

  const [availBag, , , contamBag] = bags as [MockBag, MockBag, MockBag, MockBag, MockBag];

  const labTests: MockLabTest[] = [
    {
      id: 'l1000000-0000-4000-8000-000000000001',
      bloodBagId: availBag.id,
      testedById: labEmp.id,
      confirmedBloodType: BloodType.O_POS,
      hivResult: ReactiveResult.NON_REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.NON_REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.NEGATIVE,
      visualCheckPassed: true,
      isSafe: true,
      problems: [],
      notes: null,
      testedAt: new Date('2026-12-02T12:00:00Z'),
    },
    {
      id: 'l1000000-0000-4000-8000-000000000002',
      bloodBagId: contamBag.id,
      testedById: labEmp.id,
      confirmedBloodType: BloodType.A_POS,
      hivResult: ReactiveResult.REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.NON_REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.NEGATIVE,
      visualCheckPassed: true,
      isSafe: false,
      problems: ['HIV test is REACTIVE'],
      notes: 'Reactive ELISA',
      testedAt: new Date('2026-12-03T12:00:00Z'),
    },
  ];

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

  let seq = 50;
  const nextUuid = (prefix: string) => `${prefix}000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`;

  function matchesScreeningWhere(row: MockScreening, where?: Record<string, unknown>): boolean {
    if (!where) return true;
    if (where.isEligible !== undefined && row.isEligible !== where.isEligible) return false;
    if (Array.isArray(where.OR)) {
      const donor = donors.find((d) => d.id === row.donorId);
      const nurse = employees.find((e) => e.id === row.screenedById);
      const bag = bags.find((b) => b.screeningId === row.id);
      const termObj = where.OR[0] as { donor?: { fullName?: { contains?: string } } };
      const term = (termObj?.donor?.fullName?.contains ?? '').toLowerCase();
      return (
        (donor?.fullName.toLowerCase().includes(term) ?? false) ||
        (donor?.phone.toLowerCase().includes(term) ?? false) ||
        (nurse?.fullName.toLowerCase().includes(term) ?? false) ||
        (bag?.bagCode.toLowerCase().includes(term) ?? false)
      );
    }
    return true;
  }

  function matchesLabWhere(row: MockLabTest, where?: Record<string, unknown>): boolean {
    if (!where) return true;
    if (where.isSafe !== undefined && row.isSafe !== where.isSafe) return false;
    if (where.confirmedBloodType !== undefined && row.confirmedBloodType !== where.confirmedBloodType)
      return false;
    if (Array.isArray(where.OR)) {
      const bag = bags.find((b) => b.id === row.bloodBagId);
      const tech = employees.find((e) => e.id === row.testedById);
      const termObj = where.OR[0] as { bloodBag?: { bagCode?: { contains?: string } } };
      const term = (termObj?.bloodBag?.bagCode?.contains ?? '').toLowerCase();
      return (
        (bag?.bagCode.toLowerCase().includes(term) ?? false) ||
        (tech?.fullName.toLowerCase().includes(term) ?? false)
      );
    }
    return true;
  }

  function matchesRequestWhere(row: MockBloodRequest, where?: Record<string, unknown>): boolean {
    if (!where) return true;
    if (where.status !== undefined && row.status !== where.status) return false;
    if (where.bloodType !== undefined && row.bloodType !== where.bloodType) return false;
    if (Array.isArray(where.OR)) {
      const linkedBags = bags.filter((b) => b.requestId === row.id);
      const termObj = where.OR[0] as { requesterName?: { contains?: string } };
      const term = (termObj?.requesterName?.contains ?? '').toLowerCase();
      return (
        row.requesterName.toLowerCase().includes(term) ||
        row.contactPhone.toLowerCase().includes(term) ||
        (row.facilityName?.toLowerCase().includes(term) ?? false) ||
        linkedBags.some((b) => b.bagCode.toLowerCase().includes(term))
      );
    }
    return true;
  }

  const clientApi = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    employee: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) return employees.find((e) => e.id === where.id) ?? null;
        if (where.username) return employees.find((e) => e.username === where.username) ?? null;
        return null;
      }),
      count: vi.fn(async ({ where }: { where?: { isActive?: boolean } } = {}) =>
        employees.filter((e) => (where?.isActive !== undefined ? e.isActive === where.isActive : true))
          .length,
      ),
    },
    donor: {
      create: vi.fn(async ({ data }: { data: Omit<MockDonor, 'id' | 'createdAt'> }) => {
        const created: MockDonor = { ...data, id: nextUuid('d'), createdAt: new Date() };
        donors.push(created);
        return created;
      }),
    },
    donorScreening: {
      count: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) =>
        screenings.filter((s) => matchesScreeningWhere(s, where)).length,
      ),
      findMany: vi.fn(
        async ({
          where,
          skip = 0,
          take = 20,
        }: {
          where?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) => {
          const filtered = screenings
            .filter((s) => matchesScreeningWhere(s, where))
            .sort((a, b) => b.screenedAt.getTime() - a.screenedAt.getTime())
            .slice(skip, skip + take);
          return filtered.map((s) => ({
            ...s,
            donor: donors.find((d) => d.id === s.donorId)!,
            screenedBy: employees.find((e) => e.id === s.screenedById)!,
            bloodBag: bags.find((b) => b.screeningId === s.id) ?? null,
          }));
        },
      ),
      create: vi.fn(async ({ data }: { data: Omit<MockScreening, 'id' | 'screenedAt'> }) => {
        const created: MockScreening = { ...data, id: nextUuid('s'), screenedAt: new Date() };
        screenings.push(created);
        return created;
      }),
    },
    bloodBag: {
      count: vi.fn(async () => bags.length),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const bag = bags.find((b) => b.id === where.id);
        if (!bag) return null;
        return {
          ...bag,
          labTest: labTests.find((t) => t.bloodBagId === bag.id) ?? null,
        };
      }),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where?: { status?: { in?: BagStatus[] }; expiresAt?: { gt?: Date } };
        } = {}) => {
          return bags.filter((b) => {
            if (where?.status?.in && !where.status.in.includes(b.status)) return false;
            if (where?.expiresAt?.gt && !(b.expiresAt > where.expiresAt.gt)) return false;
            return b.bloodType !== null;
          });
        },
      ),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockBag> }) => {
          const idx = bags.findIndex((b) => b.id === where.id);
          const existing = bags[idx];
          if (!existing) throw new Error('Mock bag not found');
          const updated: MockBag = { ...existing, ...data };
          bags[idx] = updated;
          return updated;
        },
      ),
    },
    labTest: {
      count: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) =>
        labTests.filter((t) => matchesLabWhere(t, where)).length,
      ),
      findMany: vi.fn(
        async ({
          where,
          skip = 0,
          take = 20,
        }: {
          where?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) => {
          const filtered = labTests
            .filter((t) => matchesLabWhere(t, where))
            .sort((a, b) => b.testedAt.getTime() - a.testedAt.getTime())
            .slice(skip, skip + take);
          return filtered.map((t) => ({
            ...t,
            bloodBag: bags.find((b) => b.id === t.bloodBagId)!,
            testedBy: employees.find((e) => e.id === t.testedById)!,
          }));
        },
      ),
      create: vi.fn(async ({ data }: { data: Omit<MockLabTest, 'id' | 'testedAt'> }) => {
        const created: MockLabTest = { ...data, id: nextUuid('l'), testedAt: new Date() };
        labTests.push(created);
        return created;
      }),
    },
    bloodRequest: {
      count: vi.fn(async ({ where }: { where?: Record<string, unknown> } = {}) =>
        requests.filter((r) => matchesRequestWhere(r, where)).length,
      ),
      findMany: vi.fn(
        async ({
          where,
          skip = 0,
          take = 20,
        }: {
          where?: Record<string, unknown>;
          skip?: number;
          take?: number;
        } = {}) => {
          const filtered = requests
            .filter((r) => matchesRequestWhere(r, where))
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(skip, skip + take);
          return filtered.map((r) => ({
            ...r,
            createdBy: employees.find((e) => e.id === r.createdById)!,
            fulfilledBy: r.fulfilledById
              ? (employees.find((e) => e.id === r.fulfilledById) ?? null)
              : null,
            allocatedBags: bags.filter((b) => b.requestId === r.id),
          }));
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
      update: vi.fn(
        async ({ data }: { data: Partial<DonorScreeningStandard> }) => {
          screeningStandard = { ...screeningStandard, ...data, updatedAt: new Date() };
          return {
            ...screeningStandard,
            updatedBy: screeningStandard.updatedById
              ? (employees.find((e) => e.id === screeningStandard.updatedById) ?? null)
              : null,
          };
        },
      ),
      create: vi.fn(async ({ data }: { data: Partial<DonorScreeningStandard> }) => {
        screeningStandard = { ...screeningStandard, ...data, updatedAt: new Date() };
        return {
          ...screeningStandard,
          updatedBy: screeningStandard.updatedById
            ? (employees.find((e) => e.id === screeningStandard.updatedById) ?? null)
            : null,
        };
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
    },
  };

  return {
    ...clientApi,
    $transaction: vi.fn(async (fn: (tx: typeof clientApi) => Promise<unknown>) => fn(clientApi)),
  } as unknown as PrismaClient;
}

describe('Phase 7.1 Admin Oversight & Clinical Standards Backend', () => {
  let employees: MockEmployee[];
  let prisma: PrismaClient;

  beforeEach(async () => {
    const passwordHash = await hashPassword('Password123!');
    employees = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'System Admin',
        username: 'admin1',
        passwordHash,
        role: EmployeeRole.ADMIN,
        isActive: true,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        fullName: 'Alice Nurse',
        username: 'nurse1',
        passwordHash,
        role: EmployeeRole.COLLECTION_NURSE,
        isActive: true,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        fullName: 'Bob LabTech',
        username: 'lab1',
        passwordHash,
        role: EmployeeRole.LAB_TECHNICIAN,
        isActive: true,
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        fullName: 'Carol Inventory',
        username: 'inv1',
        passwordHash,
        role: EmployeeRole.INVENTORY_OFFICIAL,
        isActive: true,
      },
    ];
    prisma = createAdminOversightPrisma(employees);
  });

  async function loginAgent(app: ReturnType<typeof createApp>, username: string) {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username, password: 'Password123!' });
    return agent;
  }

  it('rejects unauthenticated (401) and non-admin (403) requests on oversight and standards routes', async () => {
    const app = createApp({ prisma });
    expect((await request(app).get('/api/admin/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/admin/standards')).status).toBe(401);

    const nurseAgent = await loginAgent(app, 'nurse1');
    expect((await nurseAgent.get('/api/admin/dashboard')).status).toBe(403);
    expect((await nurseAgent.get('/api/admin/screenings')).status).toBe(403);
    expect((await nurseAgent.get('/api/admin/lab-tests')).status).toBe(403);
    expect((await nurseAgent.get('/api/admin/requests')).status).toBe(403);
    expect((await nurseAgent.get('/api/admin/standards')).status).toBe(403);
  });

  it('computes accurate dashboard metrics and excludes expired stock', async () => {
    const app = createApp({ prisma });
    const adminAgent = await loginAgent(app, 'admin1');

    const res = await adminAgent.get('/api/admin/dashboard');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      totalDonations: 5,
      totalScreenings: 2,
      eligibleScreenings: 1,
      eligibilityRate: 50,
      safeLabTests: 1,
      contaminatedLabTests: 1,
      activeStaffCount: 4,
      totalAvailableUnits: 1, // expired BB-20261120-0003 is excluded
      totalReservedUnits: 1,
      requests: {
        reserved: 1,
        fulfilled: 1,
        cancelled: 0,
      },
    });

    const oPos = (res.body.stockByBloodType as Array<{ bloodType: string; availableCount: number; reservedCount: number; isLowStock: boolean }>).find(
      (b) => b.bloodType === BloodType.O_POS,
    );
    expect(oPos).toEqual({
      bloodType: BloodType.O_POS,
      availableCount: 1,
      reservedCount: 1,
      isLowStock: true,
    });
  });

  it('filters screenings, lab tests, and blood requests with pagination', async () => {
    const app = createApp({ prisma });
    const adminAgent = await loginAgent(app, 'admin1');

    const deferredRes = await adminAgent.get('/api/admin/screenings?eligibility=DEFERRED');
    expect(deferredRes.status).toBe(200);
    expect(deferredRes.body.total).toBe(1);
    expect(deferredRes.body.items[0].donorName).toBe('Ben Deferred');

    const contamRes = await adminAgent.get('/api/admin/lab-tests?safety=CONTAMINATED');
    expect(contamRes.status).toBe(200);
    expect(contamRes.body.total).toBe(1);
    expect(contamRes.body.items[0].bagCode).toBe('BB-20261203-0004');

    const reqRes = await adminAgent.get('/api/admin/requests?status=RESERVED&search=BB-20261202-0002');
    expect(reqRes.status).toBe(200);
    expect(reqRes.body.total).toBe(1);
    expect(reqRes.body.items[0].requesterName).toBe('Dr. Rivera');
  });

  it('validates and updates clinical standards, immediately affecting Nurse and Lab evaluations', async () => {
    const app = createApp({ prisma });
    const adminAgent = await loginAgent(app, 'admin1');
    const nurseAgent = await loginAgent(app, 'nurse1');
    const labAgent = await loginAgent(app, 'lab1');

    // Invalid clinical bounds rejected with 400
    const badRes = await adminAgent.put('/api/admin/standards').send({
      screeningStandard: {
        minAge: 28,
        maxAge: 20, // invalid (< minAge)
        minWeightKg: 50,
        minHemoglobinMale: 13,
        minHemoglobinFemale: 12.5,
        minSystolicBp: 90,
        maxSystolicBp: 180,
        minDiastolicBp: 60,
        maxDiastolicBp: 100,
        minPulse: 50,
        maxPulse: 100,
        minTempC: 36,
        maxTempC: 37.5,
      },
      labStandard: {
        requireHivNegative: true,
        requireHbvNegative: true,
        requireHcvNegative: true,
        requireSyphilisNegative: true,
        requireMalariaNegative: true,
        requireVisualPass: true,
        defaultShelfLifeDays: 35,
        lowStockThreshold: 5,
      },
    });
    expect(badRes.status).toBe(400);

    // Raise minWeightKg to 60 and relax requireHcvNegative to false
    const updateRes = await adminAgent.put('/api/admin/standards').send({
      screeningStandard: {
        minAge: 18,
        maxAge: 65,
        minWeightKg: 60,
        minHemoglobinMale: 13,
        minHemoglobinFemale: 12.5,
        minSystolicBp: 90,
        maxSystolicBp: 180,
        minDiastolicBp: 60,
        maxDiastolicBp: 100,
        minPulse: 50,
        maxPulse: 100,
        minTempC: 36,
        maxTempC: 37.5,
      },
      labStandard: {
        requireHivNegative: true,
        requireHbvNegative: true,
        requireHcvNegative: false,
        requireSyphilisNegative: true,
        requireMalariaNegative: true,
        requireVisualPass: true,
        defaultShelfLifeDays: 21,
        lowStockThreshold: 8,
      },
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.screeningStandard.updatedById).toBe(employees[0]!.id);
    expect(updateRes.body.labStandard.lowStockThreshold).toBe(8);

    // Subsequent nurse screening with 55 kg (< new 60 kg minimum) is now deferred
    const screeningRes = await nurseAgent.post('/api/nurse/screenings').send({
      fullName: 'Test Donor',
      phone: '+15553334444',
      dateOfBirth: '1994-05-10',
      gender: Gender.MALE,
      weightKg: 55,
      hemoglobin: 14.2,
      systolicBp: 120,
      diastolicBp: 78,
      pulse: 72,
      temperatureC: 36.7,
      questionnairePassed: true,
    });
    expect(screeningRes.status).toBe(201);
    expect(screeningRes.body.isEligible).toBe(false);
    expect(screeningRes.body.deferralReasons[0]).toContain('60');

    // Subsequent lab test on PENDING_TEST bag uses updated requireHcvNegative=false
    const labRes = await labAgent.post('/api/lab/tests').send({
      bloodBagId: 'b1000000-0000-4000-8000-000000000005',
      confirmedBloodType: BloodType.O_POS,
      hivResult: ReactiveResult.NON_REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.NEGATIVE,
      visualCheckPassed: true,
    });
    expect(labRes.status).toBe(201);
    expect(labRes.body.result.isSafe).toBe(true);
  });
});

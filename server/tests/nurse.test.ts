import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DonorScreeningStandard, LabTestStandard, PrismaClient } from '@prisma/client';
import { BagStatus, EmployeeRole, Gender } from '@bloodbank/shared';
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
  preliminaryBloodType: string | null;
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
  bloodType: null;
  volumeMl: number;
  status: BagStatus;
  collectedAt: Date;
  expiresAt: Date;
}

const DEFAULT_SCREENING_STANDARD: DonorScreeningStandard = {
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

const DEFAULT_LAB_STANDARD: LabTestStandard = {
  id: 'default',
  requireHivNegative: true,
  requireHbvNegative: true,
  requireHcvNegative: true,
  requireSyphilisNegative: true,
  requireMalariaNegative: true,
  requireVisualPass: true,
  defaultShelfLifeDays: 42,
  lowStockThreshold: 5,
  updatedById: null,
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

function createNurseTestPrisma(employees: MockEmployee[]) {
  const donors: MockDonor[] = [];
  const screenings: MockScreening[] = [];
  const bags: MockBag[] = [];
  let seq = 1;

  const nextUuid = () => {
    const suffix = String(seq++).padStart(12, '0');
    return `aaaaaaaa-aaaa-4aaa-8aaa-${suffix}`;
  };

  const txClient = {
    donor: {
      create: vi.fn(async ({ data }: { data: Omit<MockDonor, 'id' | 'createdAt'> }) => {
        const created: MockDonor = { ...data, id: nextUuid(), createdAt: new Date() };
        donors.push(created);
        return created;
      }),
    },
    donorScreening: {
      create: vi.fn(async ({ data }: { data: Omit<MockScreening, 'id' | 'screenedAt'> }) => {
        const created: MockScreening = { ...data, id: nextUuid(), screenedAt: new Date() };
        screenings.push(created);
        return created;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const found = screenings.find((s) => s.id === where.id);
        if (!found) return null;
        const linkedBag = bags.find((b) => b.screeningId === found.id) ?? null;
        return { ...found, bloodBag: linkedBag ? { id: linkedBag.id } : null };
      }),
    },
    labTestStandard: {
      findFirst: vi.fn(async () => DEFAULT_LAB_STANDARD),
    },
    bloodBag: {
      create: vi.fn(async ({ data }: { data: Omit<MockBag, 'id'> }) => {
        const created: MockBag = { ...data, id: nextUuid() };
        bags.push(created);
        return created;
      }),
    },
  };

  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(async (fn: (tx: typeof txClient) => Promise<unknown>) => fn(txClient)),
    employee: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) return employees.find((e) => e.id === where.id) ?? null;
        if (where.username) return employees.find((e) => e.username === where.username) ?? null;
        return null;
      }),
    },
    donorScreeningStandard: {
      findFirst: vi.fn(async () => DEFAULT_SCREENING_STANDARD),
    },
    donorScreening: {
      count: vi.fn(async () => screenings.length),
    },
    bloodBag: {
      count: vi.fn(async () => bags.length),
      findMany: vi.fn(async () => [...bags]),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return bags.find((b) => b.id === where.id) ?? null;
      }),
    },
  } as unknown as PrismaClient;

  return { prisma, donors, screenings, bags };
}

const VALID_SCREENING_PAYLOAD = {
  fullName: 'Jane Donor',
  phone: '+15551234567',
  dateOfBirth: '1995-05-10',
  gender: Gender.FEMALE,
  weightKg: 60,
  hemoglobin: 13.0,
  systolicBp: 118,
  diastolicBp: 76,
  pulse: 72,
  temperatureC: 36.7,
  questionnairePassed: true,
};

describe('Phase 4.1 Nurse Backend Services & Endpoints', () => {
  let employees: MockEmployee[];

  beforeEach(async () => {
    const passwordHash = await hashPassword('Password123!');
    employees = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'Alice Nurse',
        username: 'nurse1',
        passwordHash,
        role: EmployeeRole.COLLECTION_NURSE,
        isActive: true,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        fullName: 'Sam Lab',
        username: 'lab1',
        passwordHash,
        role: EmployeeRole.LAB_TECHNICIAN,
        isActive: true,
      },
    ];
  });

  async function loginAs(app: ReturnType<typeof createApp>, username: string) {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username, password: 'Password123!' });
    return agent;
  }

  it('rejects unauthenticated requests (401) and non-nurse roles (403)', async () => {
    const { prisma } = createNurseTestPrisma(employees);
    const app = createApp({ prisma });

    const unauth = await request(app).post('/api/nurse/screenings').send(VALID_SCREENING_PAYLOAD);
    expect(unauth.status).toBe(401);

    const labAgent = await loginAs(app, 'lab1');
    const forbidden = await labAgent.post('/api/nurse/screenings').send(VALID_SCREENING_PAYLOAD);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });

  it('evaluates eligible donor screening server-side and returns isEligible: true', async () => {
    const { prisma } = createNurseTestPrisma(employees);
    const app = createApp({ prisma });
    const nurseAgent = await loginAs(app, 'nurse1');

    const res = await nurseAgent.post('/api/nurse/screenings').send(VALID_SCREENING_PAYLOAD);
    expect(res.status).toBe(201);
    expect(res.body.isEligible).toBe(true);
    expect(res.body.deferralReasons).toEqual([]);
    expect(res.body.screeningId).toBeDefined();
    expect(res.body.donorId).toBeDefined();
  });

  it('defers ineligible vitals and ignores client-supplied isEligible: true overrides', async () => {
    const { prisma, screenings } = createNurseTestPrisma(employees);
    const app = createApp({ prisma });
    const nurseAgent = await loginAs(app, 'nurse1');

    const res = await nurseAgent.post('/api/nurse/screenings').send({
      ...VALID_SCREENING_PAYLOAD,
      weightKg: 45,
      hemoglobin: 10.5,
      systolicBp: 195,
      questionnairePassed: false,
      isEligible: true, // malicious client override must be ignored
    });

    expect(res.status).toBe(201);
    expect(res.body.isEligible).toBe(false);
    expect(res.body.deferralReasons.length).toBeGreaterThanOrEqual(4);
    expect(screenings[0]?.isEligible).toBe(false);
  });

  it('enforces gender-specific hemoglobin thresholds', async () => {
    const { prisma } = createNurseTestPrisma(employees);
    const app = createApp({ prisma });
    const nurseAgent = await loginAs(app, 'nurse1');

    // 12.6 g/dL passes for FEMALE (min 12.5) but fails for MALE (min 13.0)
    const femaleRes = await nurseAgent.post('/api/nurse/screenings').send({
      ...VALID_SCREENING_PAYLOAD,
      gender: Gender.FEMALE,
      hemoglobin: 12.6,
    });
    expect(femaleRes.body.isEligible).toBe(true);

    const maleRes = await nurseAgent.post('/api/nurse/screenings').send({
      ...VALID_SCREENING_PAYLOAD,
      gender: Gender.MALE,
      hemoglobin: 12.6,
    });
    expect(maleRes.body.isEligible).toBe(false);
    expect(maleRes.body.deferralReasons[0]).toMatch(/Hemoglobin/i);
  });

  it('logs collection once for eligible screening, computes expiresAt, and blocks duplicates & ineligible screenings', async () => {
    const { prisma } = createNurseTestPrisma(employees);
    const app = createApp({ prisma });
    const nurseAgent = await loginAs(app, 'nurse1');

    const eligibleRes = await nurseAgent.post('/api/nurse/screenings').send(VALID_SCREENING_PAYLOAD);
    const screeningId = eligibleRes.body.screeningId as string;

    const collectRes = await nurseAgent
      .post('/api/nurse/collections')
      .send({ screeningId, volumeMl: 450 });
    expect(collectRes.status).toBe(201);
    expect(collectRes.body.label.bagCode).toMatch(/^BB-\d{8}-[A-HJ-NP-Z2-9]{6}$/);
    expect(collectRes.body.label.status).toBe(BagStatus.PENDING_TEST);
    expect(collectRes.body.label.volumeMl).toBe(450);

    // Shelf life = 42 days from DEFAULT_LAB_STANDARD
    const collectedMs = new Date(collectRes.body.label.collectedAt as string).getTime();
    const expiresMs = new Date(collectRes.body.label.expiresAt as string).getTime();
    expect(Math.round((expiresMs - collectedMs) / (24 * 60 * 60 * 1000))).toBe(42);

    // Label omits donor PII and screening clinical history
    expect(collectRes.body.label.phone).toBeUndefined();
    expect(collectRes.body.label.hemoglobin).toBeUndefined();

    // Duplicate collection for same screeningId rejected with 409
    const dupRes = await nurseAgent
      .post('/api/nurse/collections')
      .send({ screeningId, volumeMl: 450 });
    expect(dupRes.status).toBe(409);

    // Fetch label by bagId
    const labelRes = await nurseAgent.get(
      `/api/nurse/collections/${collectRes.body.label.bagId as string}`,
    );
    expect(labelRes.status).toBe(200);
    expect(labelRes.body.label.bagCode).toBe(collectRes.body.label.bagCode);

    // Ineligible screening cannot log collection
    const ineligibleRes = await nurseAgent.post('/api/nurse/screenings').send({
      ...VALID_SCREENING_PAYLOAD,
      weightKg: 42,
    });
    const blockedCollect = await nurseAgent
      .post('/api/nurse/collections')
      .send({ screeningId: ineligibleRes.body.screeningId, volumeMl: 450 });
    expect(blockedCollect.status).toBe(409);
  });
});

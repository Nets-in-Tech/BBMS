import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LabTestStandard, PrismaClient } from '@prisma/client';
import {
  BagStatus,
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  ReactiveResult,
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
  discardReason: string | null;
  preliminaryBloodType: BloodType | null;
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

const DEFAULT_LAB_STANDARD: LabTestStandard = {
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

function createLabTestPrisma(employees: MockEmployee[], initialBags: MockBag[]) {
  const bags = [...initialBags];
  const labTests: MockLabTest[] = [];
  let seq = 1;
  const nextUuid = () => `cccccccc-cccc-4ccc-8ccc-${String(seq++).padStart(12, '0')}`;

  const hydrateBag = (b: MockBag) => ({
    ...b,
    donor: { preliminaryBloodType: b.preliminaryBloodType },
    labTest: labTests.find((t) => t.bloodBagId === b.id) ?? null,
  });

  const txClient = {
    bloodBag: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const found = bags.find((b) => b.id === where.id);
        return found ? hydrateBag(found) : null;
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<Pick<MockBag, 'bloodType' | 'status' | 'discardReason'>>;
        }) => {
          const idx = bags.findIndex((b) => b.id === where.id);
          const cur = bags[idx];
          if (!cur) throw new Error('Bag not found');
          const updated = { ...cur, ...data };
          bags[idx] = updated;
          return updated;
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; status: BagStatus };
          data: Partial<Pick<MockBag, 'status' | 'discardReason'>>;
        }) => {
          const idx = bags.findIndex((b) => b.id === where.id && b.status === where.status);
          if (idx === -1) return { count: 0 };
          bags[idx] = { ...bags[idx]!, ...data };
          return { count: 1 };
        },
      ),
    },
    labTestStandard: {
      findFirst: vi.fn(async () => DEFAULT_LAB_STANDARD),
    },
    labTest: {
      create: vi.fn(async ({ data }: { data: Omit<MockLabTest, 'id' | 'testedAt'> }) => {
        const created: MockLabTest = {
          ...data,
          id: nextUuid(),
          testedAt: new Date(),
        };
        labTests.push(created);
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
    bloodBag: {
      findMany: vi.fn(
        async (args?: {
          where?: { status?: BagStatus; bagCode?: { contains: string } };
        }) => {
          return bags
            .filter((b) => {
              if (args?.where?.status && b.status !== args.where.status) return false;
              if (
                args?.where?.bagCode?.contains &&
                !b.bagCode.toLowerCase().includes(args.where.bagCode.contains.toLowerCase())
              ) {
                return false;
              }
              return true;
            })
            .map(hydrateBag);
        },
      ),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const found = bags.find((b) => b.id === where.id);
        return found ? hydrateBag(found) : null;
      }),
    },
  } as unknown as PrismaClient;

  return { prisma, bags, labTests };
}

describe('Phase 5.1 Lab Technician Backend Services & Endpoints', () => {
  let employees: MockEmployee[];
  let initialBags: MockBag[];

  const BAG_1_ID = '550e8400-e29b-41d4-a716-446655440010';
  const BAG_2_ID = '550e8400-e29b-41d4-a716-446655440020';

  beforeEach(async () => {
    const passwordHash = await hashPassword('Password123!');
    employees = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'Sam Lab',
        username: 'lab1',
        passwordHash,
        role: EmployeeRole.LAB_TECHNICIAN,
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
    ];

    initialBags = [
      {
        id: BAG_1_ID,
        bagCode: 'BB-20261204-SAFE01',
        donorId: '99991111-0000-4000-8000-000000000000',
        screeningId: '88881111-0000-4000-8000-000000000000',
        collectedById: employees[1]!.id,
        bloodType: null,
        volumeMl: 450,
        status: BagStatus.PENDING_TEST,
        collectedAt: new Date('2026-12-04T10:00:00Z'),
        expiresAt: new Date('2027-01-08T10:00:00Z'),
        discardReason: null,
        preliminaryBloodType: BloodType.O_POS,
      },
      {
        id: BAG_2_ID,
        bagCode: 'BB-20261204-BAD002',
        donorId: '99992222-0000-4000-8000-000000000000',
        screeningId: '88882222-0000-4000-8000-000000000000',
        collectedById: employees[1]!.id,
        bloodType: null,
        volumeMl: 450,
        status: BagStatus.PENDING_TEST,
        collectedAt: new Date('2026-12-04T10:05:00Z'),
        expiresAt: new Date('2027-01-08T10:05:00Z'),
        discardReason: null,
        preliminaryBloodType: null,
      },
    ];
  });

  async function loginAs(app: ReturnType<typeof createApp>, username: string) {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username, password: 'Password123!' });
    return agent;
  }

  it('rejects unauthenticated (401) and non-lab roles (403)', async () => {
    const { prisma } = createLabTestPrisma(employees, initialBags);
    const app = createApp({ prisma });

    expect((await request(app).get('/api/lab/bags/pending')).status).toBe(401);

    const nurseAgent = await loginAs(app, 'nurse1');
    expect((await nurseAgent.get('/api/lab/bags/pending')).status).toBe(403);
  });

  it('lists pending bags with optional bagCode search filter', async () => {
    const { prisma } = createLabTestPrisma(employees, initialBags);
    const app = createApp({ prisma });
    const labAgent = await loginAs(app, 'lab1');

    const allRes = await labAgent.get('/api/lab/bags/pending');
    expect(allRes.status).toBe(200);
    expect(allRes.body.bags).toHaveLength(2);

    const searchRes = await labAgent.get('/api/lab/bags/pending?bagCode=SAFE01');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.bags).toHaveLength(1);
    expect(searchRes.body.bags[0].bagCode).toBe('BB-20261204-SAFE01');
  });

  it('marks safe bag, sets confirmedBloodType, releases to AVAILABLE, and rejects re-testing', async () => {
    const { prisma, bags } = createLabTestPrisma(employees, initialBags);
    const app = createApp({ prisma });
    const labAgent = await loginAs(app, 'lab1');

    const testRes = await labAgent.post('/api/lab/tests').send({
      bloodBagId: BAG_1_ID,
      confirmedBloodType: BloodType.O_POS,
      hivResult: ReactiveResult.NON_REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.NON_REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.NEGATIVE,
      visualCheckPassed: true,
    });

    expect(testRes.status).toBe(201);
    expect(testRes.body.result.isSafe).toBe(true);
    expect(testRes.body.result.problems).toEqual([]);
    expect(testRes.body.result.confirmedBloodType).toBe(BloodType.O_POS);

    const releaseRes = await labAgent.post(`/api/lab/bags/${BAG_1_ID}/release`);
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.bag.status).toBe(BagStatus.AVAILABLE);
    expect(bags[0]?.status).toBe(BagStatus.AVAILABLE);
    expect(bags[0]?.bloodType).toBe(BloodType.O_POS);

    // Re-testing an already tested/released bag is rejected
    const retestRes = await labAgent.post('/api/lab/tests').send({
      bloodBagId: BAG_1_ID,
      confirmedBloodType: BloodType.O_POS,
      hivResult: ReactiveResult.NON_REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.NON_REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.NEGATIVE,
      visualCheckPassed: true,
    });
    expect(retestRes.status).toBe(409);
  });

  it('locks contaminated bag, populates problems[], blocks release (409), and allows discard', async () => {
    const { prisma, bags } = createLabTestPrisma(employees, initialBags);
    const app = createApp({ prisma });
    const labAgent = await loginAs(app, 'lab1');

    const testRes = await labAgent.post('/api/lab/tests').send({
      bloodBagId: BAG_2_ID,
      confirmedBloodType: BloodType.A_POS,
      hivResult: ReactiveResult.REACTIVE,
      hbvResult: ReactiveResult.NON_REACTIVE,
      hcvResult: ReactiveResult.NON_REACTIVE,
      syphilisResult: ReactiveResult.NON_REACTIVE,
      malariaResult: BinaryTestResult.POSITIVE,
      visualCheckPassed: false,
    });

    expect(testRes.status).toBe(201);
    expect(testRes.body.result.isSafe).toBe(false);
    expect(testRes.body.result.bagStatus).toBe(BagStatus.CONTAMINATED);
    expect(testRes.body.result.problems).toEqual([
      'HIV screening reactive',
      'Malaria screening positive',
      'Visual / hemolysis inspection failed',
    ]);
    expect(bags[1]?.status).toBe(BagStatus.CONTAMINATED);

    // Releasing contaminated bag must fail with 409
    const releaseAttempt = await labAgent.post(`/api/lab/bags/${BAG_2_ID}/release`);
    expect(releaseAttempt.status).toBe(409);
    expect(bags[1]?.status).toBe(BagStatus.CONTAMINATED);

    // Discarding contaminated bag succeeds
    const discardRes = await labAgent
      .post(`/api/lab/bags/${BAG_2_ID}/discard`)
      .send({ reason: 'Reactive HIV and malaria screening' });
    expect(discardRes.status).toBe(200);
    expect(discardRes.body.bag.status).toBe(BagStatus.DISCARDED);
    expect(bags[1]?.status).toBe(BagStatus.DISCARDED);
  });
});

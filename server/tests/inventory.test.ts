import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LabTestStandard, PrismaClient } from '@prisma/client';
import {
  BagStatus,
  BloodType,
  EmployeeRole,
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

interface MockRequest {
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

const DEFAULT_LAB_STANDARD: LabTestStandard = {
  id: 'default',
  requireHivNegative: true,
  requireHbvNegative: true,
  requireHcvNegative: true,
  requireSyphilisNegative: true,
  requireMalariaNegative: true,
  requireVisualPass: true,
  defaultShelfLifeDays: 35,
  lowStockThreshold: 2,
  updatedById: null,
  updatedAt: new Date('2026-12-01T00:00:00Z'),
};

function createInventoryTestPrisma(
  employees: MockEmployee[],
  initialBags: MockBag[],
  options?: { yieldBeforeUpdate?: boolean },
) {
  const bags = initialBags.map((b) => ({ ...b }));
  let requests: MockRequest[] = [];
  let seq = 1;
  const nextUuid = () => `dddddddd-dddd-4ddd-8ddd-${String(seq++).padStart(12, '0')}`;

  function buildTxApi(txBags: MockBag[], txRequests: MockRequest[]) {
    return {
      bloodBag: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          return txBags.find((b) => b.id === where.id) ?? null;
        }),
        findMany: vi.fn(
          async (args?: {
            where?: {
              bloodType?: BloodType;
              status?: BagStatus;
              expiresAt?: { gt?: Date };
            };
            take?: number;
          }) => {
            const filtered = txBags
              .filter((b) => {
                if (args?.where?.bloodType && b.bloodType !== args.where.bloodType) return false;
                if (args?.where?.status && b.status !== args.where.status) return false;
                if (args?.where?.expiresAt?.gt && !(b.expiresAt > args.where.expiresAt.gt)) {
                  return false;
                }
                return true;
              })
              .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());

            if (options?.yieldBeforeUpdate) {
              // Simulate two concurrent requests reading the same candidate bag before either updates it
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            return args?.take ? filtered.slice(0, args.take) : filtered;
          },
        ),
        updateMany: vi.fn(
          async (args: {
            where: {
              id?: string | { in: string[] };
              status?: BagStatus;
              requestId?: string;
              expiresAt?: { gt?: Date };
            };
            data: Partial<Pick<MockBag, 'status' | 'requestId' | 'discardReason'>>;
          }) => {
            // Evaluate against the live committed bags array to simulate Postgres row-level locking
            const idList =
              typeof args.where.id === 'string'
                ? [args.where.id]
                : args.where.id?.in ?? undefined;
            let count = 0;
            for (const bag of bags) {
              if (idList && !idList.includes(bag.id)) continue;
              if (args.where.status && bag.status !== args.where.status) continue;
              if (args.where.requestId && bag.requestId !== args.where.requestId) continue;
              if (args.where.expiresAt?.gt && !(bag.expiresAt > args.where.expiresAt.gt)) continue;
              Object.assign(bag, args.data);
              count += 1;
            }
            return { count };
          },
        ),
      },
      bloodRequest: {
        create: vi.fn(
          async ({
            data,
          }: {
            data: Omit<MockRequest, 'id' | 'fulfilledById' | 'createdAt' | 'fulfilledAt'>;
          }) => {
            const created: MockRequest = {
              ...data,
              id: nextUuid(),
              fulfilledById: null,
              createdAt: new Date(),
              fulfilledAt: null,
            };
            txRequests.push(created);
            return created;
          },
        ),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          const found = txRequests.find((r) => r.id === where.id);
          if (!found) return null;
          return {
            ...found,
            allocatedBags: bags.filter((b) => b.requestId === found.id),
          };
        }),
        updateMany: vi.fn(
          async (args: {
            where: { id: string; status: RequestStatus };
            data: Partial<Pick<MockRequest, 'status' | 'fulfilledById' | 'fulfilledAt'>>;
          }) => {
            let count = 0;
            for (const reqRow of txRequests) {
              if (reqRow.id === args.where.id && reqRow.status === args.where.status) {
                Object.assign(reqRow, args.data);
                count += 1;
              }
            }
            return { count };
          },
        ),
      },
    };
  }

  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(async (fn: (tx: ReturnType<typeof buildTxApi>) => Promise<unknown>) => {
      const stagedBags = bags.map((b) => ({ ...b }));
      const stagedRequests = [...requests];
      const tx = buildTxApi(stagedBags, stagedRequests);
      const result = await fn(tx);
      // Commit staged request creations on success; rollback automatically on throw
      requests = stagedRequests;
      return result;
    }),
    employee: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) return employees.find((e) => e.id === where.id) ?? null;
        if (where.username) return employees.find((e) => e.username === where.username) ?? null;
        return null;
      }),
    },
    labTestStandard: {
      findFirst: vi.fn(async () => DEFAULT_LAB_STANDARD),
    },
    bloodBag: {
      findMany: vi.fn(
        async (args?: {
          where?: {
            status?: BagStatus | { in: BagStatus[] };
            bloodType?: BloodType;
            bagCode?: { contains: string };
          };
        }) => {
          return bags
            .filter((b) => {
              const st = args?.where?.status;
              if (typeof st === 'string' && b.status !== st) return false;
              if (typeof st === 'object' && st !== null && !st.in.includes(b.status)) return false;
              if (args?.where?.bloodType && b.bloodType !== args.where.bloodType) return false;
              if (
                args?.where?.bagCode?.contains &&
                !b.bagCode.toLowerCase().includes(args.where.bagCode.contains.toLowerCase())
              ) {
                return false;
              }
              return true;
            })
            .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
        },
      ),
      updateMany: vi.fn(
        async (args: {
          where: { status: BagStatus; expiresAt: { lte: Date } };
          data: { status: BagStatus };
        }) => {
          let count = 0;
          for (const b of bags) {
            if (b.status === args.where.status && b.expiresAt <= args.where.expiresAt.lte) {
              b.status = args.data.status;
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
    bloodRequest: {
      findMany: vi.fn(
        async (args?: {
          where?: {
            status?: RequestStatus;
            allocatedBags?: { some: { bagCode: { contains: string } } };
          };
        }) => {
          return requests
            .filter((r) => {
              if (args?.where?.status && r.status !== args.where.status) return false;
              const codeFilter = args?.where?.allocatedBags?.some.bagCode.contains;
              if (codeFilter) {
                const matchedBag = bags.some(
                  (b) =>
                    b.requestId === r.id &&
                    b.bagCode.toLowerCase().includes(codeFilter.toLowerCase()),
                );
                if (!matchedBag) return false;
              }
              return true;
            })
            .map((r) => ({
              ...r,
              allocatedBags: bags
                .filter((b) => b.requestId === r.id)
                .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime()),
            }));
        },
      ),
    },
  } as unknown as PrismaClient;

  return { prisma, getBags: () => bags, getRequests: () => requests };
}

const VALID_REQUEST_PAYLOAD = {
  bloodType: BloodType.O_POS,
  quantity: 1,
  requesterType: RequesterType.HOSPITAL,
  requesterName: 'Dr. Mensah',
  contactPhone: '+15559876543',
  facilityName: 'Central Hospital',
  urgency: RequestUrgency.URGENT,
};

describe('Phase 6.1 Inventory Backend Services & Atomic FEFO Allocation', () => {
  let employees: MockEmployee[];

  beforeEach(async () => {
    const passwordHash = await hashPassword('Password123!');
    employees = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'Ian Inventory',
        username: 'inv1',
        passwordHash,
        role: EmployeeRole.INVENTORY_OFFICIAL,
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

  function makeBag(overrides: Partial<MockBag> & { id: string; bagCode: string }): MockBag {
    return {
      donorId: '99990000-0000-4000-8000-000000000000',
      screeningId: '88880000-0000-4000-8000-000000000000',
      collectedById: '33330000-0000-4000-8000-000000000000',
      bloodType: BloodType.O_POS,
      volumeMl: 450,
      status: BagStatus.AVAILABLE,
      collectedAt: new Date(Date.now() - 5 * 86400_000),
      expiresAt: new Date(Date.now() + 20 * 86400_000),
      requestId: null,
      discardReason: null,
      ...overrides,
    };
  }

  it('enforces auth (401) and INVENTORY_OFFICIAL RBAC (403)', async () => {
    const { prisma } = createInventoryTestPrisma(employees, []);
    const app = createApp({ prisma });

    expect((await request(app).get('/api/inventory/summary')).status).toBe(401);

    const labAgent = await loginAs(app, 'lab1');
    expect((await labAgent.get('/api/inventory/summary')).status).toBe(403);
  });

  it('excludes non-available and expired bags from summary and flags low stock', async () => {
    const now = Date.now();
    const initialBags: MockBag[] = [
      makeBag({ id: 'b1', bagCode: 'BB-AVAIL-1', expiresAt: new Date(now + 4 * 86400_000) }), // expiring soon
      makeBag({ id: 'b2', bagCode: 'BB-AVAIL-2', expiresAt: new Date(now + 15 * 86400_000) }),
      makeBag({ id: 'b3', bagCode: 'BB-EXPIRED', expiresAt: new Date(now - 86400_000) }), // expired!
      makeBag({ id: 'b4', bagCode: 'BB-CONTAM', status: BagStatus.CONTAMINATED }),
      makeBag({ id: 'b5', bagCode: 'BB-PENDING', status: BagStatus.PENDING_TEST, bloodType: null }),
      makeBag({ id: 'b6', bagCode: 'BB-ISSUED', status: BagStatus.ISSUED }),
      makeBag({ id: 'b7', bagCode: 'BB-DISCARD', status: BagStatus.DISCARDED }),
      makeBag({ id: 'b8', bagCode: 'BB-A-1', bloodType: BloodType.A_POS }), // 1 < threshold 2 => low stock
    ];

    const { prisma } = createInventoryTestPrisma(employees, initialBags);
    const app = createApp({ prisma });
    const invAgent = await loginAs(app, 'inv1');

    const res = await invAgent.get('/api/inventory/summary');
    expect(res.status).toBe(200);
    expect(res.body.totalAvailableUnits).toBe(3);
    expect(res.body.expiredPendingSweepCount).toBe(1);
    expect(res.body.expiringSoonBags).toHaveLength(1);
    expect(res.body.expiringSoonBags[0].bagCode).toBe('BB-AVAIL-1');

    const oPos = res.body.byBloodType.find((x: { bloodType: BloodType }) => x.bloodType === BloodType.O_POS);
    expect(oPos.availableCount).toBe(2);
    expect(oPos.isLowStock).toBe(false);

    const aPos = res.body.byBloodType.find((x: { bloodType: BloodType }) => x.bloodType === BloodType.A_POS);
    expect(aPos.availableCount).toBe(1);
    expect(aPos.isLowStock).toBe(true);
  });

  it('allocates oldest non-expired bags first (FEFO) and skips expired bags', async () => {
    const now = Date.now();
    const initialBags: MockBag[] = [
      makeBag({ id: 'b-expired', bagCode: 'BB-EXP', expiresAt: new Date(now - 1000) }),
      makeBag({ id: 'b-newer', bagCode: 'BB-NEWER', expiresAt: new Date(now + 25 * 86400_000) }),
      makeBag({ id: 'b-oldest', bagCode: 'BB-OLDEST', expiresAt: new Date(now + 3 * 86400_000) }),
    ];

    const { prisma, getBags } = createInventoryTestPrisma(employees, initialBags);
    const app = createApp({ prisma });
    const invAgent = await loginAs(app, 'inv1');

    const res = await invAgent.post('/api/inventory/requests').send(VALID_REQUEST_PAYLOAD);
    expect(res.status).toBe(201);
    expect(res.body.request.status).toBe(RequestStatus.RESERVED);
    expect(res.body.request.assignedBagCodes).toEqual(['BB-OLDEST']);

    const bags = getBags();
    expect(bags.find((b) => b.bagCode === 'BB-OLDEST')?.status).toBe(BagStatus.RESERVED);
    expect(bags.find((b) => b.bagCode === 'BB-NEWER')?.status).toBe(BagStatus.AVAILABLE);
    expect(bags.find((b) => b.bagCode === 'BB-EXP')?.status).toBe(BagStatus.AVAILABLE);
  });

  it('prevents concurrent double-booking when two requests race for the last unit', async () => {
    const initialBags: MockBag[] = [
      makeBag({ id: 'b-last', bagCode: 'BB-LAST-ONE', expiresAt: new Date(Date.now() + 10 * 86400_000) }),
    ];

    const { prisma, getRequests, getBags } = createInventoryTestPrisma(employees, initialBags, {
      yieldBeforeUpdate: true,
    });
    const app = createApp({ prisma });
    const invAgent = await loginAs(app, 'inv1');

    const [res1, res2] = await Promise.all([
      invAgent.post('/api/inventory/requests').send(VALID_REQUEST_PAYLOAD),
      invAgent.post('/api/inventory/requests').send(VALID_REQUEST_PAYLOAD),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(getRequests()).toHaveLength(1);
    expect(getBags()[0]?.status).toBe(BagStatus.RESERVED);
  });

  it('fulfills request to ISSUED, and cancels request returning non-expired to AVAILABLE and expired to EXPIRED', async () => {
    const now = Date.now();
    const initialBags: MockBag[] = [
      makeBag({ id: 'b1', bagCode: 'BB-1', expiresAt: new Date(now + 10 * 86400_000) }),
      makeBag({ id: 'b2', bagCode: 'BB-2', expiresAt: new Date(now + 12 * 86400_000) }),
      makeBag({ id: 'b3', bagCode: 'BB-3', expiresAt: new Date(now + 14 * 86400_000) }),
    ];

    const { prisma, getBags } = createInventoryTestPrisma(employees, initialBags);
    const app = createApp({ prisma });
    const invAgent = await loginAs(app, 'inv1');

    // Reserve 1 unit and fulfill it
    const r1 = await invAgent.post('/api/inventory/requests').send(VALID_REQUEST_PAYLOAD);
    const req1Id = r1.body.request.id as string;

    const fulfillRes = await invAgent.post(`/api/inventory/requests/${req1Id}/fulfill`);
    expect(fulfillRes.status).toBe(200);
    expect(fulfillRes.body.request.status).toBe(RequestStatus.FULFILLED);
    expect(getBags().find((b) => b.bagCode === 'BB-1')?.status).toBe(BagStatus.ISSUED);

    // Reserve 2 units (BB-2, BB-3), expire BB-2 while on hold, then cancel
    const r2 = await invAgent
      .post('/api/inventory/requests')
      .send({ ...VALID_REQUEST_PAYLOAD, quantity: 2 });
    const req2Id = r2.body.request.id as string;

    const b2 = getBags().find((b) => b.bagCode === 'BB-2');
    if (b2) {
      b2.expiresAt = new Date(Date.now() - 5000);
    }

    const cancelRes = await invAgent.post(`/api/inventory/requests/${req2Id}/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.request.status).toBe(RequestStatus.CANCELLED);
    expect(getBags().find((b) => b.bagCode === 'BB-2')?.status).toBe(BagStatus.EXPIRED);
    expect(getBags().find((b) => b.bagCode === 'BB-3')?.status).toBe(BagStatus.AVAILABLE);
    expect(getBags().find((b) => b.bagCode === 'BB-3')?.requestId).toBeNull();
  });
});

import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { EmployeeRole } from '@bloodbank/shared';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/services/seedService.js';

interface SeededEmployee {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  role: EmployeeRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function createDemoSeedPrisma() {
  const employees: SeededEmployee[] = [];
  let seq = 1;

  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    employee: {
      upsert: vi.fn(
        async ({
          where,
          update,
          create,
        }: {
          where: { username: string };
          update: { isActive?: boolean };
          create: Omit<SeededEmployee, 'id' | 'createdAt' | 'updatedAt'>;
        }) => {
          const existing = employees.find((e) => e.username === where.username);
          if (existing) {
            if (update.isActive !== undefined) {
              existing.isActive = update.isActive;
            }
            existing.updatedAt = new Date();
            return existing;
          }
          const now = new Date();
          const created: SeededEmployee = {
            id: `10000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`,
            ...create,
            createdAt: now,
            updatedAt: now,
          };
          employees.push(created);
          return created;
        },
      ),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; username?: string } }) => {
        if (where.id) return employees.find((e) => e.id === where.id) ?? null;
        if (where.username) return employees.find((e) => e.username === where.username) ?? null;
        return null;
      }),
      findMany: vi.fn(async () => [...employees]),
    },
    donorScreeningStandard: {
      upsert: vi.fn(async () => ({
        id: 'default',
        minAge: 18,
        maxAge: 65,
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
        updatedById: employees[0]?.id ?? null,
        updatedAt: new Date(),
      })),
      findFirst: vi.fn(async () => null),
    },
    labTestStandard: {
      upsert: vi.fn(async () => ({
        id: 'default',
        requireHivNegative: true,
        requireHbvNegative: true,
        requireHcvNegative: true,
        requireSyphilisNegative: true,
        requireMalariaNegative: true,
        requireVisualPass: true,
        defaultShelfLifeDays: 35,
        lowStockThreshold: 5,
        updatedById: employees[0]?.id ?? null,
        updatedAt: new Date(),
      })),
      findFirst: vi.fn(async () => null),
    },
    donorScreening: {
      count: vi.fn(async () => 0),
    },
    bloodBag: {
      count: vi.fn(async () => 0),
      findMany: vi.fn(async () => []),
    },
  };

  return { prisma: prisma as unknown as PrismaClient, employees };
}

describe('Demo Evaluator Logins (Seeded Credentials & Role RBAC)', () => {
  let prisma: PrismaClient;
  let employees: SeededEmployee[];

  beforeEach(async () => {
    const store = createDemoSeedPrisma();
    prisma = store.prisma;
    employees = store.employees;
    await seedDatabase(prisma);
  });

  it('authenticates all 4 seeded demo accounts and grants access to their perspective routes', async () => {
    const app = createApp({ prisma });

    const cases = [
      {
        username: 'admin',
        password: 'ChangeMe123!',
        expectedRole: EmployeeRole.ADMIN,
        allowedEndpoint: '/api/admin/employees',
        forbiddenEndpoint: '/api/nurse/dashboard',
      },
      {
        username: 'nurse.demo',
        password: 'NurseDemo123!',
        expectedRole: EmployeeRole.COLLECTION_NURSE,
        allowedEndpoint: '/api/nurse/dashboard',
        forbiddenEndpoint: '/api/lab/bags/pending',
      },
      {
        username: 'lab.demo',
        password: 'LabDemo123!',
        expectedRole: EmployeeRole.LAB_TECHNICIAN,
        allowedEndpoint: '/api/lab/bags/pending',
        forbiddenEndpoint: '/api/inventory/summary',
      },
      {
        username: 'inventory.demo',
        password: 'InventoryDemo123!',
        expectedRole: EmployeeRole.INVENTORY_OFFICIAL,
        allowedEndpoint: '/api/inventory/summary',
        forbiddenEndpoint: '/api/admin/employees',
      },
    ];

    for (const demo of cases) {
      const agent = request.agent(app);
      const loginRes = await agent.post('/api/auth/login').send({
        username: demo.username,
        password: demo.password,
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user).toMatchObject({
        username: demo.username,
        role: demo.expectedRole,
        isActive: true,
      });

      const meRes = await agent.get('/api/auth/me');
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.role).toBe(demo.expectedRole);

      const allowedRes = await agent.get(demo.allowedEndpoint);
      expect(allowedRes.status).toBe(200);

      const forbiddenRes = await agent.get(demo.forbiddenEndpoint);
      expect(forbiddenRes.status).toBe(403);
    }
  });

  it('reactivates clinical demo accounts when seedDatabase runs again', async () => {
    const nurse = employees.find((e) => e.username === 'nurse.demo');
    expect(nurse).toBeDefined();
    nurse!.isActive = false;

    await seedDatabase(prisma);
    expect(nurse!.isActive).toBe(true);

    const app = createApp({ prisma });
    const res = await request(app).post('/api/auth/login').send({
      username: 'nurse.demo',
      password: 'NurseDemo123!',
    });
    expect(res.status).toBe(200);
  });
});

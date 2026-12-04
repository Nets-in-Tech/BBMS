import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { EmployeeRole } from '@bloodbank/shared';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/password.js';

interface MockEmployeeRow {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  role: EmployeeRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function createAdminTestPrisma(employees: MockEmployeeRow[]) {
  let seq = 10;
  const nextUuid = () => {
    const suffix = String(seq++).padStart(12, '0');
    return `bbbbbbbb-bbbb-4bbb-8bbb-${suffix}`;
  };

  const findUnique = vi.fn(
    async (args: { where: { id?: string; username?: string } }) => {
      if (args.where.id) return employees.find((e) => e.id === args.where.id) ?? null;
      if (args.where.username) return employees.find((e) => e.username === args.where.username) ?? null;
      return null;
    },
  );

  const count = vi.fn(
    async (args?: { where?: { role?: EmployeeRole; isActive?: boolean } }) => {
      return employees.filter((e) => {
        if (args?.where?.role !== undefined && e.role !== args.where.role) return false;
        if (args?.where?.isActive !== undefined && e.isActive !== args.where.isActive) return false;
        return true;
      }).length;
    },
  );

  const update = vi.fn(
    async (args: {
      where: { id: string };
      data: Partial<Pick<MockEmployeeRow, 'fullName' | 'role' | 'isActive' | 'passwordHash'>>;
    }) => {
      const idx = employees.findIndex((e) => e.id === args.where.id);
      const existing = employees[idx];
      if (!existing) throw new Error('Not found');
      const updated: MockEmployeeRow = {
        ...existing,
        ...args.data,
        updatedAt: new Date(),
      };
      employees[idx] = updated;
      return updated;
    },
  );

  const txClient = {
    employee: {
      findUnique,
      count,
      update,
    },
  };

  return {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(async (fn: (tx: typeof txClient) => Promise<unknown>) => fn(txClient)),
    employee: {
      findUnique,
      findMany: vi.fn(async () => [...employees]),
      create: vi.fn(
        async (args: {
          data: Omit<MockEmployeeRow, 'id' | 'createdAt' | 'updatedAt'>;
        }) => {
          const now = new Date();
          const created: MockEmployeeRow = {
            ...args.data,
            id: nextUuid(),
            createdAt: now,
            updatedAt: now,
          };
          employees.push(created);
          return created;
        },
      ),
      count,
      update,
    },
  } as unknown as PrismaClient;
}

describe('Admin Employee Management API & Last-Admin Guard', () => {
  let employees: MockEmployeeRow[];
  let prisma: PrismaClient;

  beforeEach(async () => {
    const passwordHash = await hashPassword('Password123!');
    const now = new Date('2026-12-01T00:00:00Z');
    employees = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fullName: 'System Admin',
        username: 'admin',
        passwordHash,
        role: EmployeeRole.ADMIN,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        fullName: 'Existing Nurse',
        username: 'nurse_old',
        passwordHash,
        role: EmployeeRole.COLLECTION_NURSE,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ];
    prisma = createAdminTestPrisma(employees);
  });

  async function loginAgent(app: ReturnType<typeof createApp>, username: string, password = 'Password123!') {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ username, password });
    return agent;
  }

  it('rejects unauthenticated (401) and non-admin (403) access', async () => {
    const app = createApp({ prisma });
    const unauth = await request(app).get('/api/admin/employees');
    expect(unauth.status).toBe(401);

    const nurseAgent = await loginAgent(app, 'nurse_old');
    const forbidden = await nurseAgent.get('/api/admin/employees');
    expect(forbidden.status).toBe(403);
  });

  it('creates a new Collection Nurse with hashed password who can immediately log in', async () => {
    const app = createApp({ prisma });
    const adminAgent = await loginAgent(app, 'admin');

    const createRes = await adminAgent.post('/api/admin/employees').send({
      fullName: 'Alice Nurse',
      username: 'alice.nurse',
      password: 'NursePassword123!',
      role: EmployeeRole.COLLECTION_NURSE,
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.employee).toMatchObject({
      fullName: 'Alice Nurse',
      username: 'alice.nurse',
      role: EmployeeRole.COLLECTION_NURSE,
      isActive: true,
    });
    expect(createRes.body.employee.passwordHash).toBeUndefined();

    // Duplicate username rejected
    const dupRes = await adminAgent.post('/api/admin/employees').send({
      fullName: 'Duplicate Nurse',
      username: 'alice.nurse',
      password: 'NursePassword123!',
      role: EmployeeRole.COLLECTION_NURSE,
    });
    expect(dupRes.status).toBe(409);

    // Newly created nurse can log in immediately
    const newNurseLogin = await request(app).post('/api/auth/login').send({
      username: 'alice.nurse',
      password: 'NursePassword123!',
    });
    expect(newNurseLogin.status).toBe(200);
    expect(newNurseLogin.body.user.role).toBe(EmployeeRole.COLLECTION_NURSE);
  });

  it('deactivates non-admin staff and blocks their subsequent /api/auth/me requests', async () => {
    const app = createApp({ prisma });
    const adminAgent = await loginAgent(app, 'admin');
    const nurseAgent = await loginAgent(app, 'nurse_old');

    expect((await nurseAgent.get('/api/auth/me')).status).toBe(200);

    const deactivateRes = await adminAgent
      .patch('/api/admin/employees/22222222-2222-4222-8222-222222222222')
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.employee.isActive).toBe(false);

    expect((await nurseAgent.get('/api/auth/me')).status).toBe(401);
  });

  it('prevents deactivating or demoting the last active ADMIN', async () => {
    const app = createApp({ prisma });
    const adminAgent = await loginAgent(app, 'admin');

    const deactivateLastAdmin = await adminAgent
      .patch('/api/admin/employees/11111111-1111-4111-8111-111111111111')
      .send({ isActive: false });
    expect(deactivateLastAdmin.status).toBe(409);

    const demoteLastAdmin = await adminAgent
      .patch('/api/admin/employees/11111111-1111-4111-8111-111111111111')
      .send({ role: EmployeeRole.INVENTORY_OFFICIAL });
    expect(demoteLastAdmin.status).toBe(409);

    // Once a second active ADMIN is added, demoting the first succeeds
    await adminAgent.post('/api/admin/employees').send({
      fullName: 'Backup Admin',
      username: 'admin2',
      password: 'AdminPassword123!',
      role: EmployeeRole.ADMIN,
    });

    const demoteWithBackup = await adminAgent
      .patch('/api/admin/employees/11111111-1111-4111-8111-111111111111')
      .send({ role: EmployeeRole.INVENTORY_OFFICIAL });
    expect(demoteWithBackup.status).toBe(200);
    expect(demoteWithBackup.body.employee.role).toBe(EmployeeRole.INVENTORY_OFFICIAL);
  });
});

import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { EmployeeRole } from '@bloodbank/shared';
import { createApp } from '../src/index.js';
import { seedDatabase } from '../prisma/seed.js';

describe('Server Phase 1 Smoke & Seed Idempotency', () => {
  it('responds 200 on GET /api/health when DB is connected', async () => {
    const mockPrisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaClient;
    const app = createApp({ prisma: mockPrisma });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'connected' });
  });

  it('responds 503 on GET /api/health when DB is unavailable', async () => {
    const mockPrisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('DB down')),
    } as unknown as PrismaClient;
    const app = createApp({ prisma: mockPrisma });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', database: 'unavailable' });
  });

  it('seeds admin, demo staff, and default standards idempotently via upsert', async () => {
    const employeeUpsert = vi
      .fn()
      .mockImplementation(async ({ where }: { where: { username: string } }) => ({
        id: `${where.username}-uuid`,
        username: where.username,
        role: EmployeeRole.ADMIN,
      }));
    const screeningUpsert = vi.fn().mockResolvedValue({ id: 'default' });
    const labUpsert = vi.fn().mockResolvedValue({ id: 'default' });

    const mockPrisma = {
      employee: { upsert: employeeUpsert },
      donorScreeningStandard: { upsert: screeningUpsert },
      labTestStandard: { upsert: labUpsert },
    } as unknown as PrismaClient;

    const first = await seedDatabase(mockPrisma);
    const second = await seedDatabase(mockPrisma);

    expect(first).toEqual({
      adminId: 'admin-uuid',
      demoEmployeeIds: ['nurse.demo-uuid', 'lab.demo-uuid', 'inventory.demo-uuid'],
      screeningStandardId: 'default',
      labStandardId: 'default',
    });
    expect(second).toEqual(first);
    expect(employeeUpsert).toHaveBeenCalledTimes(8);
    expect(screeningUpsert).toHaveBeenCalledTimes(2);
    expect(labUpsert).toHaveBeenCalledTimes(2);
  });
});

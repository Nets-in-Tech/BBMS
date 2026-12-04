import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { EmployeeRole } from '@bloodbank/shared';
import { createApp } from '../src/app.js';
import { createRequireAuth, requireRole } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { hashPassword } from '../src/utils/password.js';

interface MockEmployeeRecord {
  id: string;
  fullName: string;
  username: string;
  passwordHash: string;
  role: EmployeeRole;
  isActive: boolean;
}

function createMockPrisma(employees: MockEmployeeRecord[]): PrismaClient {
  const findUnique = vi.fn(
    async (args: { where: { id?: string; username?: string } }) => {
      if (args.where.id) {
        return employees.find((e) => e.id === args.where.id) ?? null;
      }
      if (args.where.username) {
        return employees.find((e) => e.username === args.where.username) ?? null;
      }
      return null;
    },
  );

  return {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    employee: { findUnique },
  } as unknown as PrismaClient;
}

describe('Phase 2.2 Authentication & RBAC', () => {
  let employees: MockEmployeeRecord[];
  let mockPrisma: PrismaClient;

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
        fullName: 'Bob Admin',
        username: 'admin1',
        passwordHash,
        role: EmployeeRole.ADMIN,
        isActive: true,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        fullName: 'Inactive Staff',
        username: 'inactive1',
        passwordHash,
        role: EmployeeRole.LAB_TECHNICIAN,
        isActive: false,
      },
    ];
    mockPrisma = createMockPrisma(employees);
  });

  it('allows public login without an existing cookie and sets httpOnly SameSite=Lax cookie', async () => {
    const app = createApp({ prisma: mockPrisma });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nurse1', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      fullName: 'Alice Nurse',
      username: 'nurse1',
      role: EmployeeRole.COLLECTION_NURSE,
      isActive: true,
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const setCookieHeader = res.headers['set-cookie'];
    expect(setCookieHeader).toBeDefined();
    const cookieStr = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
    expect(cookieStr).toContain('bb_auth_token=');
    expect(cookieStr).toContain('HttpOnly');
    expect(cookieStr).toContain('SameSite=Lax');
  });

  it('returns 401 with identical message on wrong password or unknown username', async () => {
    const app = createApp({ prisma: mockPrisma });

    const wrongUser = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nobody', password: 'Password123!' });
    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({ username: 'nurse1', password: 'WrongPassword!' });

    expect(wrongUser.status).toBe(401);
    expect(wrongPass.status).toBe(401);
    expect(wrongUser.body.error.message).toBe(wrongPass.body.error.message);
  });

  it('rejects inactive employee login with 401', async () => {
    const app = createApp({ prisma: mockPrisma });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'inactive1', password: 'Password123!' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects malformed login payload with 400 before checking DB', async () => {
    const app = createApp({ prisma: mockPrisma });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ username: 'a', password: '12' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('authenticates /api/auth/me with cookie and rejects after deactivation or logout', async () => {
    const app = createApp({ prisma: mockPrisma });
    const agent = request.agent(app);

    const unauthMe = await agent.get('/api/auth/me');
    expect(unauthMe.status).toBe(401);

    const loginRes = await agent
      .post('/api/auth/login')
      .send({ username: 'nurse1', password: 'Password123!' });
    expect(loginRes.status).toBe(200);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.username).toBe('nurse1');

    // Simulate admin deactivating nurse1 after token was issued
    const nurseRecord = employees[0];
    if (nurseRecord) {
      nurseRecord.isActive = false;
    }
    const deactivatedMe = await agent.get('/api/auth/me');
    expect(deactivatedMe.status).toBe(401);

    // Re-activate and verify logout clears session
    if (nurseRecord) {
      nurseRecord.isActive = true;
    }
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await agent.get('/api/auth/me');
    expect(afterLogoutMe.status).toBe(401);
  });

  it('enforces requireRole with 403 for mismatched roles and 200 for allowed roles', async () => {
    const testApp = express();
    testApp.use(cookieParser());
    testApp.use(express.json());
    const authApp = createApp({ prisma: mockPrisma });

    const requireAuth = createRequireAuth(mockPrisma);
    testApp.get('/api/admin-only', requireAuth, requireRole([EmployeeRole.ADMIN]), (req, res) => {
      res.status(200).json({ ok: true, user: req.user?.username });
    });
    testApp.use(errorHandler);

    // Nurse logs in via authApp to get cookie
    const nurseLogin = await request(authApp)
      .post('/api/auth/login')
      .send({ username: 'nurse1', password: 'Password123!' });
    const nurseCookies = nurseLogin.headers['set-cookie'];
    const nurseCookie = Array.isArray(nurseCookies) ? nurseCookies[0] : nurseCookies;

    const forbiddenRes = await request(testApp)
      .get('/api/admin-only')
      .set('Cookie', nurseCookie ?? '');
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    // Admin logs in
    const adminLogin = await request(authApp)
      .post('/api/auth/login')
      .send({ username: 'admin1', password: 'Password123!' });
    const adminCookies = adminLogin.headers['set-cookie'];
    const adminCookie = Array.isArray(adminCookies) ? adminCookies[0] : adminCookies;

    const allowedRes = await request(testApp)
      .get('/api/admin-only')
      .set('Cookie', adminCookie ?? '');
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body).toEqual({ ok: true, user: 'admin1' });
  });
});

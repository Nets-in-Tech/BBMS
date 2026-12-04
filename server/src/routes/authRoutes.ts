import { Router, type CookieOptions, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { loginSchema, type LoginInput } from '@bloodbank/shared';
import { loadEnv } from '../config/env.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginEmployee } from '../services/authService.js';
import { parseDurationToMs } from '../utils/jwt.js';

function getAuthCookieOptions(): CookieOptions {
  const env = loadEnv();
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: parseDurationToMs(env.JWT_EXPIRES_IN),
  };
}

/**
 * Authentication router:
 * - POST /api/auth/login (public: validateRequest only, never requireAuth)
 * - POST /api/auth/logout (requireAuth)
 * - GET /api/auth/me (requireAuth)
 */
export function createAuthRouter(prisma: PrismaClient, requireAuth: RequestHandler): Router {
  const router = Router();

  router.post('/login', validateRequest(loginSchema), async (req, res, next) => {
    try {
      const env = loadEnv();
      const result = await loginEmployee(prisma, req.body as LoginInput);
      res.cookie(env.COOKIE_NAME, result.token, getAuthCookieOptions());
      res.status(200).json({ user: result.user });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post('/logout', requireAuth, (_req, res) => {
    const env = loadEnv();
    const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions();
    res.clearCookie(env.COOKIE_NAME, clearOptions);
    res.status(200).json({ message: 'Logged out successfully' });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  return router;
}

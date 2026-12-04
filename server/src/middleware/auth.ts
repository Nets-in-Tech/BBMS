import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { AuthUser, EmployeeRole } from '@bloodbank/shared';
import { loadEnv } from '../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { verifyAuthToken } from '../utils/jwt.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

/**
 * Creates the requireAuth middleware bound to a PrismaClient instance.
 * Reads the JWT from the httpOnly cookie, verifies it, and checks DB active status.
 */
export function createRequireAuth(prisma: PrismaClient) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const env = loadEnv();
      const cookies = req.cookies as Record<string, unknown> | undefined;
      const rawToken = cookies?.[env.COOKIE_NAME];

      if (typeof rawToken !== 'string' || rawToken.length === 0) {
        throw new UnauthorizedError('Authentication required');
      }

      const payload = verifyAuthToken(rawToken, env.JWT_SECRET);

      const employee = await prisma.employee.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          fullName: true,
          username: true,
          role: true,
          isActive: true,
        },
      });

      if (!employee || !employee.isActive) {
        throw new UnauthorizedError('Session is invalid or account is deactivated');
      }

      req.user = {
        id: employee.id,
        fullName: employee.fullName,
        username: employee.username,
        role: employee.role,
        isActive: employee.isActive,
      };

      next();
    } catch (error: unknown) {
      next(error);
    }
  };
}

/**
 * Enforces that req.user holds one of the allowed EmployeeRole values.
 */
export function requireRole(allowedRoles: readonly EmployeeRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('You do not have permission to perform this action'));
      return;
    }

    next();
  };
}

import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { employeeRoleSchema, type EmployeeRole } from '@bloodbank/shared';
import { loadEnv } from '../config/env.js';
import { UnauthorizedError } from './errors.js';

export interface AuthTokenPayload {
  sub: string;
  username: string;
  role: EmployeeRole;
}

const tokenPayloadSchema = z.object({
  sub: z.string().min(1),
  username: z.string().min(1),
  role: employeeRoleSchema,
});

/**
 * Signs a short-lived HS256 JWT containing employee identity claims.
 */
export function signAuthToken(
  payload: AuthTokenPayload,
  options?: { secret?: string; expiresIn?: SignOptions['expiresIn'] },
): string {
  const env = loadEnv();
  const secret = options?.secret ?? env.JWT_SECRET;
  const expiresIn = options?.expiresIn ?? (env.JWT_EXPIRES_IN as SignOptions['expiresIn']);

  return jwt.sign(
    { username: payload.username, role: payload.role },
    secret,
    {
      subject: payload.sub,
      expiresIn,
      algorithm: 'HS256',
    },
  );
}

/**
 * Verifies an HS256 JWT and validates its claim structure.
 */
export function verifyAuthToken(token: string, secretOverride?: string): AuthTokenPayload {
  const secret = secretOverride ?? loadEnv().JWT_SECRET;

  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    const parsed = tokenPayloadSchema.safeParse(decoded);
    if (!parsed.success) {
      throw new UnauthorizedError('Invalid authentication token');
    }
    return parsed.data;
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError) {
      throw error;
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Authentication token expired');
    }
    throw new UnauthorizedError('Invalid authentication token');
  }
}

/**
 * Converts duration strings like "8h", "30m", "7d", or numeric seconds to milliseconds
 * for Express cookie maxAge configuration.
 */
export function parseDurationToMs(duration: string): number {
  const trimmed = duration.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }
  const match = /^(\d+)([smhd])$/i.exec(trimmed);
  if (!match) {
    return 8 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = (match[2] ?? 'h').toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit] ?? 60 * 60 * 1000);
}

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '../../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default('8h'),
  COOKIE_NAME: z.string().min(1).default('bb_auth_token'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
});

export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string | undefined;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  COOKIE_NAME: string;
  CLIENT_ORIGIN: string;
}

const TEST_FALLBACK_JWT_SECRET = 'vitest-only-fallback-secret-minimum-32-chars';

/**
 * Parses and validates runtime environment variables.
 * Never falls back to a default JWT secret outside automated tests.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.parse(source);
  const jwtSecret =
    parsed.JWT_SECRET && parsed.JWT_SECRET.trim().length > 0
      ? parsed.JWT_SECRET.trim()
      : parsed.NODE_ENV === 'test'
        ? TEST_FALLBACK_JWT_SECRET
        : '';

  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be configured and at least 32 characters long');
  }

  return {
    NODE_ENV: parsed.NODE_ENV,
    PORT: parsed.PORT,
    DATABASE_URL: parsed.DATABASE_URL,
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: parsed.JWT_EXPIRES_IN,
    COOKIE_NAME: parsed.COOKIE_NAME,
    CLIENT_ORIGIN: parsed.CLIENT_ORIGIN,
  };
}

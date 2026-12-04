import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import type { PrismaClient } from '@prisma/client';
import { loadEnv } from './config/env.js';
import { getPrismaClient } from './lib/prisma.js';
import { createRequireAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createInventoryRouter } from './routes/inventoryRoutes.js';
import { createLabRouter } from './routes/labRoutes.js';
import { createNurseRouter } from './routes/nurseRoutes.js';

export interface AppDependencies {
  prisma?: PrismaClient;
}

function resolveAllowedOrigins(clientOrigin: string): string[] {
  const origins = clientOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const envKey of ['VERCEL_URL', 'VERCEL_BRANCH_URL', 'VERCEL_PROJECT_PRODUCTION_URL'] as const) {
    const host = process.env[envKey]?.trim();
    if (host) {
      origins.push(host.startsWith('http') ? host : `https://${host}`);
    }
  }

  return origins;
}

/**
 * Builds the configured Express application with core middleware,
 * public health/login routes, and centralized error handling.
 */
export function createApp(deps?: AppDependencies): express.Express {
  const env = loadEnv();
  const prisma = deps?.prisma ?? getPrismaClient();
  const requireAuth = createRequireAuth(prisma);
  const allowedOrigins = resolveAllowedOrigins(env.CLIENT_ORIGIN);

  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createHealthRouter(prisma));
  app.use('/api/auth', createAuthRouter(prisma, requireAuth));
  app.use('/api/nurse', createNurseRouter(prisma, requireAuth));
  app.use('/api/lab', createLabRouter(prisma, requireAuth));
  app.use('/api/inventory', createInventoryRouter(prisma, requireAuth));
  app.use('/api/admin', createAdminRouter(prisma, requireAuth));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

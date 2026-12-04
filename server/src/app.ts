import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import type { PrismaClient } from '@prisma/client';
import { loadEnv } from './config/env.js';
import { getPrismaClient } from './lib/prisma.js';
import { createRequireAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';

export interface AppDependencies {
  prisma?: PrismaClient;
}

/**
 * Builds the configured Express application with core middleware,
 * public health/login routes, and centralized error handling.
 */
export function createApp(deps?: AppDependencies): express.Express {
  const env = loadEnv();
  const prisma = deps?.prisma ?? getPrismaClient();
  const requireAuth = createRequireAuth(prisma);

  const app = express();
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createHealthRouter(prisma));
  app.use('/api/auth', createAuthRouter(prisma, requireAuth));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

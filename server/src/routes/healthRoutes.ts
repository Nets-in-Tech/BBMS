import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';

/**
 * Public health-check router verifying PostgreSQL connectivity.
 */
export function createHealthRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  return router;
}

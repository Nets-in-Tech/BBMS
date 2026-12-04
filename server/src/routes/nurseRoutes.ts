import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  EmployeeRole,
  createScreeningSchema,
  logCollectionSchema,
  type CreateScreeningInput,
  type LogCollectionInput,
} from '@bloodbank/shared';
import { requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createDonorScreening,
  getCollectionLabel,
  getNurseDashboardSummary,
  logBloodCollection,
} from '../services/nurseService.js';

const bagIdParamsSchema = z.object({
  bagId: z.string().uuid('Invalid blood bag ID'),
});

/**
 * Collection Nurse routes. All endpoints enforce requireAuth -> requireRole(COLLECTION_NURSE) -> Zod.
 */
export function createNurseRouter(prisma: PrismaClient, requireAuth: RequestHandler): Router {
  const router = Router();
  const nurseOnly = requireRole([EmployeeRole.COLLECTION_NURSE]);

  router.use(requireAuth, nurseOnly);

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const summary = await getNurseDashboardSummary(prisma);
      res.status(200).json(summary);
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post('/screenings', validateRequest(createScreeningSchema), async (req, res, next) => {
    try {
      const result = await createDonorScreening(
        prisma,
        req.user!.id,
        req.body as CreateScreeningInput,
      );
      res.status(201).json(result);
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post('/collections', validateRequest(logCollectionSchema), async (req, res, next) => {
    try {
      const label = await logBloodCollection(
        prisma,
        req.user!.id,
        req.body as LogCollectionInput,
      );
      res.status(201).json({ label });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.get(
    '/collections/:bagId',
    validateRequest({ params: bagIdParamsSchema }),
    async (req, res, next) => {
      try {
        const bagId = req.params.bagId as string;
        const label = await getCollectionLabel(prisma, bagId);
        res.status(200).json({ label });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  return router;
}

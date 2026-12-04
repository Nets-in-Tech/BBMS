import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  EmployeeRole,
  discardBagSchema,
  submitLabTestSchema,
  type DiscardBagInput,
  type SubmitLabTestInput,
} from '@bloodbank/shared';
import { requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  discardContaminatedBag,
  getBagForTesting,
  listPendingBags,
  releaseSafeBag,
  submitLabTest,
} from '../services/labService.js';

const bagIdParamsSchema = z.object({
  bagId: z.string().uuid('Invalid blood bag ID'),
});

const pendingQuerySchema = z.object({
  bagCode: z.string().trim().max(50).optional(),
});

/**
 * Lab Technician routes. All endpoints enforce requireAuth -> requireRole(LAB_TECHNICIAN) -> Zod.
 */
export function createLabRouter(prisma: PrismaClient, requireAuth: RequestHandler): Router {
  const router = Router();
  const labOnly = requireRole([EmployeeRole.LAB_TECHNICIAN]);

  router.use(requireAuth, labOnly);

  router.get(
    '/bags/pending',
    validateRequest({ query: pendingQuerySchema }),
    async (req, res, next) => {
      try {
        const bagCode = typeof req.query.bagCode === 'string' ? req.query.bagCode : undefined;
        const bags = await listPendingBags(prisma, bagCode);
        res.status(200).json({ bags });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.get(
    '/bags/:bagId',
    validateRequest({ params: bagIdParamsSchema }),
    async (req, res, next) => {
      try {
        const bag = await getBagForTesting(prisma, req.params.bagId as string);
        res.status(200).json({ bag });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.post('/tests', validateRequest(submitLabTestSchema), async (req, res, next) => {
    try {
      const result = await submitLabTest(
        prisma,
        req.user!.id,
        req.body as SubmitLabTestInput,
      );
      res.status(201).json({ result });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post(
    '/bags/:bagId/release',
    validateRequest({ params: bagIdParamsSchema }),
    async (req, res, next) => {
      try {
        const bag = await releaseSafeBag(prisma, req.params.bagId as string);
        res.status(200).json({ bag });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.post(
    '/bags/:bagId/discard',
    validateRequest({ params: bagIdParamsSchema, body: discardBagSchema }),
    async (req, res, next) => {
      try {
        const bag = await discardContaminatedBag(
          prisma,
          req.params.bagId as string,
          req.body as DiscardBagInput,
        );
        res.status(200).json({ bag });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  return router;
}

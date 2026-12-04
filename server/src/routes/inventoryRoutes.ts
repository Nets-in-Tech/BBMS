import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  BagStatus,
  BloodType,
  EmployeeRole,
  RequestStatus,
  bloodTypeSchema,
  createBloodRequestSchema,
  discardInventoryBagSchema,
  type CreateBloodRequestInput,
  type DiscardInventoryBagInput,
} from '@bloodbank/shared';
import { requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  cancelBloodRequest,
  createBloodRequest,
  discardInventoryBag,
  fulfillBloodRequest,
  getStockSummary,
  listBloodRequests,
  listInventoryBags,
  sweepExpiredBags,
} from '../services/inventoryService.js';

const idParamsSchema = z.object({
  id: z.string().uuid('Invalid record ID'),
});

const bagStatusValues = [
  BagStatus.PENDING_TEST,
  BagStatus.AVAILABLE,
  BagStatus.RESERVED,
  BagStatus.ISSUED,
  BagStatus.CONTAMINATED,
  BagStatus.EXPIRED,
  BagStatus.DISCARDED,
] as const;

const requestStatusValues = [
  RequestStatus.RESERVED,
  RequestStatus.FULFILLED,
  RequestStatus.CANCELLED,
] as const;

const bagsQuerySchema = z.object({
  status: z.enum(bagStatusValues).optional(),
  bloodType: bloodTypeSchema.optional(),
  bagCode: z.string().trim().max(50).optional(),
});

const requestsQuerySchema = z.object({
  status: z.enum(requestStatusValues).optional(),
  bagCode: z.string().trim().max(50).optional(),
});

/**
 * Inventory Official routes. All endpoints enforce requireAuth -> requireRole(INVENTORY_OFFICIAL) -> Zod.
 */
export function createInventoryRouter(prisma: PrismaClient, requireAuth: RequestHandler): Router {
  const router = Router();
  const inventoryOnly = requireRole([EmployeeRole.INVENTORY_OFFICIAL]);

  router.use(requireAuth, inventoryOnly);

  router.get('/summary', async (_req, res, next) => {
    try {
      const summary = await getStockSummary(prisma);
      res.status(200).json(summary);
    } catch (error: unknown) {
      next(error);
    }
  });

  router.get('/bags', validateRequest({ query: bagsQuerySchema }), async (req, res, next) => {
    try {
      const bags = await listInventoryBags(prisma, {
        status: req.query.status as BagStatus | undefined,
        bloodType: req.query.bloodType as BloodType | undefined,
        bagCode: typeof req.query.bagCode === 'string' ? req.query.bagCode : undefined,
      });
      res.status(200).json({ bags });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post('/bags/sweep-expired', async (_req, res, next) => {
    try {
      const result = await sweepExpiredBags(prisma);
      res.status(200).json(result);
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post(
    '/bags/:id/discard',
    validateRequest({ params: idParamsSchema, body: discardInventoryBagSchema }),
    async (req, res, next) => {
      try {
        const bag = await discardInventoryBag(
          prisma,
          req.params.id as string,
          req.body as DiscardInventoryBagInput,
        );
        res.status(200).json({ bag });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.get(
    '/requests',
    validateRequest({ query: requestsQuerySchema }),
    async (req, res, next) => {
      try {
        const requests = await listBloodRequests(prisma, {
          status: req.query.status as RequestStatus | undefined,
          bagCode: typeof req.query.bagCode === 'string' ? req.query.bagCode : undefined,
        });
        res.status(200).json({ requests });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.post('/requests', validateRequest(createBloodRequestSchema), async (req, res, next) => {
    try {
      const created = await createBloodRequest(
        prisma,
        req.user!.id,
        req.body as CreateBloodRequestInput,
      );
      res.status(201).json({ request: created });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post(
    '/requests/:id/fulfill',
    validateRequest({ params: idParamsSchema }),
    async (req, res, next) => {
      try {
        const fulfilled = await fulfillBloodRequest(
          prisma,
          req.params.id as string,
          req.user!.id,
        );
        res.status(200).json({ request: fulfilled });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.post(
    '/requests/:id/cancel',
    validateRequest({ params: idParamsSchema }),
    async (req, res, next) => {
      try {
        const cancelled = await cancelBloodRequest(prisma, req.params.id as string);
        res.status(200).json({ request: cancelled });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  return router;
}

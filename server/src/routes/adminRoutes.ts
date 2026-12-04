import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  EmployeeRole,
  adminLabTestsQuerySchema,
  adminRequestsQuerySchema,
  adminScreeningsQuerySchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  updateStandardsSchema,
  type AdminLabTestsQueryInput,
  type AdminRequestsQueryInput,
  type AdminScreeningsQueryInput,
  type CreateEmployeeInput,
  type UpdateEmployeeInput,
  type UpdateStandardsInput,
} from '@bloodbank/shared';
import { requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createEmployee,
  getDashboardSummary,
  getStandards,
  listEmployees,
  listLabTests,
  listRequests,
  listScreenings,
  updateEmployee,
  updateStandards,
} from '../services/adminService.js';

const employeeIdParamsSchema = z.object({
  id: z.string().uuid('Invalid employee ID'),
});

/**
 * Admin routes. All endpoints enforce requireAuth -> requireRole(ADMIN) -> Zod.
 */
export function createAdminRouter(prisma: PrismaClient, requireAuth: RequestHandler): Router {
  const router = Router();
  const adminOnly = requireRole([EmployeeRole.ADMIN]);

  router.use(requireAuth, adminOnly);

  router.get('/employees', async (_req, res, next) => {
    try {
      const employees = await listEmployees(prisma);
      res.status(200).json({ employees });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.post('/employees', validateRequest(createEmployeeSchema), async (req, res, next) => {
    try {
      const employee = await createEmployee(prisma, req.body as CreateEmployeeInput);
      res.status(201).json({ employee });
    } catch (error: unknown) {
      next(error);
    }
  });

  router.patch(
    '/employees/:id',
    validateRequest({ params: employeeIdParamsSchema, body: updateEmployeeSchema }),
    async (req, res, next) => {
      try {
        const employeeId = req.params.id as string;
        const employee = await updateEmployee(
          prisma,
          employeeId,
          req.body as UpdateEmployeeInput,
        );
        res.status(200).json({ employee });
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const summary = await getDashboardSummary(prisma);
      res.status(200).json(summary);
    } catch (error: unknown) {
      next(error);
    }
  });

  router.get(
    '/screenings',
    validateRequest({ query: adminScreeningsQuerySchema }),
    async (req, res, next) => {
      try {
        const result = await listScreenings(
          prisma,
          req.query as unknown as AdminScreeningsQueryInput,
        );
        res.status(200).json(result);
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.get(
    '/lab-tests',
    validateRequest({ query: adminLabTestsQuerySchema }),
    async (req, res, next) => {
      try {
        const result = await listLabTests(
          prisma,
          req.query as unknown as AdminLabTestsQueryInput,
        );
        res.status(200).json(result);
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.get(
    '/requests',
    validateRequest({ query: adminRequestsQuerySchema }),
    async (req, res, next) => {
      try {
        const result = await listRequests(
          prisma,
          req.query as unknown as AdminRequestsQueryInput,
        );
        res.status(200).json(result);
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  router.get('/standards', async (_req, res, next) => {
    try {
      const standards = await getStandards(prisma);
      res.status(200).json(standards);
    } catch (error: unknown) {
      next(error);
    }
  });

  router.put(
    '/standards',
    validateRequest(updateStandardsSchema),
    async (req, res, next) => {
      try {
        const standards = await updateStandards(
          prisma,
          req.user!.id,
          req.body as UpdateStandardsInput,
        );
        res.status(200).json(standards);
      } catch (error: unknown) {
        next(error);
      }
    },
  );

  return router;
}

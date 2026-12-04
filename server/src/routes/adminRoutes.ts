import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  EmployeeRole,
  createEmployeeSchema,
  updateEmployeeSchema,
  type CreateEmployeeInput,
  type UpdateEmployeeInput,
} from '@bloodbank/shared';
import { requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { createEmployee, listEmployees, updateEmployee } from '../services/adminService.js';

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

  return router;
}

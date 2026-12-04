import type { PrismaClient } from '@prisma/client';
import {
  EmployeeRole,
  type CreateEmployeeInput,
  type EmployeeDTO,
  type UpdateEmployeeInput,
} from '@bloodbank/shared';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { hashPassword } from '../utils/password.js';

const employeePublicSelect = {
  id: true,
  fullName: true,
  username: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

function toEmployeeDto(row: {
  id: string;
  fullName: string;
  username: string;
  role: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): EmployeeDTO {
  return {
    id: row.id,
    fullName: row.fullName,
    username: row.username,
    role: row.role as EmployeeRole,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Lists all staff employees (excluding password hashes) ordered chronologically.
 */
export async function listEmployees(prisma: PrismaClient): Promise<EmployeeDTO[]> {
  const rows = await prisma.employee.findMany({
    orderBy: { createdAt: 'asc' },
    select: employeePublicSelect,
  });
  return rows.map(toEmployeeDto);
}

/**
 * Creates a new active staff employee with a bcrypt-hashed password.
 */
export async function createEmployee(
  prisma: PrismaClient,
  input: CreateEmployeeInput,
): Promise<EmployeeDTO> {
  const existing = await prisma.employee.findUnique({
    where: { username: input.username },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError(`Username "${input.username}" is already in use`);
  }

  const passwordHash = await hashPassword(input.password);
  const created = await prisma.employee.create({
    data: {
      fullName: input.fullName,
      username: input.username,
      passwordHash,
      role: input.role,
      isActive: true,
    },
    select: employeePublicSelect,
  });

  return toEmployeeDto(created);
}

/**
 * Updates an employee's name, role, active status, or password.
 * Enforces the last-active-ADMIN guard so the system can never lose its final administrator.
 */
export async function updateEmployee(
  prisma: PrismaClient,
  employeeId: string,
  input: UpdateEmployeeInput,
): Promise<EmployeeDTO> {
  const passwordHash = input.password ? await hashPassword(input.password) : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    const target = await tx.employee.findUnique({
      where: { id: employeeId },
      select: employeePublicSelect,
    });

    if (!target) {
      throw new NotFoundError('Employee not found');
    }

    const isCurrentlyActiveAdmin = target.role === EmployeeRole.ADMIN && target.isActive;
    const willDeactivate = input.isActive === false;
    const willDemote = input.role !== undefined && input.role !== EmployeeRole.ADMIN;

    if (isCurrentlyActiveAdmin && (willDeactivate || willDemote)) {
      const activeAdminCount = await tx.employee.count({
        where: { role: EmployeeRole.ADMIN, isActive: true },
      });
      if (activeAdminCount <= 1) {
        throw new ConflictError('Cannot deactivate or demote the last active administrator');
      }
    }

    return tx.employee.update({
      where: { id: employeeId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
      },
      select: employeePublicSelect,
    });
  });

  return toEmployeeDto(updated);
}

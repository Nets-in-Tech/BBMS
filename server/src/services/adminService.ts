import type { PrismaClient } from '@prisma/client';
import {
  BagStatus,
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  ReactiveResult,
  RequestStatus,
  RequestUrgency,
  RequesterType,
  type AdminBloodRequestRecordDTO,
  type AdminDashboardSummaryDTO,
  type AdminLabTestRecordDTO,
  type AdminLabTestsQueryInput,
  type AdminRequestsQueryInput,
  type AdminScreeningRecordDTO,
  type AdminScreeningsQueryInput,
  type ClinicalStandardsDTO,
  type CreateEmployeeInput,
  type DonorScreeningStandardDTO,
  type EmployeeDTO,
  type LabTestStandardDTO,
  type PaginatedResultDTO,
  type UpdateEmployeeInput,
  type UpdateStandardsInput,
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

/**
 * Computes hospital-wide operational oversight metrics and live blood stock counts.
 */
export async function getDashboardSummary(
  prisma: PrismaClient,
): Promise<AdminDashboardSummaryDTO> {
  const now = new Date();

  const [
    totalDonations,
    totalScreenings,
    eligibleScreenings,
    safeLabTests,
    contaminatedLabTests,
    activeStaffCount,
    labStandard,
    activeBags,
    reservedRequests,
    fulfilledRequests,
    cancelledRequests,
  ] = await Promise.all([
    prisma.bloodBag.count(),
    prisma.donorScreening.count(),
    prisma.donorScreening.count({ where: { isEligible: true } }),
    prisma.labTest.count({ where: { isSafe: true } }),
    prisma.labTest.count({ where: { isSafe: false } }),
    prisma.employee.count({ where: { isActive: true } }),
    prisma.labTestStandard.findFirst({ orderBy: { id: 'asc' } }),
    prisma.bloodBag.findMany({
      where: {
        status: { in: [BagStatus.AVAILABLE, BagStatus.RESERVED] },
        expiresAt: { gt: now },
        bloodType: { not: null },
      },
      select: { bloodType: true, status: true },
    }),
    prisma.bloodRequest.count({ where: { status: RequestStatus.RESERVED } }),
    prisma.bloodRequest.count({ where: { status: RequestStatus.FULFILLED } }),
    prisma.bloodRequest.count({ where: { status: RequestStatus.CANCELLED } }),
  ]);

  const lowStockThreshold = labStandard?.lowStockThreshold ?? 5;
  const eligibilityRate =
    totalScreenings === 0 ? 0 : Math.round((eligibleScreenings / totalScreenings) * 1000) / 10;

  let totalAvailableUnits = 0;
  let totalReservedUnits = 0;

  const stockByBloodType = Object.values(BloodType).map((bloodType) => {
    let availableCount = 0;
    let reservedCount = 0;
    for (const bag of activeBags) {
      if (bag.bloodType !== bloodType) continue;
      if (bag.status === BagStatus.AVAILABLE) {
        availableCount += 1;
        totalAvailableUnits += 1;
      } else if (bag.status === BagStatus.RESERVED) {
        reservedCount += 1;
        totalReservedUnits += 1;
      }
    }
    return {
      bloodType,
      availableCount,
      reservedCount,
      isLowStock: availableCount < lowStockThreshold,
    };
  });

  return {
    totalDonations,
    totalScreenings,
    eligibleScreenings,
    eligibilityRate,
    safeLabTests,
    contaminatedLabTests,
    activeStaffCount,
    lowStockThreshold,
    totalAvailableUnits,
    totalReservedUnits,
    stockByBloodType,
    requests: {
      reserved: reservedRequests,
      fulfilled: fulfilledRequests,
      cancelled: cancelledRequests,
    },
  };
}

/**
 * Lists paginated, filterable donor screening records for read-only admin oversight.
 */
export async function listScreenings(
  prisma: PrismaClient,
  query: AdminScreeningsQueryInput,
): Promise<PaginatedResultDTO<AdminScreeningRecordDTO>> {
  const search = query.search?.trim();
  const where = {
    ...(query.eligibility === 'ELIGIBLE'
      ? { isEligible: true }
      : query.eligibility === 'DEFERRED'
        ? { isEligible: false }
        : {}),
    ...(search
      ? {
          OR: [
            { donor: { fullName: { contains: search, mode: 'insensitive' as const } } },
            { donor: { phone: { contains: search, mode: 'insensitive' as const } } },
            { screenedBy: { fullName: { contains: search, mode: 'insensitive' as const } } },
            { bloodBag: { bagCode: { contains: search, mode: 'insensitive' as const } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prisma.donorScreening.count({ where }),
    prisma.donorScreening.findMany({
      where,
      orderBy: { screenedAt: 'desc' },
      skip,
      take: query.pageSize,
      include: {
        donor: { select: { fullName: true, phone: true } },
        screenedBy: { select: { fullName: true } },
        bloodBag: { select: { bagCode: true } },
      },
    }),
  ]);

  const items: AdminScreeningRecordDTO[] = rows.map((row) => ({
    id: row.id,
    donorName: row.donor.fullName,
    donorPhone: row.donor.phone,
    screenedByName: row.screenedBy.fullName,
    weightKg: row.weightKg,
    hemoglobin: row.hemoglobin,
    systolicBp: row.systolicBp,
    diastolicBp: row.diastolicBp,
    pulse: row.pulse,
    temperatureC: row.temperatureC,
    questionnairePassed: row.questionnairePassed,
    isEligible: row.isEligible,
    deferralReasons: row.deferralReasons,
    screenedAt: row.screenedAt.toISOString(),
    bagCode: row.bloodBag?.bagCode ?? null,
  }));

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

/**
 * Lists paginated, filterable lab test records for read-only admin oversight.
 */
export async function listLabTests(
  prisma: PrismaClient,
  query: AdminLabTestsQueryInput,
): Promise<PaginatedResultDTO<AdminLabTestRecordDTO>> {
  const search = query.search?.trim();
  const where = {
    ...(query.safety === 'SAFE'
      ? { isSafe: true }
      : query.safety === 'CONTAMINATED'
        ? { isSafe: false }
        : {}),
    ...(query.bloodType ? { confirmedBloodType: query.bloodType } : {}),
    ...(search
      ? {
          OR: [
            { bloodBag: { bagCode: { contains: search, mode: 'insensitive' as const } } },
            { testedBy: { fullName: { contains: search, mode: 'insensitive' as const } } },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prisma.labTest.count({ where }),
    prisma.labTest.findMany({
      where,
      orderBy: { testedAt: 'desc' },
      skip,
      take: query.pageSize,
      include: {
        bloodBag: { select: { bagCode: true, status: true } },
        testedBy: { select: { fullName: true } },
      },
    }),
  ]);

  const items: AdminLabTestRecordDTO[] = rows.map((row) => ({
    id: row.id,
    bagCode: row.bloodBag.bagCode,
    bagStatus: row.bloodBag.status as BagStatus,
    confirmedBloodType: row.confirmedBloodType as BloodType,
    testedByName: row.testedBy.fullName,
    hivResult: row.hivResult as ReactiveResult,
    hbvResult: row.hbvResult as ReactiveResult,
    hcvResult: row.hcvResult as ReactiveResult,
    syphilisResult: row.syphilisResult as ReactiveResult,
    malariaResult: row.malariaResult as BinaryTestResult,
    visualCheckPassed: row.visualCheckPassed,
    isSafe: row.isSafe,
    problems: row.problems,
    testedAt: row.testedAt.toISOString(),
  }));

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

/**
 * Lists paginated, filterable blood requests for read-only admin oversight.
 */
export async function listRequests(
  prisma: PrismaClient,
  query: AdminRequestsQueryInput,
): Promise<PaginatedResultDTO<AdminBloodRequestRecordDTO>> {
  const search = query.search?.trim();
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.bloodType ? { bloodType: query.bloodType } : {}),
    ...(search
      ? {
          OR: [
            { requesterName: { contains: search, mode: 'insensitive' as const } },
            { contactPhone: { contains: search, mode: 'insensitive' as const } },
            { facilityName: { contains: search, mode: 'insensitive' as const } },
            {
              allocatedBags: {
                some: { bagCode: { contains: search, mode: 'insensitive' as const } },
              },
            },
          ],
        }
      : {}),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [total, rows] = await Promise.all([
    prisma.bloodRequest.count({ where }),
    prisma.bloodRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
      include: {
        createdBy: { select: { fullName: true } },
        fulfilledBy: { select: { fullName: true } },
        allocatedBags: {
          orderBy: { expiresAt: 'asc' },
          select: { bagCode: true },
        },
      },
    }),
  ]);

  const items: AdminBloodRequestRecordDTO[] = rows.map((row) => ({
    id: row.id,
    bloodType: row.bloodType as BloodType,
    quantity: row.quantity,
    requesterType: row.requesterType as RequesterType,
    requesterName: row.requesterName,
    contactPhone: row.contactPhone,
    facilityName: row.facilityName,
    urgency: row.urgency as RequestUrgency,
    status: row.status as RequestStatus,
    createdByName: row.createdBy.fullName,
    fulfilledByName: row.fulfilledBy?.fullName ?? null,
    assignedBagCodes: row.allocatedBags.map((b) => b.bagCode),
    createdAt: row.createdAt.toISOString(),
    fulfilledAt: row.fulfilledAt ? row.fulfilledAt.toISOString() : null,
  }));

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

function toScreeningStandardDto(row: {
  id: string;
  minAge: number;
  maxAge: number;
  minWeightKg: number;
  minHemoglobinMale: number;
  minHemoglobinFemale: number;
  minSystolicBp: number;
  maxSystolicBp: number;
  minDiastolicBp: number;
  maxDiastolicBp: number;
  minPulse: number;
  maxPulse: number;
  minTempC: number;
  maxTempC: number;
  updatedById: string | null;
  updatedBy?: { fullName: string } | null;
  updatedAt: Date;
}): DonorScreeningStandardDTO {
  return {
    id: row.id,
    minAge: row.minAge,
    maxAge: row.maxAge,
    minWeightKg: row.minWeightKg,
    minHemoglobinMale: row.minHemoglobinMale,
    minHemoglobinFemale: row.minHemoglobinFemale,
    minSystolicBp: row.minSystolicBp,
    maxSystolicBp: row.maxSystolicBp,
    minDiastolicBp: row.minDiastolicBp,
    maxDiastolicBp: row.maxDiastolicBp,
    minPulse: row.minPulse,
    maxPulse: row.maxPulse,
    minTempC: row.minTempC,
    maxTempC: row.maxTempC,
    updatedById: row.updatedById,
    updatedByName: row.updatedBy?.fullName ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLabStandardDto(row: {
  id: string;
  requireHivNegative: boolean;
  requireHbvNegative: boolean;
  requireHcvNegative: boolean;
  requireSyphilisNegative: boolean;
  requireMalariaNegative: boolean;
  requireVisualPass: boolean;
  defaultShelfLifeDays: number;
  lowStockThreshold: number;
  updatedById: string | null;
  updatedBy?: { fullName: string } | null;
  updatedAt: Date;
}): LabTestStandardDTO {
  return {
    id: row.id,
    requireHivNegative: row.requireHivNegative,
    requireHbvNegative: row.requireHbvNegative,
    requireHcvNegative: row.requireHcvNegative,
    requireSyphilisNegative: row.requireSyphilisNegative,
    requireMalariaNegative: row.requireMalariaNegative,
    requireVisualPass: row.requireVisualPass,
    defaultShelfLifeDays: row.defaultShelfLifeDays,
    lowStockThreshold: row.lowStockThreshold,
    updatedById: row.updatedById,
    updatedByName: row.updatedBy?.fullName ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Retrieves current donor screening and lab testing clinical standards (creating defaults if unseeded).
 */
export async function getStandards(prisma: PrismaClient): Promise<ClinicalStandardsDTO> {
  let screeningRow = await prisma.donorScreeningStandard.findFirst({
    orderBy: { id: 'asc' },
    include: { updatedBy: { select: { fullName: true } } },
  });
  if (!screeningRow) {
    screeningRow = await prisma.donorScreeningStandard.create({
      data: { id: 'default' },
      include: { updatedBy: { select: { fullName: true } } },
    });
  }

  let labRow = await prisma.labTestStandard.findFirst({
    orderBy: { id: 'asc' },
    include: { updatedBy: { select: { fullName: true } } },
  });
  if (!labRow) {
    labRow = await prisma.labTestStandard.create({
      data: { id: 'default' },
      include: { updatedBy: { select: { fullName: true } } },
    });
  }

  return {
    screeningStandard: toScreeningStandardDto(screeningRow),
    labStandard: toLabStandardDto(labRow),
  };
}

/**
 * Updates DonorScreeningStandard and LabTestStandard inside a transaction and records updatedById.
 */
export async function updateStandards(
  prisma: PrismaClient,
  updatedById: string,
  input: UpdateStandardsInput,
): Promise<ClinicalStandardsDTO> {
  const result = await prisma.$transaction(async (tx) => {
    const existingScreening = await tx.donorScreeningStandard.findFirst({
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    const screeningRow = existingScreening
      ? await tx.donorScreeningStandard.update({
          where: { id: existingScreening.id },
          data: {
            ...input.screeningStandard,
            updatedById,
          },
          include: { updatedBy: { select: { fullName: true } } },
        })
      : await tx.donorScreeningStandard.create({
          data: {
            id: 'default',
            ...input.screeningStandard,
            updatedById,
          },
          include: { updatedBy: { select: { fullName: true } } },
        });

    const existingLab = await tx.labTestStandard.findFirst({
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    const labRow = existingLab
      ? await tx.labTestStandard.update({
          where: { id: existingLab.id },
          data: {
            ...input.labStandard,
            updatedById,
          },
          include: { updatedBy: { select: { fullName: true } } },
        })
      : await tx.labTestStandard.create({
          data: {
            id: 'default',
            ...input.labStandard,
            updatedById,
          },
          include: { updatedBy: { select: { fullName: true } } },
        });

    return { screeningRow, labRow };
  });

  return {
    screeningStandard: toScreeningStandardDto(result.screeningRow),
    labStandard: toLabStandardDto(result.labRow),
  };
}

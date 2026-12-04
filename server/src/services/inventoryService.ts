import type { PrismaClient } from '@prisma/client';
import {
  BLOOD_TYPE_LABELS,
  BagStatus,
  BloodType,
  RequestStatus,
  RequestUrgency,
  RequesterType,
  type BloodRequestSummaryDTO,
  type BloodTypeStockDTO,
  type CreateBloodRequestInput,
  type DiscardInventoryBagInput,
  type InventoryBagDTO,
  type InventorySummaryDTO,
} from '@bloodbank/shared';
import { ConflictError, NotFoundError } from '../utils/errors.js';

const ALL_BLOOD_TYPES: readonly BloodType[] = Object.values(BloodType);
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function toInventoryBagDto(
  row: {
    id: string;
    bagCode: string;
    bloodType: string | null;
    volumeMl: number;
    status: string;
    collectedAt: Date;
    expiresAt: Date;
    requestId: string | null;
    discardReason: string | null;
  },
  now: Date,
): InventoryBagDTO {
  return {
    bagId: row.id,
    bagCode: row.bagCode,
    bloodType: (row.bloodType as BloodType | null) ?? null,
    volumeMl: row.volumeMl,
    status: row.status as BagStatus,
    collectedAt: row.collectedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    isExpired: row.expiresAt <= now,
    requestId: row.requestId,
    discardReason: row.discardReason,
  };
}

function toRequestSummaryDto(row: {
  id: string;
  bloodType: string;
  quantity: number;
  requesterType: string;
  requesterName: string;
  contactPhone: string;
  facilityName: string | null;
  patientRef: string | null;
  urgency: string;
  notes: string | null;
  status: string;
  createdAt: Date;
  fulfilledAt: Date | null;
  allocatedBags: Array<{ id: string; bagCode: string; expiresAt: Date }>;
}): BloodRequestSummaryDTO {
  return {
    id: row.id,
    bloodType: row.bloodType as BloodType,
    quantity: row.quantity,
    requesterType: row.requesterType as RequesterType,
    requesterName: row.requesterName,
    contactPhone: row.contactPhone,
    facilityName: row.facilityName,
    patientRef: row.patientRef,
    urgency: row.urgency as RequestUrgency,
    notes: row.notes,
    status: row.status as RequestStatus,
    createdAt: row.createdAt.toISOString(),
    fulfilledAt: row.fulfilledAt ? row.fulfilledAt.toISOString() : null,
    assignedBagCodes: row.allocatedBags.map((b) => b.bagCode),
    assignedBags: row.allocatedBags.map((b) => ({
      bagId: b.id,
      bagCode: b.bagCode,
      expiresAt: b.expiresAt.toISOString(),
    })),
  };
}

/**
 * Computes live non-expired AVAILABLE and RESERVED stock per blood type,
 * low-stock warnings, and units expiring within 7 days.
 */
export async function getStockSummary(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<InventorySummaryDTO> {
  const [labStandard, activeBags] = await Promise.all([
    prisma.labTestStandard.findFirst({ orderBy: { id: 'asc' } }),
    prisma.bloodBag.findMany({
      where: {
        status: { in: [BagStatus.AVAILABLE, BagStatus.RESERVED] },
      },
      orderBy: { expiresAt: 'asc' },
    }),
  ]);

  const lowStockThreshold = labStandard?.lowStockThreshold ?? 5;
  const soonCutoff = new Date(now.getTime() + SEVEN_DAYS_MS);

  const buckets = new Map<
    BloodType,
    { availableCount: number; reservedCount: number; expiringSoonCount: number }
  >();
  for (const bt of ALL_BLOOD_TYPES) {
    buckets.set(bt, { availableCount: 0, reservedCount: 0, expiringSoonCount: 0 });
  }

  const expiringSoonBags: InventoryBagDTO[] = [];
  let totalAvailableUnits = 0;
  let totalReservedUnits = 0;
  let expiredPendingSweepCount = 0;

  for (const bag of activeBags) {
    const bt = bag.bloodType as BloodType | null;
    if (!bt) {
      continue;
    }
    const bucket = buckets.get(bt);
    if (!bucket) {
      continue;
    }

    if (bag.status === BagStatus.AVAILABLE) {
      if (bag.expiresAt <= now) {
        expiredPendingSweepCount += 1;
        continue;
      }
      bucket.availableCount += 1;
      totalAvailableUnits += 1;
      if (bag.expiresAt <= soonCutoff) {
        bucket.expiringSoonCount += 1;
        expiringSoonBags.push(toInventoryBagDto(bag, now));
      }
    } else if (bag.status === BagStatus.RESERVED) {
      bucket.reservedCount += 1;
      totalReservedUnits += 1;
    }
  }

  const byBloodType: BloodTypeStockDTO[] = ALL_BLOOD_TYPES.map((bt) => {
    const counts = buckets.get(bt)!;
    return {
      bloodType: bt,
      availableCount: counts.availableCount,
      reservedCount: counts.reservedCount,
      expiringSoonCount: counts.expiringSoonCount,
      isLowStock: counts.availableCount < lowStockThreshold,
    };
  });

  return {
    lowStockThreshold,
    totalAvailableUnits,
    totalReservedUnits,
    byBloodType,
    expiringSoonBags,
    expiredPendingSweepCount,
  };
}

/**
 * Atomically reserves non-expired AVAILABLE bags using FEFO (expiresAt ASC)
 * and prevents double-booking via a conditional updateMany guard inside $transaction.
 */
export async function createBloodRequest(
  prisma: PrismaClient,
  createdById: string,
  input: CreateBloodRequestInput,
  now: Date = new Date(),
): Promise<BloodRequestSummaryDTO> {
  return prisma.$transaction(async (tx) => {
    const candidates = await tx.bloodBag.findMany({
      where: {
        bloodType: input.bloodType,
        status: BagStatus.AVAILABLE,
        expiresAt: { gt: now },
      },
      orderBy: { expiresAt: 'asc' },
      take: input.quantity,
      select: { id: true, bagCode: true, expiresAt: true },
    });

    if (candidates.length < input.quantity) {
      throw new ConflictError(
        `Insufficient ${BLOOD_TYPE_LABELS[input.bloodType]} stock: requested ${input.quantity}, available ${candidates.length}`,
        {
          availableCount: candidates.length,
          requestedQuantity: input.quantity,
        },
      );
    }

    const requestRecord = await tx.bloodRequest.create({
      data: {
        bloodType: input.bloodType,
        quantity: input.quantity,
        requesterType: input.requesterType,
        requesterName: input.requesterName,
        contactPhone: input.contactPhone,
        facilityName: input.facilityName ?? null,
        patientRef: input.patientRef ?? null,
        urgency: input.urgency,
        notes: input.notes ?? null,
        status: RequestStatus.RESERVED,
        createdById,
      },
    });

    const candidateIds = candidates.map((c) => c.id);
    const updated = await tx.bloodBag.updateMany({
      where: {
        id: { in: candidateIds },
        status: BagStatus.AVAILABLE,
        expiresAt: { gt: now },
      },
      data: {
        status: BagStatus.RESERVED,
        requestId: requestRecord.id,
      },
    });

    if (updated.count !== input.quantity) {
      throw new ConflictError(
        'Selected blood units were allocated concurrently; please retry request',
      );
    }

    return toRequestSummaryDto({
      ...requestRecord,
      allocatedBags: candidates,
    });
  });
}

/**
 * Lists blood requests ordered newest first with optional status or bagCode filter.
 */
export async function listBloodRequests(
  prisma: PrismaClient,
  filters?: { status?: RequestStatus; bagCode?: string },
): Promise<BloodRequestSummaryDTO[]> {
  const trimmedCode = filters?.bagCode?.trim();
  const rows = await prisma.bloodRequest.findMany({
    where: {
      ...(filters?.status ? { status: filters.status } : {}),
      ...(trimmedCode
        ? {
            allocatedBags: {
              some: {
                bagCode: { contains: trimmedCode, mode: 'insensitive' },
              },
            },
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    include: {
      allocatedBags: {
        orderBy: { expiresAt: 'asc' },
        select: { id: true, bagCode: true, expiresAt: true },
      },
    },
  });

  return rows.map(toRequestSummaryDto);
}

/**
 * Confirms physical handover ("Mark Taken") of a RESERVED request,
 * moving the request to FULFILLED and its allocated bags to ISSUED.
 */
export async function fulfillBloodRequest(
  prisma: PrismaClient,
  requestId: string,
  fulfilledById: string,
): Promise<BloodRequestSummaryDTO> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.bloodRequest.findUnique({
      where: { id: requestId },
      include: {
        allocatedBags: {
          orderBy: { expiresAt: 'asc' },
          select: { id: true, bagCode: true, expiresAt: true, status: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError('Blood request not found');
    }

    if (existing.status !== RequestStatus.RESERVED) {
      throw new ConflictError(`Cannot fulfill request with status ${existing.status}`);
    }

    const fulfilledAt = new Date();
    const requestUpdate = await tx.bloodRequest.updateMany({
      where: { id: requestId, status: RequestStatus.RESERVED },
      data: {
        status: RequestStatus.FULFILLED,
        fulfilledById,
        fulfilledAt,
      },
    });

    if (requestUpdate.count !== 1) {
      throw new ConflictError('Request status changed concurrently; please refresh');
    }

    const bagIds = existing.allocatedBags.map((b) => b.id);
    const bagUpdate = await tx.bloodBag.updateMany({
      where: {
        id: { in: bagIds },
        requestId,
        status: BagStatus.RESERVED,
      },
      data: {
        status: BagStatus.ISSUED,
      },
    });

    if (bagUpdate.count !== bagIds.length) {
      throw new ConflictError('Allocated blood bag statuses changed concurrently');
    }

    return toRequestSummaryDto({
      ...existing,
      status: RequestStatus.FULFILLED,
      fulfilledAt,
    });
  });
}

/**
 * Cancels a RESERVED blood request, restoring non-expired bags to AVAILABLE
 * and transitioning already-expired bags to EXPIRED.
 */
export async function cancelBloodRequest(
  prisma: PrismaClient,
  requestId: string,
  now: Date = new Date(),
): Promise<BloodRequestSummaryDTO> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.bloodRequest.findUnique({
      where: { id: requestId },
      include: {
        allocatedBags: {
          orderBy: { expiresAt: 'asc' },
          select: { id: true, bagCode: true, expiresAt: true, status: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError('Blood request not found');
    }

    if (existing.status !== RequestStatus.RESERVED) {
      throw new ConflictError(`Cannot cancel request with status ${existing.status}`);
    }

    const requestUpdate = await tx.bloodRequest.updateMany({
      where: { id: requestId, status: RequestStatus.RESERVED },
      data: { status: RequestStatus.CANCELLED },
    });

    if (requestUpdate.count !== 1) {
      throw new ConflictError('Request status changed concurrently; please refresh');
    }

    const nonExpiredIds = existing.allocatedBags
      .filter((b) => b.expiresAt > now)
      .map((b) => b.id);
    const expiredIds = existing.allocatedBags
      .filter((b) => b.expiresAt <= now)
      .map((b) => b.id);

    if (nonExpiredIds.length > 0) {
      await tx.bloodBag.updateMany({
        where: { id: { in: nonExpiredIds }, requestId, status: BagStatus.RESERVED },
        data: { status: BagStatus.AVAILABLE, requestId: null },
      });
    }

    if (expiredIds.length > 0) {
      await tx.bloodBag.updateMany({
        where: { id: { in: expiredIds }, requestId, status: BagStatus.RESERVED },
        data: { status: BagStatus.EXPIRED, requestId: null },
      });
    }

    return toRequestSummaryDto({
      ...existing,
      status: RequestStatus.CANCELLED,
      allocatedBags: [],
    });
  });
}

/**
 * Lists inventory blood bags with optional status, bloodType, and bagCode filters.
 */
export async function listInventoryBags(
  prisma: PrismaClient,
  filters?: { status?: BagStatus; bloodType?: BloodType; bagCode?: string },
  now: Date = new Date(),
): Promise<InventoryBagDTO[]> {
  const trimmedCode = filters?.bagCode?.trim();
  const rows = await prisma.bloodBag.findMany({
    where: {
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.bloodType ? { bloodType: filters.bloodType } : {}),
      ...(trimmedCode
        ? { bagCode: { contains: trimmedCode, mode: 'insensitive' } }
        : {}),
    },
    orderBy: { expiresAt: 'asc' },
  });

  return rows.map((row) => toInventoryBagDto(row, now));
}

/**
 * Marks an AVAILABLE, EXPIRED, or CONTAMINATED blood bag as DISCARDED with a reason.
 */
export async function discardInventoryBag(
  prisma: PrismaClient,
  bagId: string,
  input: DiscardInventoryBagInput,
  now: Date = new Date(),
): Promise<InventoryBagDTO> {
  return prisma.$transaction(async (tx) => {
    const bag = await tx.bloodBag.findUnique({ where: { id: bagId } });
    if (!bag) {
      throw new NotFoundError('Blood bag not found');
    }

    const discardableStatuses: readonly BagStatus[] = [
      BagStatus.AVAILABLE,
      BagStatus.EXPIRED,
      BagStatus.CONTAMINATED,
    ];
    if (!discardableStatuses.includes(bag.status as BagStatus)) {
      throw new ConflictError(`Cannot discard blood bag in status ${bag.status}`);
    }

    const updated = await tx.bloodBag.updateMany({
      where: { id: bag.id, status: bag.status },
      data: {
        status: BagStatus.DISCARDED,
        discardReason: input.reason,
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError('Blood bag status changed concurrently; please refresh');
    }

    return toInventoryBagDto(
      {
        ...bag,
        status: BagStatus.DISCARDED,
        discardReason: input.reason,
      },
      now,
    );
  });
}

/**
 * Marks all past-expiry AVAILABLE bags as EXPIRED so stock records reflect true availability.
 */
export async function sweepExpiredBags(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<{ expiredCount: number }> {
  const result = await prisma.bloodBag.updateMany({
    where: {
      status: BagStatus.AVAILABLE,
      expiresAt: { lte: now },
    },
    data: {
      status: BagStatus.EXPIRED,
    },
  });

  return { expiredCount: result.count };
}

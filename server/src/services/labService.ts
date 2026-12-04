import type { LabTestStandard, PrismaClient } from '@prisma/client';
import {
  BagStatus,
  BinaryTestResult,
  BloodType,
  ReactiveResult,
  canTransitionBagStatus,
  type DiscardBagInput,
  type LabTestEvaluationDTO,
  type PendingLabBagDTO,
  type SubmitLabTestInput,
} from '@bloodbank/shared';
import { ConflictError, NotFoundError } from '../utils/errors.js';

export interface LabSafetyEvaluation {
  isSafe: boolean;
  problems: string[];
}

export interface ReleasedBagDTO {
  bagId: string;
  bagCode: string;
  bloodType: BloodType;
  status: BagStatus;
}

export interface DiscardedBagDTO {
  bagId: string;
  bagCode: string;
  status: BagStatus;
  discardReason: string;
}

/**
 * Evaluates lab screening results and visual inspection strictly against LabTestStandard.
 */
export function evaluateLabSafety(
  input: SubmitLabTestInput,
  standard: LabTestStandard,
): LabSafetyEvaluation {
  const problems: string[] = [];

  if (standard.requireHivNegative && input.hivResult !== ReactiveResult.NON_REACTIVE) {
    problems.push('HIV screening reactive');
  }
  if (standard.requireHbvNegative && input.hbvResult !== ReactiveResult.NON_REACTIVE) {
    problems.push('Hepatitis B (HBsAg) screening reactive');
  }
  if (standard.requireHcvNegative && input.hcvResult !== ReactiveResult.NON_REACTIVE) {
    problems.push('Hepatitis C (Anti-HCV) screening reactive');
  }
  if (standard.requireSyphilisNegative && input.syphilisResult !== ReactiveResult.NON_REACTIVE) {
    problems.push('Syphilis screening reactive');
  }
  if (standard.requireMalariaNegative && input.malariaResult !== BinaryTestResult.NEGATIVE) {
    problems.push('Malaria screening positive');
  }
  if (standard.requireVisualPass && !input.visualCheckPassed) {
    problems.push('Visual / hemolysis inspection failed');
  }

  return {
    isSafe: problems.length === 0,
    problems,
  };
}

function toDonorRef(donorId: string): string {
  return `D-${donorId.slice(0, 8).toUpperCase()}`;
}

function toLabTestDto(
  labTest: {
    id: string;
    bloodBagId: string;
    confirmedBloodType: string;
    isSafe: boolean;
    problems: string[];
    testedAt: Date;
  },
  bag: { bagCode: string; status: string },
): LabTestEvaluationDTO {
  return {
    labTestId: labTest.id,
    bloodBagId: labTest.bloodBagId,
    bagCode: bag.bagCode,
    confirmedBloodType: labTest.confirmedBloodType as BloodType,
    isSafe: labTest.isSafe,
    problems: labTest.problems,
    bagStatus: bag.status as BagStatus,
    testedAt: labTest.testedAt.toISOString(),
  };
}

/**
 * Lists blood bags awaiting laboratory testing, optionally filtered by bagCode substring.
 */
export async function listPendingBags(
  prisma: PrismaClient,
  bagCodeQuery?: string,
): Promise<PendingLabBagDTO[]> {
  const trimmedCode = bagCodeQuery?.trim();
  const rows = await prisma.bloodBag.findMany({
    where: {
      status: BagStatus.PENDING_TEST,
      ...(trimmedCode
        ? {
            bagCode: {
              contains: trimmedCode,
              mode: 'insensitive',
            },
          }
        : {}),
    },
    orderBy: { collectedAt: 'asc' },
    include: {
      donor: { select: { preliminaryBloodType: true } },
      labTest: true,
    },
  });

  return rows.map((row) => ({
    bagId: row.id,
    bagCode: row.bagCode,
    donorRef: toDonorRef(row.donorId),
    preliminaryBloodType: (row.donor.preliminaryBloodType as BloodType | null) ?? null,
    volumeMl: row.volumeMl,
    status: row.status as BagStatus,
    collectedAt: row.collectedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    labTest: row.labTest ? toLabTestDto(row.labTest, row) : null,
  }));
}

/**
 * Fetches a single blood bag and any recorded lab evaluation for the Lab testing view.
 */
export async function getBagForTesting(
  prisma: PrismaClient,
  bagId: string,
): Promise<PendingLabBagDTO> {
  const row = await prisma.bloodBag.findUnique({
    where: { id: bagId },
    include: {
      donor: { select: { preliminaryBloodType: true } },
      labTest: true,
    },
  });

  if (!row) {
    throw new NotFoundError('Blood bag not found');
  }

  return {
    bagId: row.id,
    bagCode: row.bagCode,
    donorRef: toDonorRef(row.donorId),
    preliminaryBloodType: (row.donor.preliminaryBloodType as BloodType | null) ?? null,
    volumeMl: row.volumeMl,
    status: row.status as BagStatus,
    collectedAt: row.collectedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    labTest: row.labTest ? toLabTestDto(row.labTest, row) : null,
  };
}

/**
 * Evaluates and records a lab test for a PENDING_TEST bag.
 * Contaminated units are immediately locked to CONTAMINATED.
 */
export async function submitLabTest(
  prisma: PrismaClient,
  testedById: string,
  input: SubmitLabTestInput,
): Promise<LabTestEvaluationDTO> {
  return prisma.$transaction(async (tx) => {
    const bag = await tx.bloodBag.findUnique({
      where: { id: input.bloodBagId },
      include: { labTest: { select: { id: true } } },
    });

    if (!bag) {
      throw new NotFoundError('Blood bag not found');
    }

    if (bag.status !== BagStatus.PENDING_TEST || bag.labTest !== null) {
      throw new ConflictError('Blood bag has already been tested or finalized');
    }

    const standard = await tx.labTestStandard.findFirst({
      orderBy: { id: 'asc' },
    });

    if (!standard) {
      throw new NotFoundError('Lab test standard is not configured');
    }

    const evaluation = evaluateLabSafety(input, standard);
    const nextBagStatus = evaluation.isSafe ? BagStatus.PENDING_TEST : BagStatus.CONTAMINATED;

    if (!evaluation.isSafe && !canTransitionBagStatus(bag.status as BagStatus, nextBagStatus)) {
      throw new ConflictError('Invalid blood bag status transition');
    }

    const labTest = await tx.labTest.create({
      data: {
        bloodBagId: bag.id,
        testedById,
        confirmedBloodType: input.confirmedBloodType,
        hivResult: input.hivResult,
        hbvResult: input.hbvResult,
        hcvResult: input.hcvResult,
        syphilisResult: input.syphilisResult,
        malariaResult: input.malariaResult,
        visualCheckPassed: input.visualCheckPassed,
        isSafe: evaluation.isSafe,
        problems: evaluation.problems,
        notes: input.notes ?? null,
      },
    });

    const updatedBag = await tx.bloodBag.update({
      where: { id: bag.id },
      data: {
        bloodType: input.confirmedBloodType,
        status: nextBagStatus,
      },
      select: { bagCode: true, status: true },
    });

    return toLabTestDto(labTest, updatedBag);
  });
}

/**
 * Releases a verified safe blood bag into AVAILABLE inventory.
 * Strictly blocks contaminated or untested bags.
 */
export async function releaseSafeBag(
  prisma: PrismaClient,
  bagId: string,
): Promise<ReleasedBagDTO> {
  return prisma.$transaction(async (tx) => {
    const bag = await tx.bloodBag.findUnique({
      where: { id: bagId },
      include: { labTest: true },
    });

    if (!bag) {
      throw new NotFoundError('Blood bag not found');
    }

    if (!bag.labTest) {
      throw new ConflictError('Blood bag must complete laboratory testing before release');
    }

    if (!bag.labTest.isSafe || bag.status === BagStatus.CONTAMINATED) {
      throw new ConflictError('Contaminated blood bags can never be released to inventory');
    }

    if (!canTransitionBagStatus(bag.status as BagStatus, BagStatus.AVAILABLE)) {
      throw new ConflictError(`Cannot release blood bag from status ${bag.status}`);
    }

    const updated = await tx.bloodBag.updateMany({
      where: { id: bag.id, status: BagStatus.PENDING_TEST },
      data: { status: BagStatus.AVAILABLE },
    });

    if (updated.count !== 1) {
      throw new ConflictError('Blood bag status changed concurrently; please refresh');
    }

    return {
      bagId: bag.id,
      bagCode: bag.bagCode,
      bloodType: (bag.bloodType ?? bag.labTest.confirmedBloodType) as BloodType,
      status: BagStatus.AVAILABLE,
    };
  });
}

/**
 * Marks a CONTAMINATED blood bag as DISCARDED with biohazard reason.
 */
export async function discardContaminatedBag(
  prisma: PrismaClient,
  bagId: string,
  input: DiscardBagInput,
): Promise<DiscardedBagDTO> {
  return prisma.$transaction(async (tx) => {
    const bag = await tx.bloodBag.findUnique({
      where: { id: bagId },
      select: { id: true, bagCode: true, status: true },
    });

    if (!bag) {
      throw new NotFoundError('Blood bag not found');
    }

    if (bag.status !== BagStatus.CONTAMINATED) {
      throw new ConflictError('Only contaminated blood bags can be discarded by the lab');
    }

    const updated = await tx.bloodBag.updateMany({
      where: { id: bag.id, status: BagStatus.CONTAMINATED },
      data: {
        status: BagStatus.DISCARDED,
        discardReason: input.reason,
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError('Blood bag status changed concurrently; please refresh');
    }

    return {
      bagId: bag.id,
      bagCode: bag.bagCode,
      status: BagStatus.DISCARDED,
      discardReason: input.reason,
    };
  });
}

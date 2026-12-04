import type { DonorScreeningStandard, PrismaClient } from '@prisma/client';
import {
  BagStatus,
  Gender,
  type CreateScreeningInput,
  type LogCollectionInput,
  type NurseDashboardSummaryDTO,
  type PrintableBagLabelDTO,
  type ScreeningEvaluationResult,
} from '@bloodbank/shared';
import { generateBagCode } from '../utils/barcode.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';

export interface EligibilityEvaluation {
  isEligible: boolean;
  deferralReasons: string[];
}

function calculateAgeInYears(dateOfBirth: Date, referenceDate: Date): number {
  const birthYear = dateOfBirth.getUTCFullYear();
  const birthMonth = dateOfBirth.getUTCMonth();
  const birthDay = dateOfBirth.getUTCDate();

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth();
  const refDay = referenceDate.getUTCDate();

  let age = refYear - birthYear;
  if (refMonth < birthMonth || (refMonth === birthMonth && refDay < birthDay)) {
    age -= 1;
  }
  return age;
}

/**
 * Evaluates donor vitals, age, and medical questionnaire strictly against DonorScreeningStandard.
 */
export function evaluateDonorEligibility(
  input: CreateScreeningInput,
  standard: DonorScreeningStandard,
  referenceDate: Date = new Date(),
): EligibilityEvaluation {
  const deferralReasons: string[] = [];
  const age = calculateAgeInYears(input.dateOfBirth, referenceDate);

  if (age < standard.minAge || age > standard.maxAge) {
    deferralReasons.push(
      `Donor age (${age}) must be between ${standard.minAge} and ${standard.maxAge} years`,
    );
  }

  if (input.weightKg < standard.minWeightKg) {
    deferralReasons.push(
      `Weight (${input.weightKg} kg) is below minimum ${standard.minWeightKg} kg`,
    );
  }

  const minHemoglobin =
    input.gender === Gender.MALE ? standard.minHemoglobinMale : standard.minHemoglobinFemale;
  if (input.hemoglobin < minHemoglobin) {
    deferralReasons.push(
      `Hemoglobin (${input.hemoglobin} g/dL) is below minimum ${minHemoglobin} g/dL`,
    );
  }

  if (input.systolicBp < standard.minSystolicBp || input.systolicBp > standard.maxSystolicBp) {
    deferralReasons.push(
      `Systolic BP (${input.systolicBp} mmHg) is outside ${standard.minSystolicBp}–${standard.maxSystolicBp} mmHg`,
    );
  }

  if (input.diastolicBp < standard.minDiastolicBp || input.diastolicBp > standard.maxDiastolicBp) {
    deferralReasons.push(
      `Diastolic BP (${input.diastolicBp} mmHg) is outside ${standard.minDiastolicBp}–${standard.maxDiastolicBp} mmHg`,
    );
  }

  if (input.pulse < standard.minPulse || input.pulse > standard.maxPulse) {
    deferralReasons.push(
      `Pulse (${input.pulse} bpm) is outside ${standard.minPulse}–${standard.maxPulse} bpm`,
    );
  }

  if (input.temperatureC < standard.minTempC || input.temperatureC > standard.maxTempC) {
    deferralReasons.push(
      `Body temperature (${input.temperatureC} °C) is outside ${standard.minTempC}–${standard.maxTempC} °C`,
    );
  }

  if (!input.questionnairePassed) {
    deferralReasons.push('Donor did not pass the medical history deferral questionnaire');
  }

  return {
    isEligible: deferralReasons.length === 0,
    deferralReasons,
  };
}

function toDonorRef(donorId: string): string {
  return `D-${donorId.slice(0, 8).toUpperCase()}`;
}

function toPrintableLabelDto(bag: {
  id: string;
  bagCode: string;
  donorId: string;
  volumeMl: number;
  collectedAt: Date;
  expiresAt: Date;
  status: string;
}): PrintableBagLabelDTO {
  return {
    bagId: bag.id,
    bagCode: bag.bagCode,
    donorRef: toDonorRef(bag.donorId),
    volumeMl: bag.volumeMl,
    collectedAt: bag.collectedAt.toISOString(),
    expiresAt: bag.expiresAt.toISOString(),
    status: bag.status as BagStatus,
  };
}

/**
 * Records a new Donor and DonorScreening in a single transaction with server-computed eligibility.
 */
export async function createDonorScreening(
  prisma: PrismaClient,
  screenedById: string,
  input: CreateScreeningInput,
): Promise<ScreeningEvaluationResult> {
  const standard = await prisma.donorScreeningStandard.findFirst({
    orderBy: { id: 'asc' },
  });

  if (!standard) {
    throw new NotFoundError('Donor screening standard is not configured');
  }

  const evaluation = evaluateDonorEligibility(input, standard);

  const created = await prisma.$transaction(async (tx) => {
    const donor = await tx.donor.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        nationalId: input.nationalId ?? null,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        address: input.address ?? null,
        preliminaryBloodType: input.preliminaryBloodType ?? null,
      },
    });

    const screening = await tx.donorScreening.create({
      data: {
        donorId: donor.id,
        screenedById,
        weightKg: input.weightKg,
        hemoglobin: input.hemoglobin,
        systolicBp: input.systolicBp,
        diastolicBp: input.diastolicBp,
        pulse: input.pulse,
        temperatureC: input.temperatureC,
        questionnairePassed: input.questionnairePassed,
        isEligible: evaluation.isEligible,
        deferralReasons: evaluation.deferralReasons,
      },
    });

    return { donor, screening };
  });

  return {
    screeningId: created.screening.id,
    donorId: created.donor.id,
    isEligible: created.screening.isEligible,
    deferralReasons: created.screening.deferralReasons,
    screenedAt: created.screening.screenedAt.toISOString(),
  };
}

/**
 * Logs blood collection for an eligible DonorScreening, generating a unique bagCode
 * and computing expiresAt from LabTestStandard.defaultShelfLifeDays.
 */
export async function logBloodCollection(
  prisma: PrismaClient,
  collectedById: string,
  input: LogCollectionInput,
): Promise<PrintableBagLabelDTO> {
  const bag = await prisma.$transaction(async (tx) => {
    const screening = await tx.donorScreening.findUnique({
      where: { id: input.screeningId },
      include: {
        bloodBag: { select: { id: true } },
      },
    });

    if (!screening) {
      throw new NotFoundError('Donor screening record not found');
    }

    if (!screening.isEligible) {
      throw new ConflictError('Cannot log blood collection for an ineligible donor screening');
    }

    if (screening.bloodBag) {
      throw new ConflictError('A blood collection has already been logged for this screening');
    }

    const labStandard = await tx.labTestStandard.findFirst({
      orderBy: { id: 'asc' },
    });
    const shelfLifeDays = labStandard?.defaultShelfLifeDays ?? 35;

    const collectedAt = new Date();
    const expiresAt = new Date(collectedAt.getTime() + shelfLifeDays * 24 * 60 * 60 * 1000);
    const bagCode = generateBagCode(collectedAt);

    return tx.bloodBag.create({
      data: {
        bagCode,
        donorId: screening.donorId,
        screeningId: screening.id,
        collectedById,
        bloodType: null,
        volumeMl: input.volumeMl,
        status: BagStatus.PENDING_TEST,
        collectedAt,
        expiresAt,
      },
    });
  });

  return toPrintableLabelDto(bag);
}

/**
 * Retrieves the printable bag label DTO without exposing sensitive donor/screening clinical details.
 */
export async function getCollectionLabel(
  prisma: PrismaClient,
  bagId: string,
): Promise<PrintableBagLabelDTO> {
  const bag = await prisma.bloodBag.findUnique({
    where: { id: bagId },
    select: {
      id: true,
      bagCode: true,
      donorId: true,
      volumeMl: true,
      collectedAt: true,
      expiresAt: true,
      status: true,
    },
  });

  if (!bag) {
    throw new NotFoundError('Blood bag not found');
  }

  return toPrintableLabelDto(bag);
}

/**
 * Returns today's nurse activity counts and recent collections for the Nurse dashboard.
 */
export async function getNurseDashboardSummary(
  prisma: PrismaClient,
): Promise<NurseDashboardSummaryDTO> {
  const startOfUtcDay = new Date();
  startOfUtcDay.setUTCHours(0, 0, 0, 0);

  const [screeningsToday, eligibleToday, collectionsToday, recentBags] = await Promise.all([
    prisma.donorScreening.count({ where: { screenedAt: { gte: startOfUtcDay } } }),
    prisma.donorScreening.count({
      where: { screenedAt: { gte: startOfUtcDay }, isEligible: true },
    }),
    prisma.bloodBag.count({ where: { collectedAt: { gte: startOfUtcDay } } }),
    prisma.bloodBag.findMany({
      orderBy: { collectedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        bagCode: true,
        donorId: true,
        volumeMl: true,
        status: true,
        collectedAt: true,
        expiresAt: true,
      },
    }),
  ]);

  return {
    screeningsToday,
    eligibleToday,
    collectionsToday,
    recentCollections: recentBags.map((bag) => ({
      bagId: bag.id,
      bagCode: bag.bagCode,
      donorRef: toDonorRef(bag.donorId),
      volumeMl: bag.volumeMl,
      status: bag.status as BagStatus,
      collectedAt: bag.collectedAt.toISOString(),
      expiresAt: bag.expiresAt.toISOString(),
    })),
  };
}

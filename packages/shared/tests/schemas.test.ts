import { describe, expect, it } from 'vitest';
import {
  BagStatus,
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  Gender,
  ReactiveResult,
  RequestUrgency,
  RequesterType,
  canTransitionBagStatus,
  createBloodRequestSchema,
  createEmployeeSchema,
  createScreeningSchema,
  discardBagSchema,
  logCollectionSchema,
  loginSchema,
  submitLabTestSchema,
  updateEmployeeSchema,
  updateStandardsSchema,
} from '../src/index';

describe('Shared Zod Schemas', () => {
  describe('loginSchema', () => {
    it('accepts valid credentials and trims username', () => {
      const result = loginSchema.safeParse({ username: '  nurse1  ', password: 'secret123' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.username).toBe('nurse1');
      }
    });

    it('rejects short username or short password', () => {
      expect(loginSchema.safeParse({ username: 'ab', password: 'secret123' }).success).toBe(false);
      expect(loginSchema.safeParse({ username: 'admin', password: '123' }).success).toBe(false);
    });
  });

  describe('createScreeningSchema', () => {
    const validScreening = {
      fullName: 'Jane Doe',
      phone: '+15551234567',
      dateOfBirth: '1995-04-12',
      gender: Gender.FEMALE,
      weightKg: 62,
      hemoglobin: 13.2,
      systolicBp: 118,
      diastolicBp: 76,
      pulse: 72,
      temperatureC: 36.7,
      questionnairePassed: true,
    };

    it('accepts valid donor screening payload', () => {
      const result = createScreeningSchema.safeParse(validScreening);
      expect(result.success).toBe(true);
    });

    it('rejects future dateOfBirth, diastolic >= systolic, and out-of-bounds vitals', () => {
      expect(
        createScreeningSchema.safeParse({ ...validScreening, dateOfBirth: '2099-01-01' }).success,
      ).toBe(false);
      expect(
        createScreeningSchema.safeParse({ ...validScreening, systolicBp: 80, diastolicBp: 90 })
          .success,
      ).toBe(false);
      expect(
        createScreeningSchema.safeParse({ ...validScreening, weightKg: 10 }).success,
      ).toBe(false);
      expect(
        createScreeningSchema.safeParse({ ...validScreening, hemoglobin: 30 }).success,
      ).toBe(false);
    });
  });

  describe('logCollectionSchema', () => {
    it('accepts valid UUID and bag volume', () => {
      const result = logCollectionSchema.safeParse({
        screeningId: '550e8400-e29b-41d4-a716-446655440000',
        volumeMl: 450,
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid UUID or out-of-range volume', () => {
      expect(
        logCollectionSchema.safeParse({ screeningId: 'not-a-uuid', volumeMl: 450 }).success,
      ).toBe(false);
      expect(
        logCollectionSchema.safeParse({
          screeningId: '550e8400-e29b-41d4-a716-446655440000',
          volumeMl: 100,
        }).success,
      ).toBe(false);
    });
  });

  describe('submitLabTestSchema & discardBagSchema', () => {
    it('accepts complete lab test submission', () => {
      const result = submitLabTestSchema.safeParse({
        bloodBagId: '550e8400-e29b-41d4-a716-446655440000',
        confirmedBloodType: BloodType.O_POS,
        hivResult: ReactiveResult.NON_REACTIVE,
        hbvResult: ReactiveResult.NON_REACTIVE,
        hcvResult: ReactiveResult.NON_REACTIVE,
        syphilisResult: ReactiveResult.NON_REACTIVE,
        malariaResult: BinaryTestResult.NEGATIVE,
        visualCheckPassed: true,
        notes: 'Clear unit',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid blood type or empty discard reason', () => {
      expect(
        submitLabTestSchema.safeParse({
          bloodBagId: '550e8400-e29b-41d4-a716-446655440000',
          confirmedBloodType: 'Z_POS',
          hivResult: ReactiveResult.NON_REACTIVE,
          hbvResult: ReactiveResult.NON_REACTIVE,
          hcvResult: ReactiveResult.NON_REACTIVE,
          syphilisResult: ReactiveResult.NON_REACTIVE,
          malariaResult: BinaryTestResult.NEGATIVE,
          visualCheckPassed: true,
        }).success,
      ).toBe(false);
      expect(discardBagSchema.safeParse({ reason: '  ' }).success).toBe(false);
    });
  });

  describe('createBloodRequestSchema', () => {
    it('accepts valid phone/in-person blood request', () => {
      const result = createBloodRequestSchema.safeParse({
        bloodType: BloodType.A_NEG,
        quantity: 2,
        requesterType: RequesterType.HOSPITAL,
        requesterName: 'Dr. Mensah',
        contactPhone: '+15559876543',
        facilityName: 'Central General Hospital',
        urgency: RequestUrgency.URGENT,
      });
      expect(result.success).toBe(true);
    });

    it('rejects zero or negative quantity', () => {
      expect(
        createBloodRequestSchema.safeParse({
          bloodType: BloodType.A_NEG,
          quantity: 0,
          requesterType: RequesterType.INDIVIDUAL,
          requesterName: 'Alex Smith',
          contactPhone: '+15559876543',
          urgency: RequestUrgency.ROUTINE,
        }).success,
      ).toBe(false);
      expect(
        createBloodRequestSchema.safeParse({
          bloodType: BloodType.A_NEG,
          quantity: -3,
          requesterType: RequesterType.INDIVIDUAL,
          requesterName: 'Alex Smith',
          contactPhone: '+15559876543',
          urgency: RequestUrgency.ROUTINE,
        }).success,
      ).toBe(false);
    });
  });

  describe('admin schemas', () => {
    it('validates createEmployeeSchema and rejects empty updateEmployeeSchema', () => {
      expect(
        createEmployeeSchema.safeParse({
          fullName: 'Lab Tech One',
          username: 'lab_tech.1',
          password: 'Password123',
          role: EmployeeRole.LAB_TECHNICIAN,
        }).success,
      ).toBe(true);

      expect(updateEmployeeSchema.safeParse({}).success).toBe(false);
      expect(updateEmployeeSchema.safeParse({ isActive: false }).success).toBe(true);
    });

    it('rejects invalid min/max standard ranges', () => {
      const badStandards = {
        screeningStandard: {
          minAge: 65,
          maxAge: 20,
          minWeightKg: 50,
          minHemoglobinMale: 13,
          minHemoglobinFemale: 12.5,
          minSystolicBp: 90,
          maxSystolicBp: 180,
          minDiastolicBp: 60,
          maxDiastolicBp: 100,
          minPulse: 50,
          maxPulse: 100,
          minTempC: 36,
          maxTempC: 37.5,
        },
        labStandard: {
          requireHivNegative: true,
          requireHbvNegative: true,
          requireHcvNegative: true,
          requireSyphilisNegative: true,
          requireMalariaNegative: true,
          requireVisualPass: true,
          defaultShelfLifeDays: 35,
          lowStockThreshold: 5,
        },
      };
      expect(updateStandardsSchema.safeParse(badStandards).success).toBe(false);
    });
  });
});

describe('BloodBag State Machine', () => {
  it('allows valid clinical transitions and blocks terminal circulation reversals', () => {
    expect(canTransitionBagStatus(BagStatus.PENDING_TEST, BagStatus.AVAILABLE)).toBe(true);
    expect(canTransitionBagStatus(BagStatus.PENDING_TEST, BagStatus.CONTAMINATED)).toBe(true);
    expect(canTransitionBagStatus(BagStatus.AVAILABLE, BagStatus.RESERVED)).toBe(true);
    expect(canTransitionBagStatus(BagStatus.RESERVED, BagStatus.ISSUED)).toBe(true);
    expect(canTransitionBagStatus(BagStatus.RESERVED, BagStatus.AVAILABLE)).toBe(true);

    // Terminal circulation guards
    expect(canTransitionBagStatus(BagStatus.CONTAMINATED, BagStatus.AVAILABLE)).toBe(false);
    expect(canTransitionBagStatus(BagStatus.EXPIRED, BagStatus.AVAILABLE)).toBe(false);
    expect(canTransitionBagStatus(BagStatus.DISCARDED, BagStatus.AVAILABLE)).toBe(false);
    expect(canTransitionBagStatus(BagStatus.ISSUED, BagStatus.AVAILABLE)).toBe(false);
  });
});

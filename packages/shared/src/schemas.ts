import { z } from 'zod';
import {
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  Gender,
  ReactiveResult,
  RequestStatus,
  RequesterType,
  RequestUrgency,
} from './enums.js';

const employeeRoleValues = [
  EmployeeRole.COLLECTION_NURSE,
  EmployeeRole.LAB_TECHNICIAN,
  EmployeeRole.INVENTORY_OFFICIAL,
  EmployeeRole.ADMIN,
] as const;

const bloodTypeValues = [
  BloodType.A_POS,
  BloodType.A_NEG,
  BloodType.B_POS,
  BloodType.B_NEG,
  BloodType.AB_POS,
  BloodType.AB_NEG,
  BloodType.O_POS,
  BloodType.O_NEG,
] as const;

const genderValues = [Gender.MALE, Gender.FEMALE, Gender.OTHER] as const;

const requesterTypeValues = [
  RequesterType.HOSPITAL,
  RequesterType.INDIVIDUAL,
  RequesterType.CLINIC,
] as const;

const urgencyValues = [
  RequestUrgency.ROUTINE,
  RequestUrgency.URGENT,
  RequestUrgency.EMERGENCY,
] as const;

const reactiveResultValues = [ReactiveResult.NON_REACTIVE, ReactiveResult.REACTIVE] as const;
const binaryResultValues = [BinaryTestResult.NEGATIVE, BinaryTestResult.POSITIVE] as const;
const requestStatusValues = [
  RequestStatus.RESERVED,
  RequestStatus.FULFILLED,
  RequestStatus.CANCELLED,
] as const;

const trimmedRequiredString = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined));

export const employeeRoleSchema = z.enum(employeeRoleValues);
export const bloodTypeSchema = z.enum(bloodTypeValues);
export const genderSchema = z.enum(genderValues);
export const requesterTypeSchema = z.enum(requesterTypeValues);
export const requestUrgencySchema = z.enum(urgencyValues);
export const reactiveResultSchema = z.enum(reactiveResultValues);
export const binaryTestResultSchema = z.enum(binaryResultValues);
export const requestStatusSchema = z.enum(requestStatusValues);

export const loginSchema = z.object({
  username: trimmedRequiredString(3, 50, 'Username'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const donorDetailsStepSchema = z.object({
  fullName: trimmedRequiredString(2, 120, 'Donor full name'),
  phone: trimmedRequiredString(6, 30, 'Phone number'),
  nationalId: optionalTrimmedString(50),
  dateOfBirth: z.coerce.date().refine((d) => !Number.isNaN(d.getTime()) && d < new Date(), {
    message: 'Date of birth must be a valid past date',
  }),
  gender: genderSchema,
  address: optionalTrimmedString(250),
  preliminaryBloodType: bloodTypeSchema.optional(),
});

export const screeningVitalsStepSchema = z.object({
  weightKg: z.number().min(20, 'Weight must be at least 20 kg').max(300, 'Weight is out of range'),
  hemoglobin: z
    .number()
    .min(4, 'Hemoglobin must be at least 4 g/dL')
    .max(25, 'Hemoglobin is out of range'),
  systolicBp: z.number().int().min(50).max(260),
  diastolicBp: z.number().int().min(30).max(160),
  pulse: z.number().int().min(30).max(220),
  temperatureC: z.number().min(33).max(43),
  questionnairePassed: z.boolean(),
});

export const createScreeningSchema = donorDetailsStepSchema
  .merge(screeningVitalsStepSchema)
  .refine((data) => data.systolicBp > data.diastolicBp, {
    message: 'Systolic blood pressure must be greater than diastolic blood pressure',
    path: ['systolicBp'],
  });

export const logCollectionSchema = z.object({
  screeningId: z.string().uuid('Invalid screening ID'),
  volumeMl: z.number().int().min(200, 'Minimum volume is 200 mL').max(550, 'Maximum volume is 550 mL'),
});

export const submitLabTestSchema = z.object({
  bloodBagId: z.string().uuid('Invalid blood bag ID'),
  confirmedBloodType: bloodTypeSchema,
  hivResult: reactiveResultSchema,
  hbvResult: reactiveResultSchema,
  hcvResult: reactiveResultSchema,
  syphilisResult: reactiveResultSchema,
  malariaResult: binaryTestResultSchema,
  visualCheckPassed: z.boolean(),
  notes: optionalTrimmedString(500),
});

export const discardBagSchema = z.object({
  reason: trimmedRequiredString(3, 300, 'Discard reason'),
});

export const createBloodRequestSchema = z.object({
  bloodType: bloodTypeSchema,
  quantity: z.number().int().min(1, 'Quantity must be at least 1 unit').max(50, 'Maximum 50 units per request'),
  requesterType: requesterTypeSchema,
  requesterName: trimmedRequiredString(2, 120, 'Requester name'),
  contactPhone: trimmedRequiredString(6, 30, 'Contact phone'),
  facilityName: optionalTrimmedString(150),
  patientRef: optionalTrimmedString(80),
  urgency: requestUrgencySchema,
  notes: optionalTrimmedString(500),
});

export const discardInventoryBagSchema = discardBagSchema;

export const createEmployeeSchema = z.object({
  fullName: trimmedRequiredString(2, 120, 'Full name'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores, or hyphens'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: employeeRoleSchema,
});

export const updateEmployeeSchema = z
  .object({
    fullName: trimmedRequiredString(2, 120, 'Full name').optional(),
    role: employeeRoleSchema.optional(),
    isActive: z.boolean().optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.role !== undefined ||
      data.isActive !== undefined ||
      data.password !== undefined,
    {
      message: 'At least one field must be provided to update an employee',
    },
  );

export const updateDonorScreeningStandardSchema = z
  .object({
    minAge: z.number().int().min(16).max(30),
    maxAge: z.number().int().min(40).max(85),
    minWeightKg: z.number().min(40).max(80),
    minHemoglobinMale: z.number().min(10).max(16),
    minHemoglobinFemale: z.number().min(9.5).max(15.5),
    minSystolicBp: z.number().int().min(70).max(120),
    maxSystolicBp: z.number().int().min(130).max(200),
    minDiastolicBp: z.number().int().min(40).max(80),
    maxDiastolicBp: z.number().int().min(85).max(120),
    minPulse: z.number().int().min(40).max(70),
    maxPulse: z.number().int().min(80).max(130),
    minTempC: z.number().min(34.5).max(36.8),
    maxTempC: z.number().min(37.0).max(38.5),
  })
  .superRefine((data, ctx) => {
    if (data.minAge >= data.maxAge) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimum age must be less than maximum age',
        path: ['minAge'],
      });
    }
    if (data.minSystolicBp >= data.maxSystolicBp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimum systolic BP must be less than maximum systolic BP',
        path: ['minSystolicBp'],
      });
    }
    if (data.minDiastolicBp >= data.maxDiastolicBp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimum diastolic BP must be less than maximum diastolic BP',
        path: ['minDiastolicBp'],
      });
    }
    if (data.minPulse >= data.maxPulse) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimum pulse must be less than maximum pulse',
        path: ['minPulse'],
      });
    }
    if (data.minTempC >= data.maxTempC) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimum temperature must be less than maximum temperature',
        path: ['minTempC'],
      });
    }
  });

export const updateLabTestStandardSchema = z.object({
  requireHivNegative: z.boolean(),
  requireHbvNegative: z.boolean(),
  requireHcvNegative: z.boolean(),
  requireSyphilisNegative: z.boolean(),
  requireMalariaNegative: z.boolean(),
  requireVisualPass: z.boolean(),
  defaultShelfLifeDays: z.number().int().min(1).max(90),
  lowStockThreshold: z.number().int().min(1).max(500),
});

export const updateStandardsSchema = z.object({
  screeningStandard: updateDonorScreeningStandardSchema,
  labStandard: updateLabTestStandardSchema,
});

const paginationQueryShape = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const adminScreeningsQuerySchema = z.object({
  ...paginationQueryShape,
  eligibility: z.enum(['ALL', 'ELIGIBLE', 'DEFERRED']).default('ALL'),
  search: optionalTrimmedString(100),
});

export const adminLabTestsQuerySchema = z.object({
  ...paginationQueryShape,
  safety: z.enum(['ALL', 'SAFE', 'CONTAMINATED']).default('ALL'),
  bloodType: bloodTypeSchema.optional(),
  search: optionalTrimmedString(100),
});

export const adminRequestsQuerySchema = z.object({
  ...paginationQueryShape,
  status: requestStatusSchema.optional(),
  bloodType: bloodTypeSchema.optional(),
  search: optionalTrimmedString(100),
});

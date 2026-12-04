import type { z } from 'zod';
import type {
  BagStatus,
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  ReactiveResult,
  RequestStatus,
  RequestUrgency,
  RequesterType,
} from './enums.js';
import type {
  adminLabTestsQuerySchema,
  adminRequestsQuerySchema,
  adminScreeningsQuerySchema,
  createBloodRequestSchema,
  createEmployeeSchema,
  createScreeningSchema,
  discardBagSchema,
  discardInventoryBagSchema,
  logCollectionSchema,
  loginSchema,
  submitLabTestSchema,
  updateDonorScreeningStandardSchema,
  updateEmployeeSchema,
  updateLabTestStandardSchema,
  updateStandardsSchema,
} from './schemas.js';

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateScreeningInput = z.infer<typeof createScreeningSchema>;
export type LogCollectionInput = z.infer<typeof logCollectionSchema>;
export type SubmitLabTestInput = z.infer<typeof submitLabTestSchema>;
export type DiscardBagInput = z.infer<typeof discardBagSchema>;
export type CreateBloodRequestInput = z.infer<typeof createBloodRequestSchema>;
export type DiscardInventoryBagInput = z.infer<typeof discardInventoryBagSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateDonorScreeningStandardInput = z.infer<typeof updateDonorScreeningStandardSchema>;
export type UpdateLabTestStandardInput = z.infer<typeof updateLabTestStandardSchema>;
export type UpdateStandardsInput = z.infer<typeof updateStandardsSchema>;
export type AdminScreeningsQueryInput = z.infer<typeof adminScreeningsQuerySchema>;
export type AdminLabTestsQueryInput = z.infer<typeof adminLabTestsQuerySchema>;
export type AdminRequestsQueryInput = z.infer<typeof adminRequestsQuerySchema>;

export interface AuthUser {
  id: string;
  fullName: string;
  username: string;
  role: EmployeeRole;
  isActive: boolean;
}

export interface EmployeeDTO extends AuthUser {
  createdAt: string;
  updatedAt: string;
}

export interface ScreeningEvaluationResult {
  screeningId: string;
  donorId: string;
  isEligible: boolean;
  deferralReasons: string[];
  screenedAt: string;
}

export interface PrintableBagLabelDTO {
  bagId: string;
  bagCode: string;
  donorRef: string;
  volumeMl: number;
  collectedAt: string;
  expiresAt: string;
  status: BagStatus;
}

export interface NurseCollectionSummaryDTO {
  bagId: string;
  bagCode: string;
  donorRef: string;
  volumeMl: number;
  status: BagStatus;
  collectedAt: string;
  expiresAt: string;
}

export interface NurseDashboardSummaryDTO {
  screeningsToday: number;
  eligibleToday: number;
  collectionsToday: number;
  recentCollections: NurseCollectionSummaryDTO[];
}

export interface LabTestEvaluationDTO {
  labTestId: string;
  bloodBagId: string;
  bagCode: string;
  confirmedBloodType: BloodType;
  isSafe: boolean;
  problems: string[];
  bagStatus: BagStatus;
  testedAt: string;
}

export interface PendingLabBagDTO {
  bagId: string;
  bagCode: string;
  donorRef: string;
  preliminaryBloodType: BloodType | null;
  volumeMl: number;
  status: BagStatus;
  collectedAt: string;
  expiresAt: string;
  labTest: LabTestEvaluationDTO | null;
}

export interface BloodTypeStockDTO {
  bloodType: BloodType;
  availableCount: number;
  reservedCount: number;
  expiringSoonCount: number;
  isLowStock: boolean;
}

export interface AllocatedBagRefDTO {
  bagId: string;
  bagCode: string;
  expiresAt: string;
}

export interface BloodRequestSummaryDTO {
  id: string;
  bloodType: BloodType;
  quantity: number;
  requesterType: RequesterType;
  requesterName: string;
  contactPhone: string;
  facilityName: string | null;
  patientRef: string | null;
  urgency: RequestUrgency;
  notes: string | null;
  status: RequestStatus;
  createdAt: string;
  fulfilledAt: string | null;
  assignedBagCodes: string[];
  assignedBags: AllocatedBagRefDTO[];
}

export interface InventoryBagDTO {
  bagId: string;
  bagCode: string;
  bloodType: BloodType | null;
  volumeMl: number;
  status: BagStatus;
  collectedAt: string;
  expiresAt: string;
  isExpired: boolean;
  requestId: string | null;
  discardReason: string | null;
}

export interface InventorySummaryDTO {
  lowStockThreshold: number;
  totalAvailableUnits: number;
  totalReservedUnits: number;
  byBloodType: BloodTypeStockDTO[];
  expiringSoonBags: InventoryBagDTO[];
  expiredPendingSweepCount: number;
}

export interface PaginatedResultDTO<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminDashboardSummaryDTO {
  totalDonations: number;
  totalScreenings: number;
  eligibleScreenings: number;
  eligibilityRate: number;
  safeLabTests: number;
  contaminatedLabTests: number;
  activeStaffCount: number;
  lowStockThreshold: number;
  totalAvailableUnits: number;
  totalReservedUnits: number;
  stockByBloodType: Array<{
    bloodType: BloodType;
    availableCount: number;
    reservedCount: number;
    isLowStock: boolean;
  }>;
  requests: {
    reserved: number;
    fulfilled: number;
    cancelled: number;
  };
}

export interface AdminScreeningRecordDTO {
  id: string;
  donorName: string;
  donorPhone: string;
  screenedByName: string;
  weightKg: number;
  hemoglobin: number;
  systolicBp: number;
  diastolicBp: number;
  pulse: number;
  temperatureC: number;
  questionnairePassed: boolean;
  isEligible: boolean;
  deferralReasons: string[];
  screenedAt: string;
  bagCode: string | null;
}

export interface AdminLabTestRecordDTO {
  id: string;
  bagCode: string;
  bagStatus: BagStatus;
  confirmedBloodType: BloodType;
  testedByName: string;
  hivResult: ReactiveResult;
  hbvResult: ReactiveResult;
  hcvResult: ReactiveResult;
  syphilisResult: ReactiveResult;
  malariaResult: BinaryTestResult;
  visualCheckPassed: boolean;
  isSafe: boolean;
  problems: string[];
  testedAt: string;
}

export interface AdminBloodRequestRecordDTO {
  id: string;
  bloodType: BloodType;
  quantity: number;
  requesterType: RequesterType;
  requesterName: string;
  contactPhone: string;
  facilityName: string | null;
  urgency: RequestUrgency;
  status: RequestStatus;
  createdByName: string;
  fulfilledByName: string | null;
  assignedBagCodes: string[];
  createdAt: string;
  fulfilledAt: string | null;
}

export interface DonorScreeningStandardDTO {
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
  updatedByName: string | null;
  updatedAt: string;
}

export interface LabTestStandardDTO {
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
  updatedByName: string | null;
  updatedAt: string;
}

export interface ClinicalStandardsDTO {
  screeningStandard: DonorScreeningStandardDTO;
  labStandard: LabTestStandardDTO;
}

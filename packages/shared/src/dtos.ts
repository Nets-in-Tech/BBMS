import type { z } from 'zod';
import type {
  BagStatus,
  BloodType,
  EmployeeRole,
  RequestStatus,
  RequestUrgency,
  RequesterType,
} from './enums';
import type {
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
} from './schemas';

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

export interface AuthUser {
  id: string;
  fullName: string;
  username: string;
  role: EmployeeRole;
  isActive: boolean;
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

export interface BloodTypeStockDTO {
  bloodType: BloodType;
  availableCount: number;
  reservedCount: number;
  expiringSoonCount: number;
  isLowStock: boolean;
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
  status: RequestStatus;
  createdAt: string;
  fulfilledAt: string | null;
  assignedBagCodes: string[];
}

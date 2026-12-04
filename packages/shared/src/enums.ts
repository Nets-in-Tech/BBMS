export const EmployeeRole = {
  COLLECTION_NURSE: 'COLLECTION_NURSE',
  LAB_TECHNICIAN: 'LAB_TECHNICIAN',
  INVENTORY_OFFICIAL: 'INVENTORY_OFFICIAL',
  ADMIN: 'ADMIN',
} as const;
export type EmployeeRole = (typeof EmployeeRole)[keyof typeof EmployeeRole];

export const BloodType = {
  A_POS: 'A_POS',
  A_NEG: 'A_NEG',
  B_POS: 'B_POS',
  B_NEG: 'B_NEG',
  AB_POS: 'AB_POS',
  AB_NEG: 'AB_NEG',
  O_POS: 'O_POS',
  O_NEG: 'O_NEG',
} as const;
export type BloodType = (typeof BloodType)[keyof typeof BloodType];

export const BLOOD_TYPE_LABELS: Record<BloodType, string> = {
  A_POS: 'A+',
  A_NEG: 'A-',
  B_POS: 'B+',
  B_NEG: 'B-',
  AB_POS: 'AB+',
  AB_NEG: 'AB-',
  O_POS: 'O+',
  O_NEG: 'O-',
};

export const BagStatus = {
  PENDING_TEST: 'PENDING_TEST',
  AVAILABLE: 'AVAILABLE',
  RESERVED: 'RESERVED',
  ISSUED: 'ISSUED',
  CONTAMINATED: 'CONTAMINATED',
  EXPIRED: 'EXPIRED',
  DISCARDED: 'DISCARDED',
} as const;
export type BagStatus = (typeof BagStatus)[keyof typeof BagStatus];

export const RequestStatus = {
  RESERVED: 'RESERVED',
  FULFILLED: 'FULFILLED',
  CANCELLED: 'CANCELLED',
} as const;
export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus];

export const RequesterType = {
  HOSPITAL: 'HOSPITAL',
  INDIVIDUAL: 'INDIVIDUAL',
  CLINIC: 'CLINIC',
} as const;
export type RequesterType = (typeof RequesterType)[keyof typeof RequesterType];

export const RequestUrgency = {
  ROUTINE: 'ROUTINE',
  URGENT: 'URGENT',
  EMERGENCY: 'EMERGENCY',
} as const;
export type RequestUrgency = (typeof RequestUrgency)[keyof typeof RequestUrgency];

export const ReactiveResult = {
  NON_REACTIVE: 'NON_REACTIVE',
  REACTIVE: 'REACTIVE',
} as const;
export type ReactiveResult = (typeof ReactiveResult)[keyof typeof ReactiveResult];

export const BinaryTestResult = {
  NEGATIVE: 'NEGATIVE',
  POSITIVE: 'POSITIVE',
} as const;
export type BinaryTestResult = (typeof BinaryTestResult)[keyof typeof BinaryTestResult];

export const Gender = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
  OTHER: 'OTHER',
} as const;
export type Gender = (typeof Gender)[keyof typeof Gender];

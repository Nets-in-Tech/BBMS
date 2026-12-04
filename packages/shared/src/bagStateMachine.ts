import { BagStatus } from './enums.js';

/**
 * Allowed BloodBag.status transitions enforced across backend services.
 * CONTAMINATED, EXPIRED, DISCARDED, and ISSUED can never re-enter AVAILABLE circulation.
 */
export const ALLOWED_BAG_TRANSITIONS: Record<BagStatus, readonly BagStatus[]> = {
  [BagStatus.PENDING_TEST]: [BagStatus.AVAILABLE, BagStatus.CONTAMINATED],
  [BagStatus.AVAILABLE]: [BagStatus.RESERVED, BagStatus.EXPIRED, BagStatus.DISCARDED],
  [BagStatus.RESERVED]: [BagStatus.ISSUED, BagStatus.AVAILABLE, BagStatus.EXPIRED],
  [BagStatus.CONTAMINATED]: [BagStatus.DISCARDED],
  [BagStatus.EXPIRED]: [BagStatus.DISCARDED],
  [BagStatus.DISCARDED]: [],
  [BagStatus.ISSUED]: [],
};

export const TERMINAL_CIRCULATION_STATUSES: readonly BagStatus[] = [
  BagStatus.CONTAMINATED,
  BagStatus.EXPIRED,
  BagStatus.DISCARDED,
  BagStatus.ISSUED,
];

/**
 * Checks whether a BloodBag status transition is permitted by the domain state machine.
 */
export function canTransitionBagStatus(from: BagStatus, to: BagStatus): boolean {
  return ALLOWED_BAG_TRANSITIONS[from].includes(to);
}

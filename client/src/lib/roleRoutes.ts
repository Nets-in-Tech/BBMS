import { EmployeeRole } from '@bloodbank/shared';

export type RoleRoutePath =
  | '/nurse'
  | '/nurse/screen'
  | '/lab'
  | '/inventory'
  | '/inventory/requests'
  | '/inventory/bags'
  | '/admin'
  | '/admin/employees'
  | '/admin/standards';

export interface RoleNavItem {
  label: string;
  to: RoleRoutePath;
}

const ROLE_HOME_PATHS: Record<EmployeeRole, RoleRoutePath> = {
  [EmployeeRole.COLLECTION_NURSE]: '/nurse',
  [EmployeeRole.LAB_TECHNICIAN]: '/lab',
  [EmployeeRole.INVENTORY_OFFICIAL]: '/inventory',
  [EmployeeRole.ADMIN]: '/admin',
};

export const ROLE_LABELS: Record<EmployeeRole, string> = {
  [EmployeeRole.COLLECTION_NURSE]: 'Collection Nurse',
  [EmployeeRole.LAB_TECHNICIAN]: 'Lab Technician',
  [EmployeeRole.INVENTORY_OFFICIAL]: 'Inventory Official',
  [EmployeeRole.ADMIN]: 'Administrator',
};

const ROLE_NAV_ITEMS: Record<EmployeeRole, readonly RoleNavItem[]> = {
  [EmployeeRole.COLLECTION_NURSE]: [
    { label: 'Overview', to: '/nurse' },
    { label: 'New Donor Screening', to: '/nurse/screen' },
  ],
  [EmployeeRole.LAB_TECHNICIAN]: [{ label: 'Pending Lab Queue', to: '/lab' }],
  [EmployeeRole.INVENTORY_OFFICIAL]: [
    { label: 'Stock & New Request', to: '/inventory' },
    { label: 'Requests & Handover', to: '/inventory/requests' },
    { label: 'Bag Inventory & Expiry', to: '/inventory/bags' },
  ],
  [EmployeeRole.ADMIN]: [
    { label: 'Dashboard Overview', to: '/admin' },
    { label: 'Staff & Employees', to: '/admin/employees' },
    { label: 'Clinical Standards', to: '/admin/standards' },
  ],
};

/**
 * Returns the canonical workspace home route for a given employee role.
 */
export function getRoleHomePath(role: EmployeeRole): RoleRoutePath {
  return ROLE_HOME_PATHS[role];
}

/**
 * Returns the navigation links visible to the authenticated employee's role.
 */
export function getRoleNavItems(role: EmployeeRole): readonly RoleNavItem[] {
  return ROLE_NAV_ITEMS[role];
}

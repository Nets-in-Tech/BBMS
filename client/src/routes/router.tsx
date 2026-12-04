import {
  Outlet,
  createBrowserHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import { EmployeeRole } from '@bloodbank/shared';
import type { AuthContextValue } from '../context/AuthContext';
import { LoginPage } from '../features/auth/LoginPage';
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage';
import { AdminEmployeesPage } from '../features/admin/AdminEmployeesPage';
import { AdminStandardsPage } from '../features/admin/AdminStandardsPage';
import { InventoryBagsPage } from '../features/inventory/InventoryBagsPage';
import { InventoryDashboardPage } from '../features/inventory/InventoryDashboardPage';
import { InventoryRequestsPage } from '../features/inventory/InventoryRequestsPage';
import { LabQueuePage } from '../features/lab/LabQueuePage';
import { LabTestPage } from '../features/lab/LabTestPage';
import { NurseDashboardPage } from '../features/nurse/NurseDashboardPage';
import { NurseScreeningPage } from '../features/nurse/NurseScreeningPage';
import { getRoleHomePath } from '../lib/roleRoutes';

export interface RouterContext {
  auth: AuthContextValue;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => <Outlet />,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: ({ context }) => {
    if (!context.auth.user) {
      throw redirect({ to: '/login' });
    }
    throw redirect({ to: getRoleHomePath(context.auth.user.role) });
  },
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: ({ context }) => {
    if (context.auth.user) {
      throw redirect({ to: getRoleHomePath(context.auth.user.role) });
    }
  },
  component: LoginPage,
});

function createRoleGuard(requiredRole: EmployeeRole) {
  return ({ context }: { context: RouterContext }) => {
    if (!context.auth.user) {
      throw redirect({ to: '/login' });
    }
    if (context.auth.user.role !== requiredRole) {
      throw redirect({ to: getRoleHomePath(context.auth.user.role) });
    }
  };
}

const nurseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/nurse',
  beforeLoad: createRoleGuard(EmployeeRole.COLLECTION_NURSE),
  component: NurseDashboardPage,
});

const nurseScreenRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/nurse/screen',
  beforeLoad: createRoleGuard(EmployeeRole.COLLECTION_NURSE),
  component: NurseScreeningPage,
});

const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab',
  beforeLoad: createRoleGuard(EmployeeRole.LAB_TECHNICIAN),
  component: LabQueuePage,
});

const labTestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab/bags/$bagId/test',
  beforeLoad: createRoleGuard(EmployeeRole.LAB_TECHNICIAN),
  component: LabTestPage,
});

const inventoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inventory',
  beforeLoad: createRoleGuard(EmployeeRole.INVENTORY_OFFICIAL),
  component: InventoryDashboardPage,
});

const inventoryRequestsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inventory/requests',
  beforeLoad: createRoleGuard(EmployeeRole.INVENTORY_OFFICIAL),
  component: InventoryRequestsPage,
});

const inventoryBagsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inventory/bags',
  beforeLoad: createRoleGuard(EmployeeRole.INVENTORY_OFFICIAL),
  component: InventoryBagsPage,
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: createRoleGuard(EmployeeRole.ADMIN),
  component: AdminDashboardPage,
});

const adminEmployeesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/employees',
  beforeLoad: createRoleGuard(EmployeeRole.ADMIN),
  component: AdminEmployeesPage,
});

const adminStandardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/standards',
  beforeLoad: createRoleGuard(EmployeeRole.ADMIN),
  component: AdminStandardsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  nurseRoute,
  nurseScreenRoute,
  labRoute,
  labTestRoute,
  inventoryRoute,
  inventoryRequestsRoute,
  inventoryBagsRoute,
  adminRoute,
  adminEmployeesRoute,
  adminStandardsRoute,
]);

/**
 * Creates the TanStack Router instance with role-protected routes.
 * Accepts an optional memory history for isolated tests.
 */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    history: history ?? createBrowserHistory(),
    context: {
      auth: undefined as unknown as AuthContextValue,
    },
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}

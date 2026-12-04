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
import {
  AdminHomePage,
  InventoryHomePage,
  LabHomePage,
  NurseHomePage,
} from '../features/dashboards/RoleHomePages';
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
  component: NurseHomePage,
});

const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab',
  beforeLoad: createRoleGuard(EmployeeRole.LAB_TECHNICIAN),
  component: LabHomePage,
});

const inventoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/inventory',
  beforeLoad: createRoleGuard(EmployeeRole.INVENTORY_OFFICIAL),
  component: InventoryHomePage,
});

const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: createRoleGuard(EmployeeRole.ADMIN),
  component: AdminHomePage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  nurseRoute,
  labRoute,
  inventoryRoute,
  adminRoute,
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

import type { ReactNode } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { LayoutDashboard, LogOut, Settings, Users } from 'lucide-react';
import { EmployeeRole } from '@bloodbank/shared';
import { useAuth } from '../../context/AuthContext';
import {
  ROLE_LABELS,
  getRoleHomePath,
  getRoleNavItems,
  type RoleRoutePath,
} from '../../lib/roleRoutes';
import { BloodDropletLogo, ThemeToggle } from '../BloodBankGraphics';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

function NavIcon({ to }: { to: RoleRoutePath }) {
  if (to === '/admin/employees') {
    return <Users className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (to === '/admin/standards') {
    return <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

/**
 * Authenticated application shell with top bar, optional Admin sidebar navigation,
 * user/role badge, Light/Dark theme toggle, and logout action.
 */
export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) {
    return null;
  }

  const navItems = getRoleNavItems(user.role);
  const homePath = getRoleHomePath(user.role);
  const hasSidebar = user.role === EmployeeRole.ADMIN;

  const handleLogout = async () => {
    await logout();
    await navigate({ to: '/login' });
  };

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <a
        href="#main-content"
        className="visually-hidden rounded-md bg-crimson-700 px-3 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Skip to main content
      </a>

      <header className="print:hidden sticky top-0 z-30 border-b border-rose-200/80 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to={homePath}
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700"
            >
              <BloodDropletLogo className="h-8 w-8" />
              <div className="leading-tight">
                <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  VitalDrop
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Blood Bank System
                </span>
              </div>
            </Link>

            {!hasSidebar ? (
              <nav aria-label="Workspace navigation" className="flex items-center gap-1">
                {navItems.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    activeOptions={{ exact: true }}
                    activeProps={{
                      className:
                        'bg-rose-50 text-crimson-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
                    }}
                    inactiveProps={{
                      className:
                        'border-transparent text-slate-600 hover:bg-stone-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                    }}
                    className="rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {user.fullName}
              </span>
              <Badge tone="crimson">{ROLE_LABELS[user.role]}</Badge>
            </div>

            <ThemeToggle />

            <Button variant="outline" onClick={handleLogout} aria-label="Log out">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Log out</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        {hasSidebar ? (
          <aside
            aria-label="Administrator sidebar"
            className="print:hidden w-full shrink-0 lg:w-64"
          >
            <nav
              aria-label="Admin navigation"
              className="rounded-xl border border-rose-200/70 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Admin Console
              </p>
              <ul className="flex flex-row flex-wrap gap-1 lg:flex-col">
                {navItems.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      activeOptions={{ exact: true }}
                      activeProps={{
                        className:
                          'bg-rose-50 text-crimson-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
                      }}
                      inactiveProps={{
                        className:
                          'border-transparent text-slate-700 hover:bg-stone-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                      }}
                      className="flex min-h-[42px] items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700"
                    >
                      <NavIcon to={item.to} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        ) : null}

        <main id="main-content" className="min-w-0 flex-1">
          <div className="mb-6 print:hidden">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{subtitle}</p>
            ) : null}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

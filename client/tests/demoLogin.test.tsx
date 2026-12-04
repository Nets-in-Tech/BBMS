import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EmployeeRole, type AuthUser } from '@bloodbank/shared';
import { App } from '../src/App';
import { createAppQueryClient } from '../src/lib/queryClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Demo Access (Capstone Evaluators) Login Flow & Role Sidebars', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('logs each demo evaluator role directly into its perspective page and sidebar without filling inputs', async () => {
    const scenarios = [
      {
        buttonLabel: 'Login as Admin',
        expectedUsername: 'admin',
        expectedPath: '/admin',
        expectedSidebarNav: 'Admin navigation',
        expectedSidebarHeading: 'Admin Console',
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          fullName: 'System Administrator',
          username: 'admin',
          role: EmployeeRole.ADMIN,
          isActive: true,
        } satisfies AuthUser,
      },
      {
        buttonLabel: 'Login as Nurse',
        expectedUsername: 'nurse.demo',
        expectedPath: '/nurse',
        expectedSidebarNav: 'Collection Nurse navigation',
        expectedSidebarHeading: 'Collection Station',
        user: {
          id: '22222222-2222-4222-8222-222222222222',
          fullName: 'Maya Nurse',
          username: 'nurse.demo',
          role: EmployeeRole.COLLECTION_NURSE,
          isActive: true,
        } satisfies AuthUser,
      },
      {
        buttonLabel: 'Login as Lab Tech',
        expectedUsername: 'lab.demo',
        expectedPath: '/lab',
        expectedSidebarNav: 'Lab Technician navigation',
        expectedSidebarHeading: 'Laboratory Queue',
        user: {
          id: '33333333-3333-4333-8333-333333333333',
          fullName: 'Leo LabTech',
          username: 'lab.demo',
          role: EmployeeRole.LAB_TECHNICIAN,
          isActive: true,
        } satisfies AuthUser,
      },
      {
        buttonLabel: 'Login as Inventory Official',
        expectedUsername: 'inventory.demo',
        expectedPath: '/inventory',
        expectedSidebarNav: 'Inventory Official navigation',
        expectedSidebarHeading: 'Inventory Control',
        user: {
          id: '44444444-4444-4444-8444-444444444444',
          fullName: 'Nora Inventory',
          username: 'inventory.demo',
          role: EmployeeRole.INVENTORY_OFFICIAL,
          isActive: true,
        } satisfies AuthUser,
      },
    ];

    for (const scenario of scenarios) {
      let postedUsername = '';
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/auth/me') {
          return jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
        }
        if (url === '/api/auth/login' && init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as { username: string };
          postedUsername = body.username;
          return jsonResponse({ user: scenario.user }, 200);
        }
        if (url === '/api/admin/dashboard') {
          return jsonResponse({
            totalDonations: 0,
            totalScreenings: 0,
            eligibleScreenings: 0,
            eligibilityRate: 0,
            safeLabTests: 0,
            contaminatedLabTests: 0,
            activeStaffCount: 4,
            lowStockThreshold: 5,
            totalAvailableUnits: 0,
            totalReservedUnits: 0,
            stockByBloodType: [],
            requests: { reserved: 0, fulfilled: 0, cancelled: 0 },
          });
        }
        if (url.startsWith('/api/admin/screenings')) {
          return jsonResponse({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 1 });
        }
        if (url === '/api/nurse/dashboard') {
          return jsonResponse({
            screeningsToday: 0,
            eligibleToday: 0,
            collectionsToday: 0,
            recentCollections: [],
          });
        }
        if (url.startsWith('/api/lab/bags/pending')) {
          return jsonResponse({ bags: [] });
        }
        if (url === '/api/inventory/summary') {
          return jsonResponse({
            lowStockThreshold: 5,
            totalAvailableUnits: 0,
            totalReservedUnits: 0,
            byBloodType: [],
            expiringSoonBags: [],
            expiredPendingSweepCount: 0,
          });
        }
        return jsonResponse({}, 404);
      });
      vi.stubGlobal('fetch', fetchMock);

      const history = createMemoryHistory({ initialEntries: ['/login'] });
      const { unmount } = render(
        <App history={history} queryClient={createAppQueryClient()} />,
      );

      expect(await screen.findByText('Demo Access (Capstone Evaluators)')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: scenario.buttonLabel }));

      // Input fields must remain untouched/empty when clicking demo buttons
      expect(screen.getByLabelText(/Username/i)).toHaveValue('');
      expect(screen.getByLabelText(/^Password/i)).toHaveValue('');

      await waitFor(() => {
        expect(history.location.pathname).toBe(scenario.expectedPath);
      });
      expect(postedUsername).toBe(scenario.expectedUsername);

      // Menu items appear in the left sidebar rather than the top navbar
      expect(
        await screen.findByRole('navigation', { name: scenario.expectedSidebarNav }),
      ).toBeInTheDocument();
      expect(screen.getByText(scenario.expectedSidebarHeading)).toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Workspace navigation' }),
      ).not.toBeInTheDocument();

      unmount();
    }
  });

  it('displays an alert and keeps inputs empty if a demo login request fails', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url === '/api/auth/login' && init?.method === 'POST') {
        return jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'Invalid username or password' } },
          401,
        );
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/login'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const nurseBtn = await screen.findByRole('button', { name: 'Login as Nurse' });
    fireEvent.click(nurseBtn);

    expect(await screen.findByText('Invalid username or password')).toBeInTheDocument();
    expect(screen.getByLabelText(/Username/i)).toHaveValue('');
    expect(screen.getByLabelText(/^Password/i)).toHaveValue('');
    expect(history.location.pathname).toBe('/login');
  });
});

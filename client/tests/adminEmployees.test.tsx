import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EmployeeRole, type AuthUser, type EmployeeDTO } from '@bloodbank/shared';
import { App } from '../src/App';
import { createAppQueryClient } from '../src/lib/queryClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ADMIN_USER: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  fullName: 'System Admin',
  username: 'admin',
  role: EmployeeRole.ADMIN,
  isActive: true,
};

describe('Admin Sidebar & Employee Management UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        this.removeAttribute('open');
      };
    }
  });

  it('renders Admin sidebar links and navigates from /admin to /admin/employees', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: ADMIN_USER }, 200);
      if (url === '/api/admin/employees') {
        return jsonResponse({
          employees: [
            {
              ...ADMIN_USER,
              createdAt: '2026-12-01T00:00:00.000Z',
              updatedAt: '2026-12-01T00:00:00.000Z',
            },
          ],
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/admin'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const sidebarNav = await screen.findByRole('navigation', { name: 'Admin navigation' });
    expect(sidebarNav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard Overview' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Staff & Employees' }));

    expect(await screen.findByRole('heading', { name: 'Staff & Employees' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add New Employee' })).toBeInTheDocument();
  });

  it('validates Add Employee inputs and creates a Collection Nurse in the directory', async () => {
    const employees: EmployeeDTO[] = [
      {
        ...ADMIN_USER,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: ADMIN_USER }, 200);
      if (url === '/api/admin/employees' && (!init?.method || init.method === 'GET')) {
        return jsonResponse({ employees });
      }
      if (url === '/api/admin/employees' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as {
          fullName: string;
          username: string;
          role: EmployeeRole;
        };
        const created: EmployeeDTO = {
          id: '22222222-2222-4222-8222-222222222222',
          fullName: body.fullName,
          username: body.username,
          role: body.role,
          isActive: true,
          createdAt: '2026-12-04T12:00:00.000Z',
          updatedAt: '2026-12-04T12:00:00.000Z',
        };
        employees.push(created);
        return jsonResponse({ employee: created }, 201);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/admin/employees'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const addBtn = await screen.findByRole('button', { name: 'Add Employee' });
    fireEvent.click(addBtn);

    // Inline Zod errors shown without hitting POST
    expect(await screen.findByText(/Full name must be at least 2 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Username must be at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Password must be at least 8 characters/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice Nurse' } });
    fireEvent.change(screen.getByLabelText(/^Username/i), { target: { value: 'nurse1' } });
    fireEvent.change(screen.getByLabelText(/^Initial Password/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText(/^Role \*/i), {
      target: { value: EmployeeRole.COLLECTION_NURSE },
    });

    fireEvent.click(addBtn);

    expect(
      await screen.findByText(/Added Alice Nurse \(@nurse1\) as Collection Nurse/i),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('@nurse1')).toBeInTheDocument();
    });
  });

  it('surfaces server 409 error when attempting to deactivate the last active admin', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: ADMIN_USER }, 200);
      if (url === '/api/admin/employees') {
        return jsonResponse({
          employees: [
            {
              ...ADMIN_USER,
              createdAt: '2026-12-01T00:00:00.000Z',
              updatedAt: '2026-12-01T00:00:00.000Z',
            },
          ],
        });
      }
      if (url.startsWith('/api/admin/employees/') && init?.method === 'PATCH') {
        return jsonResponse(
          {
            error: {
              code: 'CONFLICT',
              message: 'Cannot deactivate or demote the last active administrator',
            },
          },
          409,
        );
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/admin/employees'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const deactivateBtn = await screen.findByRole('button', { name: 'Deactivate' });
    fireEvent.click(deactivateBtn);

    expect(
      await screen.findByText('Cannot deactivate or demote the last active administrator'),
    ).toBeInTheDocument();
  });
});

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

describe('Phase 3 Auth, Login Validation & Role Routing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('shows inline Zod validation errors on empty/invalid login submit and skips API call', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401),
    );
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/login'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const submitBtn = await screen.findByRole('button', { name: 'Sign In' });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Username must be at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Password must be at least 6 characters/i)).toBeInTheDocument();

    const usernameInput = screen.getByLabelText(/Username/i);
    expect(usernameInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.activeElement).toBe(usernameInput);

    // Only /api/auth/me was called on boot; /api/auth/login must NOT have been called
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', expect.anything());
  });

  it('redirects unauthenticated visits to /nurse and /admin to /login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401),
      ),
    );

    const nurseHistory = createMemoryHistory({ initialEntries: ['/nurse'] });
    const { unmount } = render(
      <App history={nurseHistory} queryClient={createAppQueryClient()} />,
    );
    expect(await screen.findByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();
    await waitFor(() => {
      expect(nurseHistory.location.pathname).toBe('/login');
    });
    unmount();

    const adminHistory = createMemoryHistory({ initialEntries: ['/admin'] });
    render(<App history={adminHistory} queryClient={createAppQueryClient()} />);
    expect(await screen.findByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();
    await waitFor(() => {
      expect(adminHistory.location.pathname).toBe('/login');
    });
  });

  it('redirects an authenticated COLLECTION_NURSE away from /lab to /nurse', async () => {
    const nurseUser: AuthUser = {
      id: '11111111-1111-4111-8111-111111111111',
      fullName: 'Alice Nurse',
      username: 'nurse1',
      role: EmployeeRole.COLLECTION_NURSE,
      isActive: true,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ user: nurseUser }, 200)),
    );

    const history = createMemoryHistory({ initialEntries: ['/lab'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    expect(
      await screen.findByRole('heading', { name: 'Collection Nurse Workspace' }),
    ).toBeInTheDocument();
    expect(history.location.pathname).toBe('/nurse');
    expect(screen.getByText('Alice Nurse')).toBeInTheDocument();
    expect(screen.getByText('Collection Nurse')).toBeInTheDocument();
  });

  it('logs in via /login and redirects to role home, then logs out back to /login', async () => {
    const labUser: AuthUser = {
      id: '22222222-2222-4222-8222-222222222222',
      fullName: 'Sam Lab',
      username: 'lab1',
      role: EmployeeRole.LAB_TECHNICIAN,
      isActive: true,
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') {
        return jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401);
      }
      if (url === '/api/auth/login') {
        return jsonResponse({ user: labUser }, 200);
      }
      if (url === '/api/auth/logout') {
        return jsonResponse({ message: 'Logged out successfully' }, 200);
      }
      if (url.startsWith('/api/lab/bags/pending')) {
        return jsonResponse({ bags: [] }, 200);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/login'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    fireEvent.change(await screen.findByLabelText(/Username/i), { target: { value: 'lab1' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'Password123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(
      await screen.findByRole('heading', { name: 'Laboratory Testing Queue' }),
    ).toBeInTheDocument();
    expect(history.location.pathname).toBe('/lab');

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();
    });
    expect(history.location.pathname).toBe('/login');
  });
});

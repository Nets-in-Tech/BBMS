import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { createAppQueryClient } from '../src/lib/queryClient';

describe('Client Phase 3 Smoke Test', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('boots to the VitalDrop login view when unauthenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    const history = createMemoryHistory({ initialEntries: ['/'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();
    });
    expect(screen.getByText('VitalDrop')).toBeInTheDocument();
  });
});

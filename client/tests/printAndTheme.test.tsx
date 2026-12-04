import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BagStatus, EmployeeRole, type AuthUser, type PrintableBagLabelDTO } from '@bloodbank/shared';
import { App } from '../src/App';
import { ThemeProvider } from '../src/context/ThemeContext';
import { PrintableBagLabelCard } from '../src/features/nurse/PrintableBagLabelCard';
import { createAppQueryClient } from '../src/lib/queryClient';

const SAMPLE_LABEL: PrintableBagLabelDTO = {
  bagId: 'b1000000-0000-4000-8000-000000000001',
  bagCode: 'BB-20261204-0042',
  donorRef: 'DNR-42A1',
  volumeMl: 450,
  collectedAt: '2026-12-04T12:00:00.000Z',
  expiresAt: '2027-01-08T12:00:00.000Z',
  status: BagStatus.PENDING_TEST,
};

const NURSE_USER: AuthUser = {
  id: '22222222-2222-4222-8222-222222222222',
  fullName: 'Alice Nurse',
  username: 'nurse1',
  role: EmployeeRole.COLLECTION_NURSE,
  isActive: true,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Phase 8.2 Print Label Contrast, Droplet Branding & Theme Gate', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders high-contrast light printable label card in both Light and Dark modes and calls window.print()', () => {
    const printSpy = vi.fn();
    vi.stubGlobal('print', printSpy);

    const { rerender } = render(
      <ThemeProvider>
        <PrintableBagLabelCard label={SAMPLE_LABEL} />
      </ThemeProvider>,
    );

    const card = screen.getByRole('article', { name: /Blood bag label BB-20261204-0042/i });
    expect(card).toHaveClass('printable-bag-label', 'bg-white', 'text-slate-950');
    expect(screen.getByRole('img', { name: /Code 128 barcode for BB-20261204-0042/i })).toBeInTheDocument();

    // Toggle dark mode on root document and re-verify label stays locked to light/high-contrast surface
    document.documentElement.classList.add('dark');
    window.localStorage.setItem('bb_theme', 'dark');
    rerender(
      <ThemeProvider>
        <PrintableBagLabelCard label={SAMPLE_LABEL} />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(card).toHaveClass('printable-bag-label', 'bg-white', 'text-slate-950');

    fireEvent.click(screen.getByRole('button', { name: /Print \/ Save as PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('hides chrome/navigation in @media print when Nurse reprints a bag label from dashboard', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: NURSE_USER });
      if (url === '/api/nurse/dashboard') {
        return jsonResponse({
          screeningsToday: 1,
          eligibleToday: 1,
          collectionsToday: 1,
          recentCollections: [
            {
              bagId: SAMPLE_LABEL.bagId,
              bagCode: SAMPLE_LABEL.bagCode,
              donorRef: SAMPLE_LABEL.donorRef,
              volumeMl: SAMPLE_LABEL.volumeMl,
              status: SAMPLE_LABEL.status,
              collectedAt: SAMPLE_LABEL.collectedAt,
              expiresAt: SAMPLE_LABEL.expiresAt,
            },
          ],
        });
      }
      if (url === `/api/nurse/collections/${SAMPLE_LABEL.bagId}`) {
        return jsonResponse({ label: SAMPLE_LABEL });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/nurse'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const viewLabelBtn = await screen.findByRole('button', { name: 'View Label' });
    fireEvent.click(viewLabelBtn);

    const article = await screen.findByRole('article', {
      name: /Blood bag label BB-20261204-0042/i,
    });
    expect(article).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveClass('print:hidden');
  });

  it('renders blood-droplet login artwork and defaults to Light mode for unauthenticated visitors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'No session' } }, 401)),
    );

    const history = createMemoryHistory({ initialEntries: ['/login'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    expect(await screen.findByText('VitalDrop Clinical Suite')).toBeInTheDocument();
    expect(screen.getByText(/Every verified unit connects a generous donor/i)).toBeInTheDocument();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(screen.getByRole('button', { name: /Switch to dark theme/i })).toBeInTheDocument();
  });
});

import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BagStatus,
  BloodType,
  EmployeeRole,
  type AuthUser,
  type PendingLabBagDTO,
} from '@bloodbank/shared';
import { App } from '../src/App';
import { createAppQueryClient } from '../src/lib/queryClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const LAB_USER: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  fullName: 'Sam Lab',
  username: 'lab1',
  role: EmployeeRole.LAB_TECHNICIAN,
  isActive: true,
};

const BAG_1_ID = '550e8400-e29b-41d4-a716-446655440010';
const BAG_2_ID = '550e8400-e29b-41d4-a716-446655440020';

const PENDING_BAGS: PendingLabBagDTO[] = [
  {
    bagId: BAG_1_ID,
    bagCode: 'BB-20261204-SAFE01',
    donorRef: 'D-99991111',
    preliminaryBloodType: BloodType.O_POS,
    volumeMl: 450,
    status: BagStatus.PENDING_TEST,
    collectedAt: '2026-12-04T10:00:00.000Z',
    expiresAt: '2027-01-08T10:00:00.000Z',
    labTest: null,
  },
  {
    bagId: BAG_2_ID,
    bagCode: 'BB-20261204-BAD002',
    donorRef: 'D-99992222',
    preliminaryBloodType: null,
    volumeMl: 450,
    status: BagStatus.PENDING_TEST,
    collectedAt: '2026-12-04T10:05:00.000Z',
    expiresAt: '2027-01-08T10:05:00.000Z',
    labTest: null,
  },
];

describe('Phase 5.2 Lab Queue, Barcode Lookup & Testing UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('filters pending bags by barcode search and navigates to matching bag test page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/auth/me') return jsonResponse({ user: LAB_USER }, 200);
        if (url.startsWith('/api/lab/bags/pending')) {
          const parsedUrl = new URL(url, 'http://localhost');
          const code = parsedUrl.searchParams.get('bagCode') ?? '';
          const filtered = code
            ? PENDING_BAGS.filter((b) => b.bagCode.toLowerCase().includes(code.toLowerCase()))
            : PENDING_BAGS;
          return jsonResponse({ bags: filtered }, 200);
        }
        if (url === `/api/lab/bags/${BAG_1_ID}`) {
          return jsonResponse({ bag: PENDING_BAGS[0] }, 200);
        }
        return jsonResponse({}, 404);
      }),
    );

    const history = createMemoryHistory({ initialEntries: ['/lab'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    expect(await screen.findByText('BB-20261204-SAFE01')).toBeInTheDocument();
    expect(screen.getByText('BB-20261204-BAD002')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Barcode \/ Bag ID/i);
    fireEvent.change(searchInput, { target: { value: 'BB-20261204-SAFE01' } });

    await waitFor(() => {
      expect(screen.getByText('BB-20261204-SAFE01')).toBeInTheDocument();
      expect(screen.queryByText('BB-20261204-BAD002')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Open Matching Bag' }));

    expect(
      await screen.findByRole('heading', { name: 'Lab Test & ABO/Rh Grouping Form' }),
    ).toBeInTheDocument();
    expect(history.location.pathname).toBe(`/lab/bags/${BAG_1_ID}/test`);
  });

  it('triggers Zod validation error when confirmed blood type is missing', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: LAB_USER }, 200);
      if (url === `/api/lab/bags/${BAG_1_ID}`) return jsonResponse({ bag: PENDING_BAGS[0] }, 200);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: [`/lab/bags/${BAG_1_ID}/test`] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const submitBtn = await screen.findByRole('button', { name: 'Submit Lab Results' });
    fireEvent.click(submitBtn);

    expect(await screen.findByText('Confirmed ABO/Rh blood type is required.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/lab/tests', expect.anything());
  });

  it('renders Mark Safe / Release to Inventory for safe units and releases on click', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: LAB_USER }, 200);
      if (url === `/api/lab/bags/${BAG_1_ID}`) return jsonResponse({ bag: PENDING_BAGS[0] }, 200);
      if (url === '/api/lab/tests' && init?.method === 'POST') {
        return jsonResponse(
          {
            result: {
              labTestId: '77771111-0000-4000-8000-000000000000',
              bloodBagId: BAG_1_ID,
              bagCode: 'BB-20261204-SAFE01',
              confirmedBloodType: BloodType.O_POS,
              isSafe: true,
              problems: [],
              bagStatus: BagStatus.PENDING_TEST,
              testedAt: '2026-12-04T11:00:00.000Z',
            },
          },
          201,
        );
      }
      if (url === `/api/lab/bags/${BAG_1_ID}/release` && init?.method === 'POST') {
        return jsonResponse(
          {
            bag: {
              bagId: BAG_1_ID,
              bagCode: 'BB-20261204-SAFE01',
              bloodType: BloodType.O_POS,
              status: BagStatus.AVAILABLE,
            },
          },
          200,
        );
      }
      if (url.startsWith('/api/lab/bags/pending')) return jsonResponse({ bags: [] }, 200);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: [`/lab/bags/${BAG_1_ID}/test`] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const bloodSelect = await screen.findByLabelText(/Confirmed Blood Type/i);
    fireEvent.change(bloodSelect, { target: { value: BloodType.O_POS } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Lab Results' }));

    expect(
      await screen.findByText(/Blood Status: Safe — Ready for Inventory/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /log collection/i })).not.toBeInTheDocument();

    const releaseBtn = screen.getByRole('button', { name: 'Mark Safe / Release to Inventory' });
    fireEvent.click(releaseBtn);

    expect(await screen.findByText(/Available Inventory/i)).toBeInTheDocument();
  });

  it('renders problem list and blocks release for contaminated units, allowing biohazard discard', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: LAB_USER }, 200);
      if (url === `/api/lab/bags/${BAG_2_ID}`) return jsonResponse({ bag: PENDING_BAGS[1] }, 200);
      if (url === '/api/lab/tests' && init?.method === 'POST') {
        return jsonResponse(
          {
            result: {
              labTestId: '77772222-0000-4000-8000-000000000000',
              bloodBagId: BAG_2_ID,
              bagCode: 'BB-20261204-BAD002',
              confirmedBloodType: BloodType.A_POS,
              isSafe: false,
              problems: ['HIV screening reactive'],
              bagStatus: BagStatus.CONTAMINATED,
              testedAt: '2026-12-04T11:00:00.000Z',
            },
          },
          201,
        );
      }
      if (url === `/api/lab/bags/${BAG_2_ID}/discard` && init?.method === 'POST') {
        return jsonResponse(
          {
            bag: {
              bagId: BAG_2_ID,
              bagCode: 'BB-20261204-BAD002',
              status: BagStatus.DISCARDED,
              discardReason: 'Reactive screening / biohazard quarantine',
            },
          },
          200,
        );
      }
      if (url.startsWith('/api/lab/bags/pending')) return jsonResponse({ bags: [] }, 200);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: [`/lab/bags/${BAG_2_ID}/test`] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    fireEvent.change(await screen.findByLabelText(/Confirmed Blood Type/i), {
      target: { value: BloodType.A_POS },
    });
    const reactiveRadios = screen.getAllByRole('radio', { name: 'Reactive' });
    fireEvent.click(reactiveRadios[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Submit Lab Results' }));

    expect(
      await screen.findByText(/Blood Status: Contaminated — Quarantined/i),
    ).toBeInTheDocument();
    expect(screen.getByText('HIV screening reactive')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Release to Inventory/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark Biohazard / Discard' }));
    expect(await screen.findByText(/Biohazard Discarded/i)).toBeInTheDocument();
  });
});

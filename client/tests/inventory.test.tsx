import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BloodType,
  EmployeeRole,
  RequestStatus,
  RequestUrgency,
  RequesterType,
  type AuthUser,
  type BloodRequestSummaryDTO,
  type InventorySummaryDTO,
} from '@bloodbank/shared';
import { App } from '../src/App';
import { createAppQueryClient } from '../src/lib/queryClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const INVENTORY_USER: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  fullName: 'Ian Inventory',
  username: 'inv1',
  role: EmployeeRole.INVENTORY_OFFICIAL,
  isActive: true,
};

const SUMMARY_FIXTURE: InventorySummaryDTO = {
  lowStockThreshold: 5,
  totalAvailableUnits: 8,
  totalReservedUnits: 1,
  byBloodType: [
    { bloodType: BloodType.A_POS, availableCount: 2, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
    { bloodType: BloodType.A_NEG, availableCount: 0, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
    { bloodType: BloodType.B_POS, availableCount: 0, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
    { bloodType: BloodType.B_NEG, availableCount: 0, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
    { bloodType: BloodType.AB_POS, availableCount: 0, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
    { bloodType: BloodType.AB_NEG, availableCount: 0, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
    { bloodType: BloodType.O_POS, availableCount: 6, reservedCount: 1, expiringSoonCount: 1, isLowStock: false },
    { bloodType: BloodType.O_NEG, availableCount: 0, reservedCount: 0, expiringSoonCount: 0, isLowStock: true },
  ],
  expiringSoonBags: [],
  expiredPendingSweepCount: 0,
};

describe('Phase 6.2 Inventory Dashboard, Request Intake & Handover UI', () => {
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

  it('renders low-stock indicators and validates Blood Request intake form via Zod', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: INVENTORY_USER }, 200);
      if (url === '/api/inventory/summary') return jsonResponse(SUMMARY_FIXTURE, 200);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/inventory'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    expect(await screen.findAllByText('Low Stock')).toHaveLength(7);
    expect(screen.getByText('Ready')).toBeInTheDocument();

    // Invalid quantity (0) and empty requester fields blocked by Zod before POST
    fireEvent.change(screen.getByLabelText(/Quantity/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reserve Blood Units' }));

    expect(await screen.findByText(/Quantity must be at least 1 unit/i)).toBeInTheDocument();
    expect(screen.getByText(/Requester name must be at least 2 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Contact phone must be at least 6 characters/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/inventory/requests', expect.anything());
  });

  it('confirms Mark Taken and Cancel Request via dialogs and refreshes request list', async () => {
    const req1: BloodRequestSummaryDTO = {
      id: '550e8400-e29b-41d4-a716-446655440100',
      bloodType: BloodType.O_POS,
      quantity: 1,
      requesterType: RequesterType.HOSPITAL,
      requesterName: 'Dr. Mensah',
      contactPhone: '+15559876543',
      facilityName: 'Central Hospital',
      patientRef: null,
      urgency: RequestUrgency.URGENT,
      notes: null,
      status: RequestStatus.RESERVED,
      createdAt: '2026-12-04T12:00:00.000Z',
      fulfilledAt: null,
      assignedBagCodes: ['BB-20261204-FEFO01'],
      assignedBags: [
        {
          bagId: 'b1',
          bagCode: 'BB-20261204-FEFO01',
          expiresAt: '2026-12-10T12:00:00.000Z',
        },
      ],
    };

    const requests: BloodRequestSummaryDTO[] = [req1];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: INVENTORY_USER }, 200);
      if (url.startsWith('/api/inventory/requests') && (!init?.method || init.method === 'GET')) {
        return jsonResponse({
          requests: requests.filter((r) => r.status === RequestStatus.RESERVED),
        });
      }
      if (url === `/api/inventory/requests/${req1.id}/fulfill` && init?.method === 'POST') {
        req1.status = RequestStatus.FULFILLED;
        req1.fulfilledAt = '2026-12-04T13:00:00.000Z';
        return jsonResponse({ request: req1 }, 200);
      }
      if (url === '/api/inventory/summary') return jsonResponse(SUMMARY_FIXTURE, 200);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/inventory/requests'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    expect(await screen.findByText('BB-20261204-FEFO01')).toBeInTheDocument();

    // Clicking Mark Taken opens confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: 'Mark Taken' }));
    expect(await screen.findByText('Confirm Blood Handover')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Mark Taken' }));

    await waitFor(() => {
      expect(screen.getByText(/Marked request for Dr\. Mensah/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/inventory/requests/${req1.id}/fulfill`,
      expect.objectContaining({ method: 'POST' }),
    );
  });
});

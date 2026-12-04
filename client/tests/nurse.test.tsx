import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BagStatus, EmployeeRole, type AuthUser, type PrintableBagLabelDTO } from '@bloodbank/shared';
import { App } from '../src/App';
import { CODE128_PATTERNS, encodeCode128B } from '../src/components/Code128Barcode';
import { PrintableBagLabelCard } from '../src/features/nurse/PrintableBagLabelCard';
import { createAppQueryClient } from '../src/lib/queryClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const NURSE_USER: AuthUser = {
  id: '11111111-1111-4111-8111-111111111111',
  fullName: 'Alice Nurse',
  username: 'nurse1',
  role: EmployeeRole.COLLECTION_NURSE,
  isActive: true,
};

describe('Phase 4.2 Code128 Barcode & Printable Bag Label Card', () => {
  it('verifies ISO/IEC 15417 Code128 pattern module sums and generates SVG bars', () => {
    for (let i = 0; i <= 105; i += 1) {
      const pattern = CODE128_PATTERNS[i] ?? '';
      const sum = [...pattern].reduce((acc, ch) => acc + Number(ch), 0);
      expect(sum).toBe(11);
    }
    const stopSum = [...(CODE128_PATTERNS[106] ?? '')].reduce((acc, ch) => acc + Number(ch), 0);
    expect(stopSum).toBe(13);

    const encoded = encodeCode128B('BB-20261204-A9F3K2');
    expect(encoded.bars.length).toBeGreaterThan(30);
    expect(encoded.totalWidth).toBeGreaterThan(200);
  });

  it('renders barcode SVG, bagCode, expiresAt, and volume without medical PII and invokes print', () => {
    const printMock = vi.fn();
    const label: PrintableBagLabelDTO = {
      bagId: '550e8400-e29b-41d4-a716-446655440000',
      bagCode: 'BB-20261204-A9F3K2',
      donorRef: 'D-1234ABCD',
      volumeMl: 450,
      collectedAt: '2026-12-04T12:00:00.000Z',
      expiresAt: '2027-01-08T12:00:00.000Z',
      status: BagStatus.PENDING_TEST,
    };

    render(<PrintableBagLabelCard label={label} onPrint={printMock} />);

    expect(
      screen.getByRole('img', { name: 'Code 128 barcode for BB-20261204-A9F3K2' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('BB-20261204-A9F3K2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('450 mL')).toBeInTheDocument();
    expect(screen.getByText('2027-01-08 12:00 UTC')).toBeInTheDocument();
    expect(screen.getByText('D-1234ABCD')).toBeInTheDocument();
    expect(screen.queryByText(/hemoglobin/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Print \/ Save as PDF/i }));
    expect(printMock).toHaveBeenCalledTimes(1);
  });
});

describe('Phase 4.2 Nurse Two-Step Screening & Collection Flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function fillStepOne() {
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Jane Donor' } });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), { target: { value: '+15551234567' } });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), { target: { value: '1995-05-10' } });
  }

  function fillStepTwo() {
    fireEvent.change(screen.getByLabelText(/Weight \(kg\)/i), { target: { value: '62' } });
    fireEvent.change(screen.getByLabelText(/Hemoglobin/i), { target: { value: '13.5' } });
    fireEvent.change(screen.getByLabelText(/Temperature/i), { target: { value: '36.7' } });
    fireEvent.change(screen.getByLabelText(/Systolic BP/i), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText(/Diastolic BP/i), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText(/Pulse/i), { target: { value: '72' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Medical deferral questionnaire passed/i }));
  }

  it('shows side-by-side step headers with Step 1 bold, hides vitals until Next, and preserves data on Back', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/auth/me') return jsonResponse({ user: NURSE_USER }, 200);
        return jsonResponse({}, 404);
      }),
    );

    const history = createMemoryHistory({ initialEntries: ['/nurse/screen'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const stepsNav = await screen.findByRole('navigation', { name: 'Screening steps' });
    const stepItems = stepsNav.querySelectorAll('li');
    expect(stepItems).toHaveLength(2);
    expect(stepItems[0]).toHaveAttribute('aria-current', 'step');
    expect(stepItems[0]).toHaveClass('font-bold');
    expect(stepItems[1]).not.toHaveAttribute('aria-current');
    expect(stepItems[1]).toHaveClass('font-normal');

    // Step 2 vitals are hidden initially
    expect(screen.queryByLabelText(/Weight \(kg\)/i)).not.toBeInTheDocument();

    // Clicking Next without filling donor details shows inline errors and stays on Step 1
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(await screen.findByText(/Donor full name must be at least 2 characters/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Weight \(kg\)/i)).not.toBeInTheDocument();

    // Filling Step 1 and clicking Next advances to Step 2 and bolds Step 2 header
    fillStepOne();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    expect(await screen.findByLabelText(/Weight \(kg\)/i)).toBeInTheDocument();
    expect(stepItems[1]).toHaveAttribute('aria-current', 'step');
    expect(stepItems[1]).toHaveClass('font-bold');
    expect(stepItems[0]).toHaveClass('font-normal');

    // Clicking Back returns to Step 1 with entered data preserved
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(await screen.findByLabelText(/Full Name/i)).toHaveValue('Jane Donor');
    expect(screen.getByLabelText(/Phone Number/i)).toHaveValue('+15551234567');
  });

  it('prevents Step 2 submission on invalid/missing vitals and displays inline Zod errors', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: NURSE_USER }, 200);
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/nurse/screen'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    await screen.findByRole('heading', { name: 'New Donor & Screening Assessment' });
    fillStepOne();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    const submitBtn = await screen.findByRole('button', { name: 'Evaluate Eligibility' });
    fireEvent.click(submitBtn);

    expect(await screen.findByLabelText(/Weight \(kg\)/i)).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalledWith('/api/nurse/screenings', expect.anything());
  });

  it('shows Log Collection for eligible donor and renders printable barcode label after logging', async () => {
    const screeningId = '550e8400-e29b-41d4-a716-446655440001';
    const label: PrintableBagLabelDTO = {
      bagId: '550e8400-e29b-41d4-a716-446655440002',
      bagCode: 'BB-20261204-Z8K2M4',
      donorRef: 'D-9999AAAA',
      volumeMl: 450,
      collectedAt: '2026-12-04T12:00:00.000Z',
      expiresAt: '2027-01-08T12:00:00.000Z',
      status: BagStatus.PENDING_TEST,
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: NURSE_USER }, 200);
      if (url === '/api/nurse/dashboard') {
        return jsonResponse({ screeningsToday: 0, eligibleToday: 0, collectionsToday: 0, recentCollections: [] });
      }
      if (url === '/api/nurse/screenings') {
        return jsonResponse({
          screeningId,
          donorId: '9999aaaa-0000-4000-8000-000000000000',
          isEligible: true,
          deferralReasons: [],
          screenedAt: '2026-12-04T12:00:00.000Z',
        }, 201);
      }
      if (url === '/api/nurse/collections') {
        return jsonResponse({ label }, 201);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/nurse/screen'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    await screen.findByRole('heading', { name: 'New Donor & Screening Assessment' });
    fillStepOne();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await screen.findByLabelText(/Weight \(kg\)/i);
    fillStepTwo();
    fireEvent.click(screen.getByRole('button', { name: 'Evaluate Eligibility' }));

    expect(await screen.findByText(/Can Donate — Donor Eligible/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Log Collection' }));

    expect(
      await screen.findByRole('img', { name: 'Code 128 barcode for BB-20261204-Z8K2M4' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print \/ Save as PDF/i })).toBeInTheDocument();
  });

  it('shows deferral reasons and Insert New Donor button for ineligible donor and resets back to Step 1', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: NURSE_USER }, 200);
      if (url === '/api/nurse/dashboard') {
        return jsonResponse({ screeningsToday: 0, eligibleToday: 0, collectionsToday: 0, recentCollections: [] });
      }
      if (url === '/api/nurse/screenings') {
        return jsonResponse({
          screeningId: '550e8400-e29b-41d4-a716-446655440003',
          donorId: '9999bbbb-0000-4000-8000-000000000000',
          isEligible: false,
          deferralReasons: ['Weight (44 kg) is below minimum 50 kg'],
          screenedAt: '2026-12-04T12:00:00.000Z',
        }, 201);
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/nurse/screen'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    await screen.findByRole('heading', { name: 'New Donor & Screening Assessment' });
    fillStepOne();
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    await screen.findByLabelText(/Weight \(kg\)/i);
    fillStepTwo();
    fireEvent.click(screen.getByRole('button', { name: 'Evaluate Eligibility' }));

    expect(await screen.findByText(/Can't Donate — Donor Deferred/i)).toBeInTheDocument();
    expect(screen.getByText('Weight (44 kg) is below minimum 50 kg')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Insert New Donor' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Full Name/i)).toHaveValue('');
    });
  });
});

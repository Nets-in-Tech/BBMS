import { createMemoryHistory } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BagStatus,
  BinaryTestResult,
  BloodType,
  EmployeeRole,
  ReactiveResult,
  RequestStatus,
  RequestUrgency,
  RequesterType,
  type AdminDashboardSummaryDTO,
  type AuthUser,
  type ClinicalStandardsDTO,
} from '@bloodbank/shared';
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

const DASHBOARD_SUMMARY: AdminDashboardSummaryDTO = {
  totalDonations: 18,
  totalScreenings: 24,
  eligibleScreenings: 18,
  eligibilityRate: 75,
  safeLabTests: 16,
  contaminatedLabTests: 2,
  activeStaffCount: 9,
  lowStockThreshold: 5,
  totalAvailableUnits: 12,
  totalReservedUnits: 3,
  stockByBloodType: Object.values(BloodType).map((bloodType) => ({
    bloodType,
    availableCount: bloodType === BloodType.O_NEG ? 1 : 6,
    reservedCount: bloodType === BloodType.O_POS ? 3 : 0,
    isLowStock: bloodType === BloodType.O_NEG,
  })),
  requests: {
    reserved: 2,
    fulfilled: 11,
    cancelled: 1,
  },
};

const INITIAL_STANDARDS: ClinicalStandardsDTO = {
  screeningStandard: {
    id: 'default',
    minAge: 18,
    maxAge: 65,
    minWeightKg: 50,
    minHemoglobinMale: 13,
    minHemoglobinFemale: 12.5,
    minSystolicBp: 90,
    maxSystolicBp: 180,
    minDiastolicBp: 60,
    maxDiastolicBp: 100,
    minPulse: 50,
    maxPulse: 100,
    minTempC: 36,
    maxTempC: 37.5,
    updatedById: ADMIN_USER.id,
    updatedByName: 'System Admin',
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
  labStandard: {
    id: 'default',
    requireHivNegative: true,
    requireHbvNegative: true,
    requireHcvNegative: true,
    requireSyphilisNegative: true,
    requireMalariaNegative: true,
    requireVisualPass: true,
    defaultShelfLifeDays: 35,
    lowStockThreshold: 5,
    updatedById: ADMIN_USER.id,
    updatedByName: 'System Admin',
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
};

describe('Phase 7.2 Admin Oversight Dashboard & Clinical Standards UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders KPI summary cards, tabs across oversight logs, and filters rows cleanly', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: ADMIN_USER });
      if (url === '/api/admin/dashboard') return jsonResponse(DASHBOARD_SUMMARY);
      if (url.startsWith('/api/admin/screenings')) {
        const deferredOnly = url.includes('eligibility=DEFERRED');
        return jsonResponse({
          items: deferredOnly
            ? [
                {
                  id: 's-2',
                  donorName: 'Ben Deferred',
                  donorPhone: '+15550002',
                  screenedByName: 'Alice Nurse',
                  weightKg: 44,
                  hemoglobin: 14,
                  systolicBp: 120,
                  diastolicBp: 78,
                  pulse: 72,
                  temperatureC: 36.6,
                  questionnairePassed: true,
                  isEligible: false,
                  deferralReasons: ['Weight below minimum 50 kg'],
                  screenedAt: '2026-12-04T08:00:00.000Z',
                  bagCode: null,
                },
              ]
            : [
                {
                  id: 's-1',
                  donorName: 'Grace Donor',
                  donorPhone: '+15550001',
                  screenedByName: 'Alice Nurse',
                  weightKg: 62,
                  hemoglobin: 13.4,
                  systolicBp: 118,
                  diastolicBp: 74,
                  pulse: 70,
                  temperatureC: 36.7,
                  questionnairePassed: true,
                  isEligible: true,
                  deferralReasons: [],
                  screenedAt: '2026-12-04T09:00:00.000Z',
                  bagCode: 'BB-20261204-0001',
                },
              ],
          total: 1,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        });
      }
      if (url.startsWith('/api/admin/lab-tests')) {
        return jsonResponse({
          items: [
            {
              id: 'l-1',
              bagCode: 'BB-20261204-0001',
              bagStatus: BagStatus.AVAILABLE,
              confirmedBloodType: BloodType.O_POS,
              testedByName: 'Bob LabTech',
              hivResult: ReactiveResult.NON_REACTIVE,
              hbvResult: ReactiveResult.NON_REACTIVE,
              hcvResult: ReactiveResult.NON_REACTIVE,
              syphilisResult: ReactiveResult.NON_REACTIVE,
              malariaResult: BinaryTestResult.NEGATIVE,
              visualCheckPassed: true,
              isSafe: true,
              problems: [],
              testedAt: '2026-12-04T10:00:00.000Z',
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        });
      }
      if (url.startsWith('/api/admin/requests')) {
        return jsonResponse({
          items: [
            {
              id: 'r-1',
              bloodType: BloodType.O_POS,
              quantity: 2,
              requesterType: RequesterType.HOSPITAL,
              requesterName: 'Dr. Rivera',
              contactPhone: '+15559990001',
              facilityName: 'Metro General',
              urgency: RequestUrgency.URGENT,
              status: RequestStatus.RESERVED,
              createdByName: 'Carol Inventory',
              fulfilledByName: null,
              assignedBagCodes: ['BB-20261204-0001'],
              createdAt: '2026-12-04T11:00:00.000Z',
              fulfilledAt: null,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/admin'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    expect(await screen.findByText('75%')).toBeInTheDocument();
    expect(screen.getByText('Grace Donor')).toBeInTheDocument();

    // Filter screenings to Deferred only
    fireEvent.change(screen.getByLabelText('Eligibility'), { target: { value: 'DEFERRED' } });
    expect(await screen.findByText('Ben Deferred')).toBeInTheDocument();
    expect(screen.getByText(/Weight below minimum 50 kg/i)).toBeInTheDocument();

    // Switch to Lab Test Results tab
    fireEvent.click(screen.getByRole('tab', { name: 'Lab Test Results' }));
    expect(await screen.findByText('Bob LabTech')).toBeInTheDocument();

    // Switch to Blood Requests tab
    fireEvent.click(screen.getByRole('tab', { name: 'Blood Requests' }));
    expect(await screen.findByText('Dr. Rivera')).toBeInTheDocument();
  });

  it('validates clinical min/max bounds with Zod and saves updated standards', async () => {
    let putCalled = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/api/auth/me') return jsonResponse({ user: ADMIN_USER });
      if (url === '/api/admin/standards' && (!init?.method || init.method === 'GET')) {
        return jsonResponse(INITIAL_STANDARDS);
      }
      if (url === '/api/admin/standards' && init?.method === 'PUT') {
        putCalled = true;
        const body = JSON.parse(String(init.body));
        return jsonResponse({
          screeningStandard: {
            ...INITIAL_STANDARDS.screeningStandard,
            ...body.screeningStandard,
            updatedAt: '2026-12-04T14:00:00.000Z',
          },
          labStandard: {
            ...INITIAL_STANDARDS.labStandard,
            ...body.labStandard,
            updatedAt: '2026-12-04T14:00:00.000Z',
          },
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/admin/standards'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    const minAgeInput = (await screen.findByLabelText(/Minimum Donor Age/i)) as HTMLInputElement;
    const maxAgeInput = screen.getByLabelText(/Maximum Donor Age/i) as HTMLInputElement;
    const minSystolicInput = screen.getByLabelText(/Min Systolic BP/i) as HTMLInputElement;
    const maxSystolicInput = screen.getByLabelText(/Max Systolic BP/i) as HTMLInputElement;
    const thresholdInput = screen.getByLabelText(/Low Stock Alert Threshold/i) as HTMLInputElement;

    await waitFor(() => {
      expect(minAgeInput.value).toBe('18');
    });

    // Invalid bounds: minSystolic >= maxSystolic (both in field ranges 120 >= 130 won't fail range, use 120 and 130 or out-of-range test)
    // Wait: let's set minAge=30, maxAge=40 (valid) vs minTempC=36.8, maxTempC=37.0 vs out-of-bounds minAge=28, maxAge=25
    fireEvent.change(minAgeInput, { target: { value: '28' } });
    fireEvent.change(maxAgeInput, { target: { value: '45' } });
    fireEvent.change(minSystolicInput, { target: { value: '190' } });
    fireEvent.change(maxSystolicInput, { target: { value: '140' } });

    const saveBtn = screen.getByRole('button', { name: 'Save Clinical Standards' });
    fireEvent.click(saveBtn);

    expect(await screen.findByText(/Number must be less than or equal to 120/i)).toBeInTheDocument();
    expect(putCalled).toBe(false);

    // Fix bounds & update lowStockThreshold
    fireEvent.change(minAgeInput, { target: { value: '19' } });
    fireEvent.change(minSystolicInput, { target: { value: '95' } });
    fireEvent.change(maxSystolicInput, { target: { value: '175' } });
    fireEvent.change(thresholdInput, { target: { value: '8' } });

    fireEvent.click(saveBtn);

    expect(
      await screen.findByText(/Clinical screening and lab standards updated/i),
    ).toBeInTheDocument();
    expect(putCalled).toBe(true);
  });
});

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
  type AdminBloodRequestRecordDTO,
  type AdminLabTestRecordDTO,
  type AdminScreeningRecordDTO,
  type AuthUser,
  type BloodRequestSummaryDTO,
  type ClinicalStandardsDTO,
  type InventoryBagDTO,
  type LabTestEvaluationDTO,
  type PendingLabBagDTO,
  type PrintableBagLabelDTO,
} from '@bloodbank/shared';
import { App } from '../src/App';
import { createAppQueryClient } from '../src/lib/queryClient';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Cross-Role Vein-to-Vein UI E2E (Demo Logins + Role Sidebars)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
        this.removeAttribute('open');
      };
    }
  });

  it('walks through Demo Login -> Admin Sidebar -> Nurse Sidebar -> Lab Sidebar -> Inventory Sidebar -> Admin Audit', async () => {
    const adminUser: AuthUser = {
      id: '11111111-1111-4111-8111-111111111111',
      fullName: 'System Administrator',
      username: 'admin',
      role: EmployeeRole.ADMIN,
      isActive: true,
    };

    const USERS_BY_USERNAME: Record<string, AuthUser> = {
      admin: adminUser,
      'nurse.demo': {
        id: '22222222-2222-4222-8222-222222222222',
        fullName: 'Maya Nurse',
        username: 'nurse.demo',
        role: EmployeeRole.COLLECTION_NURSE,
        isActive: true,
      },
      'lab.demo': {
        id: '33333333-3333-4333-8333-333333333333',
        fullName: 'Leo LabTech',
        username: 'lab.demo',
        role: EmployeeRole.LAB_TECHNICIAN,
        isActive: true,
      },
      'inventory.demo': {
        id: '44444444-4444-4444-8444-444444444444',
        fullName: 'Nora Inventory',
        username: 'inventory.demo',
        role: EmployeeRole.INVENTORY_OFFICIAL,
        isActive: true,
      },
    };

    let activeUser: AuthUser | null = null;
    let standards: ClinicalStandardsDTO = {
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
        updatedById: adminUser.id,
        updatedByName: 'System Administrator',
        updatedAt: '2026-12-04T08:00:00.000Z',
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
        updatedById: adminUser.id,
        updatedByName: 'System Administrator',
        updatedAt: '2026-12-04T08:00:00.000Z',
      },
    };

    const screenings: AdminScreeningRecordDTO[] = [];
    const bags: PendingLabBagDTO[] = [];
    const inventoryBags: InventoryBagDTO[] = [];
    const labRecords: AdminLabTestRecordDTO[] = [];
    const requests: BloodRequestSummaryDTO[] = [];
    const adminRequests: AdminBloodRequestRecordDTO[] = [];

    const BAG_ID = 'b1000000-0000-4000-8000-000000000001';
    const BAG_CODE = 'BB-20261204-E2E1';
    const SCREENING_ID = 'a1000000-0000-4000-8000-000000000001';
    const REQUEST_ID = 'c1000000-0000-4000-8000-000000000001';

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const method = init?.method ?? 'GET';

      // Auth
      if (url === '/api/auth/me') {
        return activeUser
          ? jsonResponse({ user: activeUser })
          : jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } }, 401);
      }
      if (url === '/api/auth/login' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { username: string };
        const matched = USERS_BY_USERNAME[body.username];
        if (!matched) {
          return jsonResponse(
            { error: { code: 'UNAUTHORIZED', message: 'Invalid username or password' } },
            401,
          );
        }
        activeUser = matched;
        return jsonResponse({ user: matched });
      }
      if (url === '/api/auth/logout' && method === 'POST') {
        activeUser = null;
        return jsonResponse({ message: 'Logged out successfully' });
      }

      // Admin
      if (url === '/api/admin/standards' && method === 'GET') {
        return jsonResponse(standards);
      }
      if (url === '/api/admin/standards' && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as {
          screeningStandard: ClinicalStandardsDTO['screeningStandard'];
          labStandard: ClinicalStandardsDTO['labStandard'];
        };
        standards = {
          screeningStandard: { ...standards.screeningStandard, ...body.screeningStandard },
          labStandard: { ...standards.labStandard, ...body.labStandard },
        };
        return jsonResponse(standards);
      }
      if (url === '/api/admin/dashboard') {
        const availByType = Object.values(BloodType).map((bt) => {
          const avail = inventoryBags.filter(
            (b) => b.bloodType === bt && b.status === BagStatus.AVAILABLE,
          ).length;
          const reserved = inventoryBags.filter(
            (b) => b.bloodType === bt && b.status === BagStatus.RESERVED,
          ).length;
          return {
            bloodType: bt,
            availableCount: avail,
            reservedCount: reserved,
            isLowStock: avail < standards.labStandard.lowStockThreshold,
          };
        });
        return jsonResponse({
          totalDonations: inventoryBags.length,
          totalScreenings: screenings.length,
          eligibleScreenings: screenings.filter((s) => s.isEligible).length,
          eligibilityRate: screenings.length > 0 ? 100 : 0,
          safeLabTests: labRecords.filter((l) => l.isSafe).length,
          contaminatedLabTests: labRecords.filter((l) => !l.isSafe).length,
          activeStaffCount: 4,
          lowStockThreshold: standards.labStandard.lowStockThreshold,
          totalAvailableUnits: inventoryBags.filter((b) => b.status === BagStatus.AVAILABLE).length,
          totalReservedUnits: inventoryBags.filter((b) => b.status === BagStatus.RESERVED).length,
          stockByBloodType: availByType,
          requests: {
            reserved: requests.filter((r) => r.status === RequestStatus.RESERVED).length,
            fulfilled: requests.filter((r) => r.status === RequestStatus.FULFILLED).length,
            cancelled: 0,
          },
        });
      }
      if (url.startsWith('/api/admin/screenings')) {
        return jsonResponse({
          items: screenings,
          total: screenings.length,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        });
      }
      if (url.startsWith('/api/admin/lab-tests')) {
        return jsonResponse({
          items: labRecords,
          total: labRecords.length,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        });
      }
      if (url.startsWith('/api/admin/requests')) {
        return jsonResponse({
          items: adminRequests,
          total: adminRequests.length,
          page: 1,
          pageSize: 10,
          totalPages: 1,
        });
      }

      // Nurse
      if (url === '/api/nurse/dashboard') {
        return jsonResponse({
          screeningsToday: screenings.length,
          eligibleToday: screenings.filter((s) => s.isEligible).length,
          collectionsToday: inventoryBags.length,
          recentCollections: [],
        });
      }
      if (url === '/api/nurse/screenings' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          fullName: string;
          phone: string;
          weightKg: number;
          hemoglobin: number;
          systolicBp: number;
          diastolicBp: number;
          pulse: number;
          temperatureC: number;
          questionnairePassed: boolean;
        };
        screenings.push({
          id: SCREENING_ID,
          donorName: body.fullName,
          donorPhone: body.phone,
          screenedByName: 'Maya Nurse',
          weightKg: body.weightKg,
          hemoglobin: body.hemoglobin,
          systolicBp: body.systolicBp,
          diastolicBp: body.diastolicBp,
          pulse: body.pulse,
          temperatureC: body.temperatureC,
          questionnairePassed: body.questionnairePassed,
          isEligible: true,
          deferralReasons: [],
          screenedAt: '2026-12-04T10:00:00.000Z',
          bagCode: null,
        });
        return jsonResponse(
          {
            screeningId: SCREENING_ID,
            donorId: 'd1000000-0000-4000-8000-000000000001',
            isEligible: true,
            deferralReasons: [],
            screenedAt: '2026-12-04T10:00:00.000Z',
          },
          201,
        );
      }
      if (url === '/api/nurse/collections' && method === 'POST') {
        const label: PrintableBagLabelDTO = {
          bagId: BAG_ID,
          bagCode: BAG_CODE,
          donorRef: 'DNR-E2E1',
          volumeMl: 450,
          collectedAt: '2026-12-04T10:15:00.000Z',
          expiresAt: '2027-01-08T10:15:00.000Z',
          status: BagStatus.PENDING_TEST,
        };
        if (screenings[0]) screenings[0].bagCode = BAG_CODE;
        bags.push({
          bagId: BAG_ID,
          bagCode: BAG_CODE,
          donorRef: 'DNR-E2E1',
          preliminaryBloodType: BloodType.O_POS,
          volumeMl: 450,
          status: BagStatus.PENDING_TEST,
          collectedAt: label.collectedAt,
          expiresAt: label.expiresAt,
          labTest: null,
        });
        inventoryBags.push({
          bagId: BAG_ID,
          bagCode: BAG_CODE,
          bloodType: null,
          volumeMl: 450,
          status: BagStatus.PENDING_TEST,
          collectedAt: label.collectedAt,
          expiresAt: label.expiresAt,
          isExpired: false,
          requestId: null,
          discardReason: null,
        });
        return jsonResponse({ label }, 201);
      }

      // Lab
      if (url.startsWith('/api/lab/bags/pending')) {
        return jsonResponse({
          bags: bags.filter((b) => b.status === BagStatus.PENDING_TEST),
        });
      }
      if (url === `/api/lab/bags/${BAG_ID}` && method === 'GET') {
        return jsonResponse({ bag: bags[0] });
      }
      if (url === '/api/lab/tests' && method === 'POST') {
        const evalDto: LabTestEvaluationDTO = {
          labTestId: 'e1000000-0000-4000-8000-000000000001',
          bloodBagId: BAG_ID,
          bagCode: BAG_CODE,
          confirmedBloodType: BloodType.O_POS,
          isSafe: true,
          problems: [],
          bagStatus: BagStatus.PENDING_TEST,
          testedAt: '2026-12-04T11:00:00.000Z',
        };
        if (bags[0]) bags[0].labTest = evalDto;
        if (inventoryBags[0]) inventoryBags[0].bloodType = BloodType.O_POS;
        labRecords.push({
          id: evalDto.labTestId,
          bagCode: BAG_CODE,
          bagStatus: BagStatus.PENDING_TEST,
          confirmedBloodType: BloodType.O_POS,
          testedByName: 'Leo LabTech',
          hivResult: ReactiveResult.NON_REACTIVE,
          hbvResult: ReactiveResult.NON_REACTIVE,
          hcvResult: ReactiveResult.NON_REACTIVE,
          syphilisResult: ReactiveResult.NON_REACTIVE,
          malariaResult: BinaryTestResult.NEGATIVE,
          visualCheckPassed: true,
          isSafe: true,
          problems: [],
          testedAt: evalDto.testedAt,
        });
        return jsonResponse({ result: evalDto }, 201);
      }
      if (url === `/api/lab/bags/${BAG_ID}/release` && method === 'POST') {
        if (bags[0]) bags[0].status = BagStatus.AVAILABLE;
        if (inventoryBags[0]) inventoryBags[0].status = BagStatus.AVAILABLE;
        if (labRecords[0]) labRecords[0].bagStatus = BagStatus.AVAILABLE;
        return jsonResponse({
          bag: {
            bagId: BAG_ID,
            bagCode: BAG_CODE,
            bloodType: BloodType.O_POS,
            status: BagStatus.AVAILABLE,
          },
        });
      }

      // Inventory
      if (url === '/api/inventory/summary') {
        return jsonResponse({
          lowStockThreshold: standards.labStandard.lowStockThreshold,
          totalAvailableUnits: inventoryBags.filter((b) => b.status === BagStatus.AVAILABLE).length,
          totalReservedUnits: inventoryBags.filter((b) => b.status === BagStatus.RESERVED).length,
          byBloodType: Object.values(BloodType).map((bt) => {
            const avail = inventoryBags.filter(
              (b) => b.bloodType === bt && b.status === BagStatus.AVAILABLE,
            ).length;
            const resv = inventoryBags.filter(
              (b) => b.bloodType === bt && b.status === BagStatus.RESERVED,
            ).length;
            return {
              bloodType: bt,
              availableCount: avail,
              reservedCount: resv,
              expiringSoonCount: 0,
              isLowStock: avail < standards.labStandard.lowStockThreshold,
            };
          }),
          expiringSoonBags: [],
          expiredPendingSweepCount: 0,
        });
      }
      if (url === '/api/inventory/requests' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          bloodType: BloodType;
          quantity: number;
          requesterType: RequesterType;
          requesterName: string;
          contactPhone: string;
          urgency: RequestUrgency;
        };
        if (inventoryBags[0]) {
          inventoryBags[0].status = BagStatus.RESERVED;
          inventoryBags[0].requestId = REQUEST_ID;
        }
        const created: BloodRequestSummaryDTO = {
          id: REQUEST_ID,
          bloodType: body.bloodType,
          quantity: body.quantity,
          requesterType: body.requesterType,
          requesterName: body.requesterName,
          contactPhone: body.contactPhone,
          facilityName: null,
          patientRef: null,
          urgency: body.urgency,
          notes: null,
          status: RequestStatus.RESERVED,
          createdAt: '2026-12-04T12:00:00.000Z',
          fulfilledAt: null,
          assignedBagCodes: [BAG_CODE],
          assignedBags: [
            {
              bagId: BAG_ID,
              bagCode: BAG_CODE,
              expiresAt: '2027-01-08T10:15:00.000Z',
            },
          ],
        };
        requests.push(created);
        adminRequests.push({
          id: REQUEST_ID,
          bloodType: body.bloodType,
          quantity: body.quantity,
          requesterType: body.requesterType,
          requesterName: body.requesterName,
          contactPhone: body.contactPhone,
          facilityName: null,
          urgency: body.urgency,
          status: RequestStatus.RESERVED,
          createdByName: 'Nora Inventory',
          fulfilledByName: null,
          assignedBagCodes: [BAG_CODE],
          createdAt: created.createdAt,
          fulfilledAt: null,
        });
        return jsonResponse({ request: created }, 201);
      }
      if (url.startsWith('/api/inventory/requests') && method === 'GET') {
        return jsonResponse({
          requests: requests.filter((r) => r.status === RequestStatus.RESERVED),
        });
      }
      if (url === `/api/inventory/requests/${REQUEST_ID}/fulfill` && method === 'POST') {
        if (requests[0]) {
          requests[0].status = RequestStatus.FULFILLED;
          requests[0].fulfilledAt = '2026-12-04T12:30:00.000Z';
        }
        if (adminRequests[0]) {
          adminRequests[0].status = RequestStatus.FULFILLED;
          adminRequests[0].fulfilledByName = 'Nora Inventory';
          adminRequests[0].fulfilledAt = '2026-12-04T12:30:00.000Z';
        }
        if (inventoryBags[0]) inventoryBags[0].status = BagStatus.ISSUED;
        if (labRecords[0]) labRecords[0].bagStatus = BagStatus.ISSUED;
        return jsonResponse({ request: requests[0] });
      }

      return jsonResponse({}, 404);
    });

    vi.stubGlobal('fetch', fetchMock);

    const history = createMemoryHistory({ initialEntries: ['/login'] });
    render(<App history={history} queryClient={createAppQueryClient()} />);

    // 1. Admin logs in via Demo Access button and navigates using Admin sidebar
    fireEvent.click(await screen.findByRole('button', { name: 'Login as Admin' }));
    expect(
      await screen.findByRole('navigation', { name: 'Admin navigation' }),
    ).toBeInTheDocument();
    expect(history.location.pathname).toBe('/admin');

    fireEvent.click(screen.getByRole('link', { name: 'Clinical Standards' }));
    const thresholdInput = (await screen.findByLabelText(
      /Low Stock Alert Threshold/i,
    )) as HTMLInputElement;
    await waitFor(() => expect(thresholdInput.value).toBe('5'));
    fireEvent.change(thresholdInput, { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Clinical Standards' }));
    expect(
      await screen.findByText(/Clinical screening and lab standards updated/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();

    // 2. Nurse logs in via Demo Access button, uses Nurse sidebar to screen & log collection
    fireEvent.click(screen.getByRole('button', { name: 'Login as Nurse' }));
    expect(
      await screen.findByRole('navigation', { name: 'Collection Nurse navigation' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'New Donor Screening' }));

    fireEvent.change(await screen.findByLabelText(/Full Name/i), {
      target: { value: 'Elena Alvarez' },
    });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), {
      target: { value: '+15557778899' },
    });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), {
      target: { value: '1993-06-15' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    fireEvent.change(await screen.findByLabelText(/Weight \(kg\)/i), { target: { value: '61' } });
    fireEvent.change(screen.getByLabelText(/Hemoglobin/i), { target: { value: '13.8' } });
    fireEvent.change(screen.getByLabelText(/Temperature/i), { target: { value: '36.6' } });
    fireEvent.change(screen.getByLabelText(/Systolic BP/i), { target: { value: '118' } });
    fireEvent.change(screen.getByLabelText(/Diastolic BP/i), { target: { value: '74' } });
    fireEvent.change(screen.getByLabelText(/Pulse/i), { target: { value: '68' } });
    fireEvent.click(
      screen.getByRole('checkbox', { name: /Medical deferral questionnaire passed/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Evaluate Eligibility/i }));

    expect(await screen.findByText(/Can Donate — Donor Eligible/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Log Collection/i }));
    expect(
      await screen.findByRole('img', { name: `Code 128 barcode for ${BAG_CODE}` }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();

    // 3. Lab Tech logs in via Demo Access button, checks Lab sidebar, tests and releases bag
    fireEvent.click(screen.getByRole('button', { name: 'Login as Lab Tech' }));
    expect(
      await screen.findByRole('navigation', { name: 'Lab Technician navigation' }),
    ).toBeInTheDocument();
    expect(await screen.findByText(BAG_CODE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Test Now' }));

    const bloodTypeSelect = await screen.findByLabelText(/Confirmed Blood Type/i);
    fireEvent.change(bloodTypeSelect, { target: { value: BloodType.O_POS } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Lab Results' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mark Safe / Release to Inventory' }),
    );
    expect(await screen.findByText(/released to/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();

    // 4. Inventory Official logs in via Demo Access, reserves unit, navigates via Inventory sidebar & fulfills
    fireEvent.click(screen.getByRole('button', { name: 'Login as Inventory Official' }));
    expect(
      await screen.findByRole('navigation', { name: 'Inventory Official navigation' }),
    ).toBeInTheDocument();

    fireEvent.change(await screen.findByLabelText(/Blood Type \*/i), {
      target: { value: BloodType.O_POS },
    });
    fireEvent.change(screen.getByLabelText(/Requester Name/i), {
      target: { value: 'Dr. Samuel Chen' },
    });
    fireEvent.change(screen.getByLabelText(/Contact Phone/i), {
      target: { value: '+15554443322' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reserve Blood Units' }));
    expect(await screen.findByText(/Assigned Bag IDs: BB-20261204-E2E1/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Requests & Handover' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark Taken' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Mark Taken' }));
    expect(await screen.findByText(/marked request for Dr\. Samuel Chen/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Staff Sign In' })).toBeInTheDocument();

    // 5. Admin logs back in via Demo Access and verifies full end-to-end metrics & audit rows
    fireEvent.click(screen.getByRole('button', { name: 'Login as Admin' }));
    expect(await screen.findByText('100%')).toBeInTheDocument();
    expect(screen.getByText('1 fulfilled')).toBeInTheDocument();
    expect(await screen.findByText('Elena Alvarez')).toBeInTheDocument();
    expect(screen.getByText(BAG_CODE)).toBeInTheDocument();
  }, 15000);
});

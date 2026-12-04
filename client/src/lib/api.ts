import type {
  AdminBloodRequestRecordDTO,
  AdminDashboardSummaryDTO,
  AdminLabTestRecordDTO,
  AdminScreeningRecordDTO,
  AuthUser,
  BagStatus,
  BloodRequestSummaryDTO,
  BloodType,
  ClinicalStandardsDTO,
  CreateBloodRequestInput,
  CreateEmployeeInput,
  CreateScreeningInput,
  DiscardBagInput,
  DiscardInventoryBagInput,
  EmployeeDTO,
  InventoryBagDTO,
  InventorySummaryDTO,
  LabTestEvaluationDTO,
  LogCollectionInput,
  LoginInput,
  NurseDashboardSummaryDTO,
  PaginatedResultDTO,
  PendingLabBagDTO,
  PrintableBagLabelDTO,
  RequestStatus,
  ScreeningEvaluationResult,
  SubmitLabTestInput,
  UpdateEmployeeInput,
  UpdateStandardsInput,
} from '@bloodbank/shared';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RawErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetail[];
  };
}

/**
 * Typed fetch wrapper using httpOnly cookie credentials.
 */
export async function apiFetch<TResponse>(
  path: string,
  options: RequestInit = {},
): Promise<TResponse> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await response.text();
  let parsed: unknown;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }

  if (!response.ok) {
    const envelope = (parsed ?? {}) as RawErrorEnvelope;
    const fallbackMessage =
      response.status >= 500
        ? `Unable to reach the Blood Bank API (HTTP ${response.status}). Make sure the backend server is running.`
        : `Request failed with status ${response.status}`;
    throw new ApiError(
      response.status,
      envelope.error?.code ?? 'REQUEST_FAILED',
      envelope.error?.message ?? fallbackMessage,
      envelope.error?.details,
    );
  }

  return parsed as TResponse;
}

export const authApi = {
  /**
   * Fetches the authenticated employee or returns null when unauthenticated (401).
   */
  async me(): Promise<AuthUser | null> {
    try {
      const data = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      return data.user;
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        return null;
      }
      throw error;
    }
  },

  async login(input: LoginInput): Promise<AuthUser> {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.user;
  },

  async logout(): Promise<void> {
    await apiFetch<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    });
  },
};

export const nurseApi = {
  async getDashboard(): Promise<NurseDashboardSummaryDTO> {
    return apiFetch<NurseDashboardSummaryDTO>('/api/nurse/dashboard');
  },

  async createScreening(input: CreateScreeningInput): Promise<ScreeningEvaluationResult> {
    return apiFetch<ScreeningEvaluationResult>('/api/nurse/screenings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async logCollection(input: LogCollectionInput): Promise<PrintableBagLabelDTO> {
    const data = await apiFetch<{ label: PrintableBagLabelDTO }>('/api/nurse/collections', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.label;
  },

  async getCollectionLabel(bagId: string): Promise<PrintableBagLabelDTO> {
    const data = await apiFetch<{ label: PrintableBagLabelDTO }>(
      `/api/nurse/collections/${encodeURIComponent(bagId)}`,
    );
    return data.label;
  },
};

export const adminApi = {
  async listEmployees(): Promise<EmployeeDTO[]> {
    const data = await apiFetch<{ employees: EmployeeDTO[] }>('/api/admin/employees');
    return data.employees;
  },

  async createEmployee(input: CreateEmployeeInput): Promise<EmployeeDTO> {
    const data = await apiFetch<{ employee: EmployeeDTO }>('/api/admin/employees', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.employee;
  },

  async updateEmployee(id: string, input: UpdateEmployeeInput): Promise<EmployeeDTO> {
    const data = await apiFetch<{ employee: EmployeeDTO }>(
      `/api/admin/employees/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
    return data.employee;
  },

  async getDashboard(): Promise<AdminDashboardSummaryDTO> {
    return apiFetch<AdminDashboardSummaryDTO>('/api/admin/dashboard');
  },

  async listScreenings(params?: {
    page?: number;
    pageSize?: number;
    eligibility?: 'ALL' | 'ELIGIBLE' | 'DEFERRED';
    search?: string;
  }): Promise<PaginatedResultDTO<AdminScreeningRecordDTO>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.pageSize) searchParams.set('pageSize', String(params.pageSize));
    if (params?.eligibility) searchParams.set('eligibility', params.eligibility);
    if (params?.search?.trim()) searchParams.set('search', params.search.trim());
    const qs = searchParams.toString();
    return apiFetch<PaginatedResultDTO<AdminScreeningRecordDTO>>(
      `/api/admin/screenings${qs ? `?${qs}` : ''}`,
    );
  },

  async listLabTests(params?: {
    page?: number;
    pageSize?: number;
    safety?: 'ALL' | 'SAFE' | 'CONTAMINATED';
    bloodType?: BloodType;
    search?: string;
  }): Promise<PaginatedResultDTO<AdminLabTestRecordDTO>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.pageSize) searchParams.set('pageSize', String(params.pageSize));
    if (params?.safety) searchParams.set('safety', params.safety);
    if (params?.bloodType) searchParams.set('bloodType', params.bloodType);
    if (params?.search?.trim()) searchParams.set('search', params.search.trim());
    const qs = searchParams.toString();
    return apiFetch<PaginatedResultDTO<AdminLabTestRecordDTO>>(
      `/api/admin/lab-tests${qs ? `?${qs}` : ''}`,
    );
  },

  async listRequests(params?: {
    page?: number;
    pageSize?: number;
    status?: RequestStatus;
    bloodType?: BloodType;
    search?: string;
  }): Promise<PaginatedResultDTO<AdminBloodRequestRecordDTO>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.pageSize) searchParams.set('pageSize', String(params.pageSize));
    if (params?.status) searchParams.set('status', params.status);
    if (params?.bloodType) searchParams.set('bloodType', params.bloodType);
    if (params?.search?.trim()) searchParams.set('search', params.search.trim());
    const qs = searchParams.toString();
    return apiFetch<PaginatedResultDTO<AdminBloodRequestRecordDTO>>(
      `/api/admin/requests${qs ? `?${qs}` : ''}`,
    );
  },

  async getStandards(): Promise<ClinicalStandardsDTO> {
    return apiFetch<ClinicalStandardsDTO>('/api/admin/standards');
  },

  async updateStandards(input: UpdateStandardsInput): Promise<ClinicalStandardsDTO> {
    return apiFetch<ClinicalStandardsDTO>('/api/admin/standards', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
};

export const labApi = {
  async listPendingBags(bagCode?: string): Promise<PendingLabBagDTO[]> {
    const query = bagCode && bagCode.trim().length > 0 ? `?bagCode=${encodeURIComponent(bagCode.trim())}` : '';
    const data = await apiFetch<{ bags: PendingLabBagDTO[] }>(`/api/lab/bags/pending${query}`);
    return data.bags;
  },

  async getBag(bagId: string): Promise<PendingLabBagDTO> {
    const data = await apiFetch<{ bag: PendingLabBagDTO }>(`/api/lab/bags/${encodeURIComponent(bagId)}`);
    return data.bag;
  },

  async submitTest(input: SubmitLabTestInput): Promise<LabTestEvaluationDTO> {
    const data = await apiFetch<{ result: LabTestEvaluationDTO }>('/api/lab/tests', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.result;
  },

  async releaseBag(bagId: string): Promise<{ bagId: string; bagCode: string; bloodType: BloodType; status: BagStatus }> {
    const data = await apiFetch<{
      bag: { bagId: string; bagCode: string; bloodType: BloodType; status: BagStatus };
    }>(`/api/lab/bags/${encodeURIComponent(bagId)}/release`, {
      method: 'POST',
    });
    return data.bag;
  },

  async discardBag(
    bagId: string,
    input: DiscardBagInput,
  ): Promise<{ bagId: string; bagCode: string; status: BagStatus; discardReason: string }> {
    const data = await apiFetch<{
      bag: { bagId: string; bagCode: string; status: BagStatus; discardReason: string };
    }>(`/api/lab/bags/${encodeURIComponent(bagId)}/discard`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.bag;
  },
};

export const inventoryApi = {
  async getSummary(): Promise<InventorySummaryDTO> {
    return apiFetch<InventorySummaryDTO>('/api/inventory/summary');
  },

  async listBags(filters?: {
    status?: BagStatus;
    bloodType?: BloodType;
    bagCode?: string;
  }): Promise<InventoryBagDTO[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.bloodType) params.set('bloodType', filters.bloodType);
    if (filters?.bagCode?.trim()) params.set('bagCode', filters.bagCode.trim());
    const qs = params.toString();
    const data = await apiFetch<{ bags: InventoryBagDTO[] }>(
      `/api/inventory/bags${qs ? `?${qs}` : ''}`,
    );
    return data.bags;
  },

  async sweepExpired(): Promise<{ expiredCount: number }> {
    return apiFetch<{ expiredCount: number }>('/api/inventory/bags/sweep-expired', {
      method: 'POST',
    });
  },

  async discardBag(bagId: string, input: DiscardInventoryBagInput): Promise<InventoryBagDTO> {
    const data = await apiFetch<{ bag: InventoryBagDTO }>(
      `/api/inventory/bags/${encodeURIComponent(bagId)}/discard`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return data.bag;
  },

  async listRequests(filters?: {
    status?: RequestStatus;
    bagCode?: string;
  }): Promise<BloodRequestSummaryDTO[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.bagCode?.trim()) params.set('bagCode', filters.bagCode.trim());
    const qs = params.toString();
    const data = await apiFetch<{ requests: BloodRequestSummaryDTO[] }>(
      `/api/inventory/requests${qs ? `?${qs}` : ''}`,
    );
    return data.requests;
  },

  async createRequest(input: CreateBloodRequestInput): Promise<BloodRequestSummaryDTO> {
    const data = await apiFetch<{ request: BloodRequestSummaryDTO }>('/api/inventory/requests', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.request;
  },

  async fulfillRequest(requestId: string): Promise<BloodRequestSummaryDTO> {
    const data = await apiFetch<{ request: BloodRequestSummaryDTO }>(
      `/api/inventory/requests/${encodeURIComponent(requestId)}/fulfill`,
      {
        method: 'POST',
      },
    );
    return data.request;
  },

  async cancelRequest(requestId: string): Promise<BloodRequestSummaryDTO> {
    const data = await apiFetch<{ request: BloodRequestSummaryDTO }>(
      `/api/inventory/requests/${encodeURIComponent(requestId)}/cancel`,
      {
        method: 'POST',
      },
    );
    return data.request;
  },
};

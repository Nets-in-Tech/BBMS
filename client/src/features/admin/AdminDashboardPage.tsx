import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
  type Table as TanStackTable,
} from '@tanstack/react-table';
import {
  BLOOD_TYPE_LABELS,
  BagStatus,
  BloodType,
  RequestStatus,
  RequestUrgency,
  type AdminBloodRequestRecordDTO,
  type AdminLabTestRecordDTO,
  type AdminScreeningRecordDTO,
} from '@bloodbank/shared';
import {
  Activity,
  ArrowUpDown,
  ClipboardCheck,
  Droplets,
  FlaskConical,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { BloodDropletLogo, GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ApiError, adminApi } from '../../lib/api';

type OversightTab = 'screenings' | 'lab-tests' | 'requests';

const OVERSIGHT_TABS: ReadonlyArray<{ id: OversightTab; label: string }> = [
  { id: 'screenings', label: 'Donor Screenings' },
  { id: 'lab-tests', label: 'Lab Test Results' },
  { id: 'requests', label: 'Blood Requests' },
];

const screeningCol = createColumnHelper<AdminScreeningRecordDTO>();
const labCol = createColumnHelper<AdminLabTestRecordDTO>();
const requestCol = createColumnHelper<AdminBloodRequestRecordDTO>();

function formatShortDate(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ') + ' UTC';
}

interface OversightTableProps<TData> {
  table: TanStackTable<TData>;
  caption: string;
  isLoading: boolean;
  emptyMessage: string;
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

function OversightTable<TData>({
  table,
  caption,
  isLoading,
  emptyMessage,
  page,
  totalPages,
  total,
  onPageChange,
}: OversightTableProps<TData>) {
  const captionId = useId();
  const rows = table.getRowModel().rows;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table
          aria-labelledby={captionId}
          className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800"
        >
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : canSort
                              ? 'none'
                              : undefined
                      }
                      className="px-4 py-3 font-semibold"
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700 dark:text-slate-200 dark:hover:text-white"
                        >
                          <span>
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </span>
                          <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900">
            {isLoading && rows.length === 0 ? (
              <tr>
                <td
                  colSpan={table.getAllColumns().length}
                  className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  Loading records…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={table.getAllColumns().length}
                  className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="px-4 py-3 align-top text-slate-700 dark:text-slate-200"
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span>
          Showing page {page} of {totalPages} ({total} total records)
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Administrator operational oversight dashboard:
 * KPI metrics, blood-type stock overview, and tabbed filterable audit tables.
 */
export function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<OversightTab>('screenings');

  // Screenings filters & sorting
  const [screeningPage, setScreeningPage] = useState(1);
  const [screeningEligibility, setScreeningEligibility] = useState<'ALL' | 'ELIGIBLE' | 'DEFERRED'>(
    'ALL',
  );
  const [screeningSearch, setScreeningSearch] = useState('');
  const [screeningSorting, setScreeningSorting] = useState<SortingState>([]);

  // Lab Tests filters & sorting
  const [labPage, setLabPage] = useState(1);
  const [labSafety, setLabSafety] = useState<'ALL' | 'SAFE' | 'CONTAMINATED'>('ALL');
  const [labBloodType, setLabBloodType] = useState<'' | BloodType>('');
  const [labSearch, setLabSearch] = useState('');
  const [labSorting, setLabSorting] = useState<SortingState>([]);

  // Requests filters & sorting
  const [requestPage, setRequestPage] = useState(1);
  const [requestStatus, setRequestStatus] = useState<'' | RequestStatus>('');
  const [requestBloodType, setRequestBloodType] = useState<'' | BloodType>('');
  const [requestSearch, setRequestSearch] = useState('');
  const [requestSorting, setRequestSorting] = useState<SortingState>([]);

  const summaryQuery = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => adminApi.getDashboard(),
  });

  const screeningsQuery = useQuery({
    queryKey: ['admin', 'screenings', screeningPage, screeningEligibility, screeningSearch.trim()],
    queryFn: () =>
      adminApi.listScreenings({
        page: screeningPage,
        pageSize: 10,
        eligibility: screeningEligibility,
        search: screeningSearch.trim() || undefined,
      }),
    enabled: activeTab === 'screenings',
    placeholderData: (prev) => prev,
  });

  const labTestsQuery = useQuery({
    queryKey: ['admin', 'lab-tests', labPage, labSafety, labBloodType, labSearch.trim()],
    queryFn: () =>
      adminApi.listLabTests({
        page: labPage,
        pageSize: 10,
        safety: labSafety,
        bloodType: labBloodType || undefined,
        search: labSearch.trim() || undefined,
      }),
    enabled: activeTab === 'lab-tests',
    placeholderData: (prev) => prev,
  });

  const requestsQuery = useQuery({
    queryKey: ['admin', 'requests', requestPage, requestStatus, requestBloodType, requestSearch.trim()],
    queryFn: () =>
      adminApi.listRequests({
        page: requestPage,
        pageSize: 10,
        status: requestStatus || undefined,
        bloodType: requestBloodType || undefined,
        search: requestSearch.trim() || undefined,
      }),
    enabled: activeTab === 'requests',
    placeholderData: (prev) => prev,
  });

  const screeningColumns = useMemo(
    () => [
      screeningCol.accessor('donorName', {
        header: 'Donor',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">{row.donorName}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{row.donorPhone}</p>
            </div>
          );
        },
      }),
      screeningCol.accessor('hemoglobin', {
        header: 'Vitals Summary',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <p>
                {row.weightKg} kg · Hb {row.hemoglobin} g/dL · {row.systolicBp}/{row.diastolicBp}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Pulse {row.pulse} bpm · {row.temperatureC} °C
              </p>
            </div>
          );
        },
      }),
      screeningCol.accessor('isEligible', {
        header: 'Decision',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-1">
              <Badge tone={row.isEligible ? 'success' : 'danger'}>
                {row.isEligible ? 'Eligible' : 'Deferred'}
              </Badge>
              {row.deferralReasons.length > 0 ? (
                <p className="text-xs text-red-700 dark:text-rose-300">
                  {row.deferralReasons.join('; ')}
                </p>
              ) : null}
            </div>
          );
        },
      }),
      screeningCol.accessor('bagCode', {
        header: 'Linked Bag',
        cell: (info) => {
          const bagCode = info.getValue();
          return bagCode ? (
            <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
              {bagCode}
            </span>
          ) : (
            <span className="text-xs text-slate-400">Not collected</span>
          );
        },
      }),
      screeningCol.accessor('screenedByName', {
        header: 'Screened By',
        cell: (info) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800 dark:text-slate-200">{info.getValue()}</p>
            <p className="text-slate-500 dark:text-slate-400">
              {formatShortDate(info.row.original.screenedAt)}
            </p>
          </div>
        ),
      }),
    ],
    [],
  );

  const labColumns = useMemo(
    () => [
      labCol.accessor('bagCode', {
        header: 'Bag Barcode',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {row.bagCode}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {row.bagStatus === BagStatus.AVAILABLE
                  ? 'Available'
                  : row.bagStatus === BagStatus.CONTAMINATED
                    ? 'Quarantined'
                    : row.bagStatus}
              </p>
            </div>
          );
        },
      }),
      labCol.accessor('confirmedBloodType', {
        header: 'Confirmed Type',
        cell: (info) => <Badge tone="crimson">{BLOOD_TYPE_LABELS[info.getValue()]}</Badge>,
      }),
      labCol.accessor('isSafe', {
        header: 'Safety & Pathogens',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-1">
              <Badge tone={row.isSafe ? 'success' : 'danger'}>
                {row.isSafe ? 'Safe' : 'Contaminated'}
              </Badge>
              {row.problems.length > 0 ? (
                <p className="text-xs text-red-700 dark:text-rose-300">
                  {row.problems.join('; ')}
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  HIV/HBV/HCV/Syphilis Non-Reactive · Malaria Negative
                </p>
              )}
            </div>
          );
        },
      }),
      labCol.accessor('testedByName', {
        header: 'Tested By',
        cell: (info) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800 dark:text-slate-200">{info.getValue()}</p>
            <p className="text-slate-500 dark:text-slate-400">
              {formatShortDate(info.row.original.testedAt)}
            </p>
          </div>
        ),
      }),
    ],
    [],
  );

  const requestColumns = useMemo(
    () => [
      requestCol.accessor('requesterName', {
        header: 'Requester',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {row.requesterName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {row.requesterType} · {row.contactPhone}
                {row.facilityName ? ` · ${row.facilityName}` : ''}
              </p>
            </div>
          );
        },
      }),
      requestCol.accessor('bloodType', {
        header: 'Blood & Qty',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex items-center gap-2">
              <Badge tone="crimson">{BLOOD_TYPE_LABELS[row.bloodType]}</Badge>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {row.quantity} unit{row.quantity === 1 ? '' : 's'}
              </span>
            </div>
          );
        },
      }),
      requestCol.accessor('urgency', {
        header: 'Urgency',
        cell: (info) => {
          const urgency = info.getValue();
          return (
            <Badge
              tone={
                urgency === RequestUrgency.EMERGENCY
                  ? 'danger'
                  : urgency === RequestUrgency.URGENT
                    ? 'warning'
                    : 'neutral'
              }
            >
              {urgency}
            </Badge>
          );
        },
      }),
      requestCol.accessor('assignedBagCodes', {
        header: 'Allocated Bags',
        enableSorting: false,
        cell: (info) => {
          const codes = info.getValue();
          return codes.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {codes.map((code) => (
                <span
                  key={code}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {code}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-xs text-slate-400">Released</span>
          );
        },
      }),
      requestCol.accessor('status', {
        header: 'Status & Staff',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="space-y-1 text-xs">
              <Badge
                tone={
                  row.status === RequestStatus.FULFILLED
                    ? 'success'
                    : row.status === RequestStatus.CANCELLED
                      ? 'danger'
                      : 'warning'
                }
              >
                {row.status}
              </Badge>
              <p className="text-slate-500 dark:text-slate-400">
                By {row.createdByName} · {formatShortDate(row.createdAt)}
              </p>
            </div>
          );
        },
      }),
    ],
    [],
  );

  const screeningsData = screeningsQuery.data?.items ?? [];
  const labTestsData = labTestsQuery.data?.items ?? [];
  const requestsData = requestsQuery.data?.items ?? [];

  const screeningsTable = useReactTable({
    data: screeningsData,
    columns: screeningColumns,
    state: { sorting: screeningSorting },
    onSortingChange: setScreeningSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const labTable = useReactTable({
    data: labTestsData,
    columns: labColumns,
    state: { sorting: labSorting },
    onSortingChange: setLabSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const requestsTable = useReactTable({
    data: requestsData,
    columns: requestColumns,
    state: { sorting: requestSorting },
    onSortingChange: setRequestSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % OVERSIGHT_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + OVERSIGHT_TABS.length) % OVERSIGHT_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = OVERSIGHT_TABS.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      const targetTab = OVERSIGHT_TABS[nextIndex];
      if (targetTab) {
        setActiveTab(targetTab.id);
        document.getElementById(`admin-tab-${targetTab.id}`)?.focus();
      }
    }
  };

  const summary = summaryQuery.data;

  const filterInputClass =
    'min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  return (
    <AppShell
      title="Administrator Oversight"
      subtitle="Review donation pipelines, safety outcomes, hospital stock levels, and audit logs."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Every Safe Unit Sustains Care"
          message="Track donor eligibility, lab clearance, and FEFO blood distribution across every clinical station."
          metricLabel={
            summary
              ? `${summary.activeStaffCount} active staff · ${summary.safeLabTests} cleared units`
              : 'Clinical Oversight'
          }
        />

        {summaryQuery.isError ? (
          <Alert tone="error">
            {summaryQuery.error instanceof ApiError
              ? summaryQuery.error.message
              : 'Unable to load dashboard metrics right now.'}
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Total Donations
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {summary?.totalDonations ?? '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Collected units tracked
                </p>
              </div>
              <Droplets className="h-5 w-5 text-crimson-700 dark:text-rose-400" aria-hidden="true" />
            </div>
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Eligibility Rate
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {summary ? `${summary.eligibilityRate}%` : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {summary
                    ? `${summary.eligibleScreenings} of ${summary.totalScreenings} screenings passed`
                    : 'Donor screenings'}
                </p>
              </div>
              <ClipboardCheck
                className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            </div>
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Lab Clearance
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {summary ? `${summary.safeLabTests} / ${summary.contaminatedLabTests}` : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Safe released vs. contaminated
                </p>
              </div>
              <FlaskConical
                className="h-5 w-5 text-crimson-700 dark:text-rose-400"
                aria-hidden="true"
              />
            </div>
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Requests Pipeline
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {summary ? `${summary.requests.fulfilled} fulfilled` : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {summary
                    ? `${summary.requests.reserved} reserved · ${summary.requests.cancelled} cancelled`
                    : 'Hospital & walk-in orders'}
                </p>
              </div>
              <Activity className="h-5 w-5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Live Stock by Blood Type</CardTitle>
                <CardDescription>
                  Non-expired inventory levels (low-stock threshold:{' '}
                  {summary?.lowStockThreshold ?? 5} units).
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to="/admin/employees"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>Staff Directory</span>
                </Link>
                <Link
                  to="/admin/standards"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-crimson-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-crimson-800 dark:bg-rose-600 dark:hover:bg-rose-700"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  <span>Configure Standards</span>
                </Link>
              </div>
            </div>
          </CardHeader>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {(summary?.stockByBloodType ?? Object.values(BloodType).map((bt) => ({
              bloodType: bt,
              availableCount: 0,
              reservedCount: 0,
              isLowStock: false,
            }))).map((item) => (
              <div
                key={item.bloodType}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-slate-100">
                    <BloodDropletLogo className="h-4 w-4" />
                    {BLOOD_TYPE_LABELS[item.bloodType]}
                  </span>
                  {item.isLowStock ? <Badge tone="warning">Low</Badge> : null}
                </div>
                <p className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {summary ? item.availableCount : '—'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {summary ? `${item.reservedCount} reserved` : 'Loading'}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Clinical & Operational Oversight Logs</CardTitle>
                <CardDescription>
                  Read-only audit explorer across donor screenings, lab safety tests, and blood
                  requests.
                </CardDescription>
              </div>
              <Badge tone="neutral">
                <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Read-Only Audit Trail
              </Badge>
            </div>
          </CardHeader>

          <div
            role="tablist"
            aria-label="Oversight audit views"
            className="mb-4 flex flex-nowrap gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800"
          >
            {OVERSIGHT_TABS.map((tab, index) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`admin-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, index)}
                  className={`relative shrink-0 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-crimson-700 ${
                    isSelected
                      ? 'border-b-[3px] border-crimson-700 text-crimson-700 dark:border-rose-400 dark:text-rose-300'
                      : 'border-b-[3px] border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'screenings' ? (
            <div
              role="tabpanel"
              aria-labelledby="admin-tab-screenings"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="filter-screening-eligibility"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Eligibility
                  </label>
                  <select
                    id="filter-screening-eligibility"
                    value={screeningEligibility}
                    onChange={(e) => {
                      setScreeningEligibility(e.target.value as 'ALL' | 'ELIGIBLE' | 'DEFERRED');
                      setScreeningPage(1);
                    }}
                    className={filterInputClass}
                  >
                    <option value="ALL">All decisions</option>
                    <option value="ELIGIBLE">Eligible only</option>
                    <option value="DEFERRED">Deferred only</option>
                  </select>
                </div>

                <div className="min-w-[220px] flex-1">
                  <label
                    htmlFor="filter-screening-search"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Search donor, phone, nurse, or bag barcode
                  </label>
                  <input
                    id="filter-screening-search"
                    type="search"
                    value={screeningSearch}
                    onChange={(e) => {
                      setScreeningSearch(e.target.value);
                      setScreeningPage(1);
                    }}
                    placeholder="Filter screenings..."
                    className={`w-full ${filterInputClass}`}
                  />
                </div>
              </div>

              <OversightTable
                table={screeningsTable}
                caption="Donor screenings audit log"
                isLoading={screeningsQuery.isLoading}
                emptyMessage="No donor screening records match the current filters."
                page={screeningsQuery.data?.page ?? screeningPage}
                totalPages={screeningsQuery.data?.totalPages ?? 1}
                total={screeningsQuery.data?.total ?? 0}
                onPageChange={setScreeningPage}
              />
            </div>
          ) : null}

          {activeTab === 'lab-tests' ? (
            <div role="tabpanel" aria-labelledby="admin-tab-lab-tests" className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="filter-lab-safety"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Safety Result
                  </label>
                  <select
                    id="filter-lab-safety"
                    value={labSafety}
                    onChange={(e) => {
                      setLabSafety(e.target.value as 'ALL' | 'SAFE' | 'CONTAMINATED');
                      setLabPage(1);
                    }}
                    className={filterInputClass}
                  >
                    <option value="ALL">All results</option>
                    <option value="SAFE">Safe only</option>
                    <option value="CONTAMINATED">Contaminated only</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-lab-blood-type"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Blood Type
                  </label>
                  <select
                    id="filter-lab-blood-type"
                    value={labBloodType}
                    onChange={(e) => {
                      setLabBloodType(e.target.value as '' | BloodType);
                      setLabPage(1);
                    }}
                    className={filterInputClass}
                  >
                    <option value="">All blood types</option>
                    {Object.values(BloodType).map((bt) => (
                      <option key={bt} value={bt}>
                        {BLOOD_TYPE_LABELS[bt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-[220px] flex-1">
                  <label
                    htmlFor="filter-lab-search"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Search bag barcode or technician
                  </label>
                  <input
                    id="filter-lab-search"
                    type="search"
                    value={labSearch}
                    onChange={(e) => {
                      setLabSearch(e.target.value);
                      setLabPage(1);
                    }}
                    placeholder="Filter lab tests..."
                    className={`w-full ${filterInputClass}`}
                  />
                </div>
              </div>

              <OversightTable
                table={labTable}
                caption="Lab test results audit log"
                isLoading={labTestsQuery.isLoading}
                emptyMessage="No lab test records match the current filters."
                page={labTestsQuery.data?.page ?? labPage}
                totalPages={labTestsQuery.data?.totalPages ?? 1}
                total={labTestsQuery.data?.total ?? 0}
                onPageChange={setLabPage}
              />
            </div>
          ) : null}

          {activeTab === 'requests' ? (
            <div role="tabpanel" aria-labelledby="admin-tab-requests" className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="filter-req-status"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Request Status
                  </label>
                  <select
                    id="filter-req-status"
                    value={requestStatus}
                    onChange={(e) => {
                      setRequestStatus(e.target.value as '' | RequestStatus);
                      setRequestPage(1);
                    }}
                    className={filterInputClass}
                  >
                    <option value="">All statuses</option>
                    <option value={RequestStatus.RESERVED}>Reserved</option>
                    <option value={RequestStatus.FULFILLED}>Fulfilled</option>
                    <option value={RequestStatus.CANCELLED}>Cancelled</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-req-blood-type"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Blood Type
                  </label>
                  <select
                    id="filter-req-blood-type"
                    value={requestBloodType}
                    onChange={(e) => {
                      setRequestBloodType(e.target.value as '' | BloodType);
                      setRequestPage(1);
                    }}
                    className={filterInputClass}
                  >
                    <option value="">All blood types</option>
                    {Object.values(BloodType).map((bt) => (
                      <option key={bt} value={bt}>
                        {BLOOD_TYPE_LABELS[bt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-[220px] flex-1">
                  <label
                    htmlFor="filter-req-search"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Search requester, phone, facility, or bag barcode
                  </label>
                  <input
                    id="filter-req-search"
                    type="search"
                    value={requestSearch}
                    onChange={(e) => {
                      setRequestSearch(e.target.value);
                      setRequestPage(1);
                    }}
                    placeholder="Filter blood requests..."
                    className={`w-full ${filterInputClass}`}
                  />
                </div>
              </div>

              <OversightTable
                table={requestsTable}
                caption="Blood requests audit log"
                isLoading={requestsQuery.isLoading}
                emptyMessage="No blood requests match the current filters."
                page={requestsQuery.data?.page ?? requestPage}
                totalPages={requestsQuery.data?.totalPages ?? 1}
                total={requestsQuery.data?.total ?? 0}
                onPageChange={setRequestPage}
              />
            </div>
          ) : null}
        </Card>
      </div>
    </AppShell>
  );
}

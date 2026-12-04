import { useId, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  BLOOD_TYPE_LABELS,
  RequestStatus,
  RequestUrgency,
  type BloodRequestSummaryDTO,
} from '@bloodbank/shared';
import { ArrowUpDown, CheckCircle2, ScanBarcode, XCircle } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ApiError, inventoryApi } from '../../lib/api';

type PendingAction =
  | { type: 'fulfill'; request: BloodRequestSummaryDTO }
  | { type: 'cancel'; request: BloodRequestSummaryDTO }
  | null;

function formatShortDate(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ') + ' UTC';
}

const columnHelper = createColumnHelper<BloodRequestSummaryDTO>();

/**
 * Inventory Requests & Handover table built with @tanstack/react-table,
 * barcode filtering, accessible column sorting, and confirmation dialogs for Mark Taken / Cancel.
 */
export function InventoryRequestsPage() {
  const queryClient = useQueryClient();
  const captionId = useId();
  const dialogTitleId = useId();
  const confirmDialogRef = useRef<HTMLDialogElement>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>(RequestStatus.RESERVED);
  const [bagCodeFilter, setBagCodeFilter] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionBanner, setActionBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const requestsQuery = useQuery({
    queryKey: ['inventory', 'requests', statusFilter, bagCodeFilter.trim()],
    queryFn: () =>
      inventoryApi.listRequests({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        bagCode: bagCodeFilter.trim() || undefined,
      }),
    placeholderData: (prev) => prev,
  });

  const fulfillMutation = useMutation({
    mutationFn: (id: string) => inventoryApi.fulfillRequest(id),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      setActionBanner({
        tone: 'success',
        text: `Marked request for ${updated.requesterName} (${updated.assignedBagCodes.join(', ')}) as taken / issued.`,
      });
    },
    onError: (err: unknown) => {
      setActionBanner({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to mark request as taken.',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => inventoryApi.cancelRequest(id),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      setActionBanner({
        tone: 'success',
        text: `Cancelled request for ${updated.requesterName}; non-expired bags returned to stock.`,
      });
    },
    onError: (err: unknown) => {
      setActionBanner({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to cancel request.',
      });
    },
  });

  const openConfirmDialog = (action: NonNullable<PendingAction>) => {
    setPendingAction(action);
    confirmDialogRef.current?.showModal();
  };

  const closeConfirmDialog = () => {
    confirmDialogRef.current?.close();
    setPendingAction(null);
  };

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    const target = pendingAction;
    closeConfirmDialog();
    if (target.type === 'fulfill') {
      await fulfillMutation.mutateAsync(target.request.id);
    } else {
      await cancelMutation.mutateAsync(target.request.id);
    }
  };

  const columns = useMemo(
    () => [
      columnHelper.accessor('requesterName', {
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
      columnHelper.accessor('bloodType', {
        header: 'Type & Qty',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex items-center gap-2">
              <Badge tone="crimson">{BLOOD_TYPE_LABELS[row.bloodType]}</Badge>
              <span className="font-semibold">{row.quantity} unit(s)</span>
            </div>
          );
        },
      }),
      columnHelper.accessor('urgency', {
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
      columnHelper.display({
        id: 'assignedBags',
        header: 'Allocated Bags & Expiry',
        cell: (info) => {
          const bags = info.row.original.assignedBags;
          if (bags.length === 0) {
            return <span className="text-xs text-slate-500 dark:text-slate-400">Released</span>;
          }
          return (
            <ul className="space-y-1">
              {bags.map((b) => (
                <li key={b.bagId} className="font-mono text-xs">
                  <strong>{b.bagCode}</strong>{' '}
                  <span className="text-slate-500 dark:text-slate-400">
                    (exp {b.expiresAt.slice(0, 10)})
                  </span>
                </li>
              ))}
            </ul>
          );
        },
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        cell: (info) => {
          const status = info.getValue();
          return (
            <Badge
              tone={
                status === RequestStatus.FULFILLED
                  ? 'success'
                  : status === RequestStatus.CANCELLED
                    ? 'neutral'
                    : 'warning'
              }
            >
              {status}
            </Badge>
          );
        },
      }),
      columnHelper.accessor('createdAt', {
        header: 'Requested At',
        cell: (info) => <span className="text-xs">{formatShortDate(info.getValue())}</span>,
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Handover',
        cell: (info) => {
          const row = info.row.original;
          if (row.status !== RequestStatus.RESERVED) {
            return (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {row.fulfilledAt ? `Taken ${row.fulfilledAt.slice(0, 10)}` : 'Closed'}
              </span>
            );
          }
          return (
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => openConfirmDialog({ type: 'fulfill', request: row })}
                isLoading={fulfillMutation.isPending}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Mark Taken</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => openConfirmDialog({ type: 'cancel', request: row })}
                isLoading={cancelMutation.isPending}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Cancel Request</span>
              </Button>
            </div>
          );
        },
      }),
    ],
    [fulfillMutation.isPending, cancelMutation.isPending],
  );

  const requests = requestsQuery.data ?? [];

  const table = useReactTable({
    data: requests,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <AppShell
      title="Blood Requests & Handover"
      subtitle="Verify allocated barcodes at pickup, mark orders taken, or cancel holds to return units to stock."
    >
      <div className="space-y-6">
        {actionBanner ? (
          <Alert tone={actionBanner.tone}>{actionBanner.text}</Alert>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Filter Requests</CardTitle>
            <CardDescription>
              Filter by order status or scan an allocated Bag ID to locate an order quickly.
            </CardDescription>
          </CardHeader>

          <div className="flex flex-wrap items-end gap-4">
            <div className="w-48">
              <label
                htmlFor="req-filter-status"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Order Status
              </label>
              <select
                id="req-filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | RequestStatus)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="ALL">All Requests</option>
                <option value={RequestStatus.RESERVED}>Reserved (On Hold)</option>
                <option value={RequestStatus.FULFILLED}>Fulfilled (Taken)</option>
                <option value={RequestStatus.CANCELLED}>Cancelled</option>
              </select>
            </div>

            <div className="min-w-[240px] flex-1">
              <label
                htmlFor="req-filter-bagcode"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Filter by Allocated Bag ID
              </label>
              <div className="relative">
                <ScanBarcode
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="req-filter-bagcode"
                  type="search"
                  value={bagCodeFilter}
                  onChange={(e) => setBagCodeFilter(e.target.value)}
                  placeholder="Scan or enter Bag ID..."
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Blood Requests Queue</CardTitle>
            <CardDescription>
              Ordered units stay reserved until picked up (Mark Taken) or cancelled.
            </CardDescription>
          </CardHeader>

          {requestsQuery.isError ? (
            <Alert tone="error">Unable to load blood requests.</Alert>
          ) : requests.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
              No blood requests match the selected filter.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={captionId}
              className="max-h-[70vh] overflow-auto rounded-lg border border-slate-200 dark:border-slate-800"
            >
              <table className="w-full border-collapse text-left text-sm">
                <caption id={captionId} className="visually-hidden">
                  Blood requests and allocated bag handover table
                </caption>
                <thead className="sticky top-0 z-10 bg-stone-100 text-xs font-semibold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-200">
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
                                  : undefined
                            }
                            className={canSort ? 'p-0' : 'px-4 py-3'}
                          >
                            {canSort ? (
                              <button
                                type="button"
                                aria-description="Sortable"
                                onClick={header.column.getToggleSortingHandler()}
                                className="flex w-full items-center gap-1.5 px-4 py-3 text-left font-semibold uppercase tracking-wide hover:bg-stone-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700 dark:hover:bg-slate-700"
                              >
                                <span>
                                  {flexRender(
                                    header.column.columnDef.header,
                                    header.getContext(),
                                  )}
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
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-rose-50/40 dark:hover:bg-slate-800/60"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-4 py-3 text-slate-800 dark:text-slate-200">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <dialog
          ref={confirmDialogRef}
          aria-labelledby={dialogTitleId}
          onCancel={(e) => {
            e.preventDefault();
            closeConfirmDialog();
          }}
          className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <h1 id={dialogTitleId} className="text-lg font-semibold">
            {pendingAction?.type === 'fulfill'
              ? 'Confirm Blood Handover'
              : 'Cancel Blood Request'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {pendingAction?.type === 'fulfill'
              ? `Confirm physical handover of ${pendingAction.request.assignedBagCodes.join(', ')} to ${pendingAction.request.requesterName}? Units will be marked ISSUED.`
              : pendingAction
                ? `Cancel reserved order for ${pendingAction.request.requesterName}? Non-expired units (${pendingAction.request.assignedBagCodes.join(', ')}) will return to AVAILABLE stock.`
                : ''}
          </p>

          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" autoFocus onClick={closeConfirmDialog}>
              Keep Current State
            </Button>
            <Button
              variant={pendingAction?.type === 'cancel' ? 'danger' : 'primary'}
              onClick={executeConfirmedAction}
            >
              {pendingAction?.type === 'fulfill' ? 'Confirm Mark Taken' : 'Confirm Cancel Request'}
            </Button>
          </div>
        </dialog>
      </div>
    </AppShell>
  );
}

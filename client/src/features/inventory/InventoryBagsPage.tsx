import { useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BLOOD_TYPE_LABELS,
  BagStatus,
  BloodType,
  discardInventoryBagSchema,
  type InventoryBagDTO,
} from '@bloodbank/shared';
import { AlertCircle, Trash2 } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { DataTable, type TableColumn } from '../../components/ui/DataTable';
import { ApiError, inventoryApi } from '../../lib/api';

const DISCARDABLE_STATUSES: readonly BagStatus[] = [
  BagStatus.AVAILABLE,
  BagStatus.EXPIRED,
  BagStatus.CONTAMINATED,
];

function getBagBadgeTone(status: BagStatus) {
  switch (status) {
    case BagStatus.AVAILABLE:
      return 'success';
    case BagStatus.RESERVED:
    case BagStatus.PENDING_TEST:
      return 'warning';
    case BagStatus.CONTAMINATED:
    case BagStatus.EXPIRED:
    case BagStatus.DISCARDED:
      return 'danger';
    case BagStatus.ISSUED:
      return 'neutral';
  }
}

/**
 * Bag Inventory & Expiry Management page allowing officials to filter bags,
 * sweep past-expiry units, and discard expired/damaged units with reason logging.
 */
export function InventoryBagsPage() {
  const queryClient = useQueryClient();
  const dialogTitleId = useId();
  const discardDialogRef = useRef<HTMLDialogElement>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | BagStatus>('ALL');
  const [bloodTypeFilter, setBloodTypeFilter] = useState<'ALL' | BloodType>('ALL');
  const [bagCodeFilter, setBagCodeFilter] = useState('');

  const [discardTarget, setDiscardTarget] = useState<InventoryBagDTO | null>(null);
  const [discardReason, setDiscardReason] = useState('Expired unit removed from inventory');
  const [discardError, setDiscardError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const bagsQuery = useQuery({
    queryKey: ['inventory', 'bags', statusFilter, bloodTypeFilter, bagCodeFilter.trim()],
    queryFn: () =>
      inventoryApi.listBags({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        bloodType: bloodTypeFilter === 'ALL' ? undefined : bloodTypeFilter,
        bagCode: bagCodeFilter.trim() || undefined,
      }),
    placeholderData: (prev) => prev,
  });

  const sweepMutation = useMutation({
    mutationFn: () => inventoryApi.sweepExpired(),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      setBanner({
        tone: 'success',
        text: `Expiry sweep complete: ${res.expiredCount} unit(s) marked EXPIRED.`,
      });
    },
    onError: (err: unknown) => {
      setBanner({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to sweep expired bags.',
      });
    },
  });

  const discardMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      inventoryApi.discardBag(id, { reason }),
    onSuccess: async (bag) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
      setBanner({
        tone: 'success',
        text: `Bag ${bag.bagCode} marked DISCARDED.`,
      });
    },
    onError: (err: unknown) => {
      setBanner({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to discard blood bag.',
      });
    },
  });

  const openDiscardDialog = (bag: InventoryBagDTO) => {
    setDiscardTarget(bag);
    setDiscardReason(
      bag.isExpired || bag.status === BagStatus.EXPIRED
        ? 'Past expiration shelf-life date'
        : 'Damaged / compromised storage integrity',
    );
    setDiscardError(null);
    discardDialogRef.current?.showModal();
  };

  const closeDiscardDialog = () => {
    discardDialogRef.current?.close();
    setDiscardTarget(null);
    setDiscardError(null);
  };

  const handleDiscardSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!discardTarget) return;

    const parsed = discardInventoryBagSchema.safeParse({ reason: discardReason });
    if (!parsed.success) {
      setDiscardError(parsed.error.issues[0]?.message ?? 'Reason is required');
      return;
    }

    const id = discardTarget.bagId;
    closeDiscardDialog();
    await discardMutation.mutateAsync({ id, reason: parsed.data.reason });
  };

  const bags = bagsQuery.data ?? [];

  const columns: TableColumn<InventoryBagDTO>[] = [
    {
      key: 'bagCode',
      header: 'Bag ID',
      render: (row) => <span className="font-mono font-semibold">{row.bagCode}</span>,
    },
    {
      key: 'bloodType',
      header: 'Blood Type',
      render: (row) =>
        row.bloodType ? (
          <Badge tone="crimson">{BLOOD_TYPE_LABELS[row.bloodType]}</Badge>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">Untyped</span>
        ),
    },
    {
      key: 'volumeMl',
      header: 'Volume',
      render: (row) => `${row.volumeMl} mL`,
    },
    {
      key: 'expiresAt',
      header: 'Expires At',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <span>{row.expiresAt.slice(0, 10)}</span>
          {row.isExpired && row.status === BagStatus.AVAILABLE ? (
            <Badge tone="danger">Past Due</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="space-y-0.5">
          <Badge tone={getBagBadgeTone(row.status)}>{row.status.replace('_', ' ')}</Badge>
          {row.discardReason ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{row.discardReason}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      render: (row) =>
        DISCARDABLE_STATUSES.includes(row.status) ? (
          <Button variant="outline" onClick={() => openDiscardDialog(row)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Discard</span>
          </Button>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">—</span>
        ),
    },
  ];

  return (
    <AppShell
      title="Bag Inventory & Expiration"
      subtitle="Inspect all blood bags by lifecycle status, sweep expired units, and record disposals."
    >
      <div className="space-y-6">
        {banner ? <Alert tone={banner.tone}>{banner.text}</Alert> : null}

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Filter Bags & Expiry Controls</CardTitle>
                <CardDescription>
                  Sweeping marks past-expiry AVAILABLE bags as EXPIRED so they cannot be reserved.
                </CardDescription>
              </div>
              <Button
                variant="secondary"
                onClick={() => sweepMutation.mutate()}
                isLoading={sweepMutation.isPending}
              >
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <span>Sweep Expired Bags</span>
              </Button>
            </div>
          </CardHeader>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="bag-filter-status"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Bag Status
              </label>
              <select
                id="bag-filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | BagStatus)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="ALL">All Statuses</option>
                {Object.values(BagStatus).map((st) => (
                  <option key={st} value={st}>
                    {st.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bag-filter-bloodType"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Blood Type
              </label>
              <select
                id="bag-filter-bloodType"
                value={bloodTypeFilter}
                onChange={(e) => setBloodTypeFilter(e.target.value as 'ALL' | BloodType)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="ALL">All Blood Types</option>
                {Object.values(BloodType).map((bt) => (
                  <option key={bt} value={bt}>
                    {BLOOD_TYPE_LABELS[bt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bag-filter-code"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Bag ID Search
              </label>
              <input
                id="bag-filter-code"
                type="search"
                value={bagCodeFilter}
                onChange={(e) => setBagCodeFilter(e.target.value)}
                placeholder="e.g. BB-20261204..."
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Blood Bags ({bags.length})</CardTitle>
          </CardHeader>

          {bagsQuery.isError ? (
            <Alert tone="error">Unable to load inventory bags.</Alert>
          ) : (
            <DataTable
              caption="Inventory blood bags"
              columns={columns}
              rows={bags}
              getRowKey={(row) => row.bagId}
              emptyMessage="No blood bags match the current filters."
            />
          )}
        </Card>

        <dialog
          ref={discardDialogRef}
          aria-labelledby={dialogTitleId}
          onCancel={(e) => {
            e.preventDefault();
            closeDiscardDialog();
          }}
          className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <h1 id={dialogTitleId} className="text-lg font-semibold">
            Discard Blood Bag {discardTarget?.bagCode ?? ''}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Discarded units are permanently removed from circulation.
          </p>

          <form onSubmit={handleDiscardSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="inv-discard-reason"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Discard Reason
              </label>
              <input
                id="inv-discard-reason"
                type="text"
                autoFocus
                required
                value={discardReason}
                onChange={(e) => {
                  setDiscardReason(e.target.value);
                  setDiscardError(null);
                }}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              {discardError ? (
                <p className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                  {discardError}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={closeDiscardDialog}>
                Cancel
              </Button>
              <Button type="submit" variant="danger">
                Confirm Discard
              </Button>
            </div>
          </form>
        </dialog>
      </div>
    </AppShell>
  );
}

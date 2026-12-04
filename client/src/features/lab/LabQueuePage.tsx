import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { BLOOD_TYPE_LABELS, type PendingLabBagDTO } from '@bloodbank/shared';
import { FlaskConical, ScanBarcode, Search } from 'lucide-react';
import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { DataTable, type TableColumn } from '../../components/ui/DataTable';
import { labApi } from '../../lib/api';

function formatShortDate(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ') + ' UTC';
}

/**
 * Lab Technician pending bags queue with scanner-friendly barcode lookup.
 */
export function LabQueuePage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);

  const pendingQuery = useQuery({
    queryKey: ['lab', 'pending', searchTerm.trim()],
    queryFn: () => labApi.listPendingBags(searchTerm),
    placeholderData: (previousData) => previousData,
  });

  const bags = pendingQuery.data ?? [];

  const handleBarcodeSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setScanError(null);
    const trimmed = searchTerm.trim().toUpperCase();
    if (!trimmed) {
      return;
    }

    const currentExact = bags.find((b) => b.bagCode.toUpperCase() === trimmed);
    if (currentExact) {
      await navigate({ to: '/lab/bags/$bagId/test', params: { bagId: currentExact.bagId } });
      return;
    }

    // Fetch fresh matches so fast USB barcode scans followed by Enter never miss due to stale cache.
    const freshMatches = await labApi.listPendingBags(trimmed);
    const freshExact = freshMatches.find((b) => b.bagCode.toUpperCase() === trimmed);
    const target = freshExact ?? (freshMatches.length === 1 ? freshMatches[0] : undefined);
    if (target) {
      await navigate({ to: '/lab/bags/$bagId/test', params: { bagId: target.bagId } });
      return;
    }

    setScanError(`No pending bag found matching "${searchTerm.trim()}".`);
  };

  const columns: TableColumn<PendingLabBagDTO>[] = [
    {
      key: 'bagCode',
      header: 'Bag ID',
      render: (row) => <span className="font-mono font-semibold">{row.bagCode}</span>,
    },
    {
      key: 'donorRef',
      header: 'Donor Ref',
      render: (row) => <span className="font-mono">{row.donorRef}</span>,
    },
    {
      key: 'preliminaryBloodType',
      header: 'Preliminary Type',
      render: (row) =>
        row.preliminaryBloodType ? (
          <Badge tone="neutral">{BLOOD_TYPE_LABELS[row.preliminaryBloodType]}</Badge>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">Unconfirmed</span>
        ),
    },
    {
      key: 'volumeMl',
      header: 'Volume',
      render: (row) => `${row.volumeMl} mL`,
    },
    {
      key: 'collectedAt',
      header: 'Collected',
      render: (row) => formatShortDate(row.collectedAt),
    },
    {
      key: 'status',
      header: 'Test Status',
      render: (row) =>
        row.labTest?.isSafe ? (
          <Badge tone="success">Safe — Awaiting Release</Badge>
        ) : (
          <Badge tone="warning">Pending Test</Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Action',
      render: (row) => (
        <Link
          to="/lab/bags/$bagId/test"
          params={{ bagId: row.bagId }}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-crimson-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-crimson-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700 dark:bg-rose-600 dark:hover:bg-rose-700"
        >
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{row.labTest?.isSafe ? 'Review & Release' : 'Test Now'}</span>
        </Link>
      ),
    },
  ];

  return (
    <AppShell
      title="Laboratory Testing Queue"
      subtitle="Scan or select collected blood bags to confirm ABO/Rh type and screen infectious markers."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Every Verified Unit Protects a Life"
          message="Confirming blood group and screening safety ensures patients receive trusted, compatible transfusions."
          metricLabel={`${bags.length} awaiting lab verification`}
        />

        <Card>
          <CardHeader>
            <CardTitle>Find Bag by Barcode</CardTitle>
            <CardDescription>
              Scan a bag barcode with a USB scanner or type a Bag ID (e.g. BB-20261204-XXXXXX).
            </CardDescription>
          </CardHeader>

          <div role="search">
            <form onSubmit={handleBarcodeSubmit} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[240px] flex-1">
                <label
                  htmlFor="lab-barcode-search"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Barcode / Bag ID
                </label>
                <div className="relative">
                  <ScanBarcode
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="lab-barcode-search"
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setScanError(null);
                    }}
                    placeholder="Scan or enter Bag ID..."
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <Button type="submit" variant="secondary">
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>Open Matching Bag</span>
              </Button>
            </form>
          </div>

          {scanError ? (
            <Alert tone="warning" className="mt-4">
              {scanError}
            </Alert>
          ) : null}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending Blood Bags</CardTitle>
            <CardDescription>
              Select Test Now on any pending unit to record ABO/Rh grouping and infectious disease
              results.
            </CardDescription>
          </CardHeader>

          {pendingQuery.isError ? (
            <Alert tone="error">Unable to load pending blood bags.</Alert>
          ) : (
            <DataTable
              caption="Blood bags awaiting laboratory testing"
              columns={columns}
              rows={bags}
              getRowKey={(row) => row.bagId}
              emptyMessage="No blood bags are currently awaiting laboratory testing."
            />
          )}
        </Card>
      </div>
    </AppShell>
  );
}

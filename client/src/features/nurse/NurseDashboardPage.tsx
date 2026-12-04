import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CheckCircle2, ClipboardPlus, Droplet, Printer, X } from 'lucide-react';
import type { NurseCollectionSummaryDTO, PrintableBagLabelDTO } from '@bloodbank/shared';
import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { DataTable, type TableColumn } from '../../components/ui/DataTable';
import { nurseApi } from '../../lib/api';
import { PrintableBagLabelCard } from './PrintableBagLabelCard';

function formatShortDate(iso: string): string {
  return iso.slice(0, 16).replace('T', ' ') + ' UTC';
}

/**
 * Collection Nurse dashboard displaying today's donation activity,
 * quick screening CTA, and recent collected bags with label re-printing.
 */
export function NurseDashboardPage() {
  const [selectedLabel, setSelectedLabel] = useState<PrintableBagLabelDTO | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ['nurse', 'dashboard'],
    queryFn: () => nurseApi.getDashboard(),
  });

  const handleOpenLabel = async (row: NurseCollectionSummaryDTO) => {
    const label = await nurseApi.getCollectionLabel(row.bagId);
    setSelectedLabel(label);
  };

  const columns: TableColumn<NurseCollectionSummaryDTO>[] = [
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
      key: 'volumeMl',
      header: 'Volume',
      render: (row) => `${row.volumeMl} mL`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.status === 'AVAILABLE' ? 'success' : 'warning'}>
          {row.status.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'collectedAt',
      header: 'Collected At',
      render: (row) => formatShortDate(row.collectedAt),
    },
    {
      key: 'actions',
      header: 'Label',
      render: (row) => (
        <Button variant="outline" onClick={() => void handleOpenLabel(row)}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>View Label</span>
        </Button>
      ),
    },
  ];

  const data = dashboardQuery.data;

  return (
    <AppShell
      title="Collection Nurse Workspace"
      subtitle="Record donor visits, evaluate screening eligibility, and print Code128 bag labels."
    >
      <div className="space-y-6">
        <div className="print:hidden space-y-6">
          <GoodDeedBanner
            title="Every Donation Begins a Lifesaving Journey"
            message="Careful screening protects donor wellbeing and ensures safe blood collection."
            metricLabel={
              data ? `${data.collectionsToday} units collected today` : 'Collection Station Ready'
            }
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Screenings Today
                </p>
                <ClipboardPlus className="h-5 w-5 text-crimson-700 dark:text-rose-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">
                {data?.screeningsToday ?? 0}
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Eligible Today
                </p>
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">
                {data?.eligibleToday ?? 0}
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Bags Collected Today
                </p>
                <Droplet className="h-5 w-5 text-crimson-700 dark:text-rose-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">
                {data?.collectionsToday ?? 0}
              </p>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle>Recent Blood Collections</CardTitle>
                  <CardDescription>
                    Start a new donor screening or reprint a collected bag label.
                  </CardDescription>
                </div>
                <Link
                  to="/nurse/screen"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-crimson-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-crimson-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700 dark:bg-rose-600 dark:hover:bg-rose-700"
                >
                  <ClipboardPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Start Donor Screening</span>
                </Link>
              </div>
            </CardHeader>

            {dashboardQuery.isError ? (
              <Alert tone="error">Unable to load recent nurse collections.</Alert>
            ) : (
              <DataTable
                caption="Recent blood bag collections"
                columns={columns}
                rows={data?.recentCollections ?? []}
                getRowKey={(row) => row.bagId}
                emptyMessage="No blood bags have been collected yet. Start a donor screening to log the first unit."
              />
            )}
          </Card>
        </div>

        {selectedLabel ? (
          <Card className="print:border-0 print:bg-white print:p-0 print:shadow-none">
            <div className="mb-4 flex justify-end print:hidden">
              <Button variant="outline" onClick={() => setSelectedLabel(null)}>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Close Label</span>
              </Button>
            </div>
            <PrintableBagLabelCard label={selectedLabel} />
          </Card>
        ) : null}
      </div>
    </AppShell>
  );
}

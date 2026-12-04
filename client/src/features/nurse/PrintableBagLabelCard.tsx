import { Printer } from 'lucide-react';
import type { PrintableBagLabelDTO } from '@bloodbank/shared';
import { Code128Barcode } from '../../components/Code128Barcode';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

function formatClinicalTimestamp(iso: string): string {
  const d = new Date(iso);
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/**
 * High-contrast printable blood bag label card.
 * Enforces light background and crisp dark ink in @media print regardless of app theme.
 * Excludes donor PII and clinical screening history.
 */
export function PrintableBagLabelCard({
  label,
  onPrint,
}: {
  label: PrintableBagLabelDTO;
  onPrint?: () => void;
}) {
  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Printable Blood Bag Label
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Attach this label to the collected unit before sending to the laboratory.
          </p>
        </div>
        <Button onClick={handlePrint}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print / Save as PDF</span>
        </Button>
      </div>

      {/* Explicit light surface & high-contrast ink for thermal/PDF printing */}
      <article
        aria-label={`Blood bag label ${label.bagCode}`}
        className="printable-bag-label mx-auto max-w-md rounded-xl border-2 border-slate-900 bg-white p-5 text-slate-950 shadow-sm print:max-w-none print:rounded-none print:border-slate-950 print:shadow-none"
      >
        <div className="flex items-start justify-between border-b border-slate-300 pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-crimson-700">
              VitalDrop Blood Bank
            </p>
            <p className="text-sm font-bold text-slate-950">Whole Blood Unit Label</p>
          </div>
          <Badge tone="warning" className="border-slate-400 bg-amber-50 text-slate-900">
            {label.status.replace('_', ' ')}
          </Badge>
        </div>

        <div className="my-4 flex justify-center rounded-lg border border-slate-200 bg-white p-3">
          <Code128Barcode value={label.bagCode} />
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-slate-300 pt-3 text-xs">
          <div>
            <dt className="font-medium text-slate-600">Bag ID</dt>
            <dd className="font-mono font-semibold text-slate-950">{label.bagCode}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Donor Reference</dt>
            <dd className="font-mono font-semibold text-slate-950">{label.donorRef}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Collected Volume</dt>
            <dd className="font-semibold text-slate-950">{label.volumeMl} mL</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Collected At</dt>
            <dd className="font-semibold text-slate-950">
              {formatClinicalTimestamp(label.collectedAt)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="font-medium text-slate-600">Expires At</dt>
            <dd className="font-semibold text-crimson-700">
              {formatClinicalTimestamp(label.expiresAt)}
            </dd>
          </div>
        </dl>
      </article>
    </div>
  );
}

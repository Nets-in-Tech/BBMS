import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  RequestUrgency,
  RequesterType,
  createBloodRequestSchema,
  type BloodRequestSummaryDTO,
} from '@bloodbank/shared';
import { AlertTriangle, Droplet, PackageCheck, PhoneCall } from 'lucide-react';
import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ApiError, inventoryApi } from '../../lib/api';

interface RequestFormState {
  bloodType: BloodType;
  quantity: string;
  requesterType: RequesterType;
  requesterName: string;
  contactPhone: string;
  facilityName: string;
  patientRef: string;
  urgency: RequestUrgency;
  notes: string;
}

const INITIAL_REQUEST_FORM: RequestFormState = {
  bloodType: BloodType.O_POS,
  quantity: '1',
  requesterType: RequesterType.HOSPITAL,
  requesterName: '',
  contactPhone: '',
  facilityName: '',
  patientRef: '',
  urgency: RequestUrgency.ROUTINE,
  notes: '',
};

type RequestFieldKey = keyof RequestFormState;
type RequestFieldErrors = Partial<Record<RequestFieldKey, string>>;

/**
 * Inventory Official dashboard: blood-type summary cards with low-stock warnings,
 * expiring-soon banner, and phone/in-person Blood Request intake form.
 */
export function InventoryDashboardPage() {
  const queryClient = useQueryClient();
  const formHeadingId = useId();

  const [form, setForm] = useState<RequestFormState>(INITIAL_REQUEST_FORM);
  const [fieldErrors, setFieldErrors] = useState<RequestFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdRequest, setCreatedRequest] = useState<BloodRequestSummaryDTO | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['inventory', 'summary'],
    queryFn: () => inventoryApi.getSummary(),
  });

  const createMutation = useMutation({
    mutationFn: inventoryApi.createRequest,
    onSuccess: async (created) => {
      setCreatedRequest(created);
      setServerError(null);
      setFieldErrors({});
      setForm((prev) => ({
        ...INITIAL_REQUEST_FORM,
        bloodType: prev.bloodType,
      }));
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (error: unknown) => {
      setCreatedRequest(null);
      setServerError(
        error instanceof ApiError ? error.message : 'Unable to reserve blood units right now.',
      );
    },
  });

  const sweepMutation = useMutation({
    mutationFn: () => inventoryApi.sweepExpired(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
  });

  const updateField = <K extends RequestFieldKey>(key: K, value: RequestFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerError(null);
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreatedRequest(null);
    setServerError(null);

    const parsedQuantity =
      form.quantity.trim() === '' ? undefined : Number(form.quantity.trim());

    const parsed = createBloodRequestSchema.safeParse({
      bloodType: form.bloodType,
      quantity: parsedQuantity,
      requesterType: form.requesterType,
      requesterName: form.requesterName,
      contactPhone: form.contactPhone,
      facilityName: form.facilityName,
      patientRef: form.patientRef,
      urgency: form.urgency,
      notes: form.notes,
    });

    if (!parsed.success) {
      const nextErrors: RequestFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as RequestFieldKey | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      if (firstKey) {
        document.getElementById(`req-${firstKey}`)?.focus();
      }
      return;
    }

    await createMutation.mutateAsync(parsed.data);
  };

  const summary = summaryQuery.data;
  const inputClass =
    'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  return (
    <AppShell
      title="Blood Inventory & Requests"
      subtitle="Monitor available units by blood type and log phone or walk-in blood requests with FEFO allocation."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Connecting Safe Stock to Urgent Care"
          message="First-Expired, First-Out (FEFO) reservation minimizes wastage and delivers safe blood fast."
          metricLabel={
            summary
              ? `${summary.totalAvailableUnits} units ready · ${summary.totalReservedUnits} reserved`
              : 'Loading stock...'
          }
        />

        {summary && (summary.expiringSoonBags.length > 0 || summary.expiredPendingSweepCount > 0) ? (
          <Alert tone="warning" title="Shelf-Life Attention Required">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {summary.expiringSoonBags.length} available unit(s) expire within 7 days
                {summary.expiredPendingSweepCount > 0
                  ? `, and ${summary.expiredPendingSweepCount} past-expiry unit(s) need sweeping.`
                  : '.'}
              </span>
              <div className="flex gap-2">
                {summary.expiredPendingSweepCount > 0 ? (
                  <Button
                    variant="outline"
                    onClick={() => sweepMutation.mutate()}
                    isLoading={sweepMutation.isPending}
                  >
                    Sweep Expired Units
                  </Button>
                ) : null}
                <Link
                  to="/inventory/bags"
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
                >
                  Inspect Bags
                </Link>
              </div>
            </div>
          </Alert>
        ) : null}

        <section aria-label="Blood type stock summary">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Available Stock by Blood Type
            </h2>
            {summary ? (
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Low-stock alert threshold: &lt; {summary.lowStockThreshold} units
              </span>
            ) : null}
          </div>

          {summaryQuery.isError ? (
            <Alert tone="error">Unable to load blood type stock summary.</Alert>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(summary?.byBloodType ?? []).map((item) => (
                <article
                  key={item.bloodType}
                  className={`rounded-xl border p-4 shadow-sm transition-colors ${
                    item.isLowStock
                      ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800/70 dark:bg-amber-950/20'
                      : 'border-rose-200/70 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Droplet
                        className="h-4 w-4 text-crimson-700 dark:text-rose-400"
                        aria-hidden="true"
                      />
                      <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {BLOOD_TYPE_LABELS[item.bloodType]}
                      </span>
                    </div>
                    {item.isLowStock ? (
                      <Badge tone="warning">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>Low Stock</span>
                      </Badge>
                    ) : (
                      <Badge tone="success">Ready</Badge>
                    )}
                  </div>

                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">
                    {item.availableCount}
                    <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                      available
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {item.reservedCount} reserved · {item.expiringSoonCount} expiring soon
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle id={formHeadingId}>Record Phone / Walk-In Blood Request</CardTitle>
                <CardDescription>
                  Reserves the oldest non-expired safe units (FEFO) immediately on submission.
                </CardDescription>
              </div>
              <Link
                to="/inventory/requests"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <PackageCheck className="h-4 w-4" aria-hidden="true" />
                <span>View Reserved Orders</span>
              </Link>
            </div>
          </CardHeader>

          {createdRequest ? (
            <Alert tone="success" title="Units Reserved (FEFO)" className="mb-5">
              <div className="space-y-1">
                <p>
                  Reserved {createdRequest.quantity} unit(s) of{' '}
                  <strong>{BLOOD_TYPE_LABELS[createdRequest.bloodType]}</strong> for{' '}
                  <strong>{createdRequest.requesterName}</strong>.
                </p>
                <p className="font-mono text-xs">
                  Assigned Bag IDs: {createdRequest.assignedBagCodes.join(', ')}
                </p>
              </div>
            </Alert>
          ) : null}

          {serverError ? (
            <Alert tone="error" className="mb-5">
              {serverError}
            </Alert>
          ) : null}

          <form
            method="post"
            noValidate
            aria-labelledby={formHeadingId}
            onSubmit={handleSubmit}
            className="space-y-5"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="req-bloodType"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Blood Type <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <select
                  id="req-bloodType"
                  name="bloodType"
                  value={form.bloodType}
                  onChange={(e) => updateField('bloodType', e.target.value as BloodType)}
                  className={inputClass}
                >
                  {Object.values(BloodType).map((bt) => (
                    <option key={bt} value={bt}>
                      {BLOOD_TYPE_LABELS[bt]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="req-quantity"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Quantity (Units) <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <input
                  id="req-quantity"
                  name="quantity"
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={form.quantity}
                  onChange={(e) => updateField('quantity', e.target.value)}
                  aria-invalid={fieldErrors.quantity ? 'true' : 'false'}
                  aria-describedby={fieldErrors.quantity ? 'err-req-quantity' : undefined}
                  className={inputClass}
                />
                {fieldErrors.quantity ? (
                  <p id="err-req-quantity" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                    {fieldErrors.quantity}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="req-requesterName"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Requester Name <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <input
                  id="req-requesterName"
                  name="requesterName"
                  type="text"
                  required
                  value={form.requesterName}
                  onChange={(e) => updateField('requesterName', e.target.value)}
                  aria-invalid={fieldErrors.requesterName ? 'true' : 'false'}
                  aria-describedby={fieldErrors.requesterName ? 'err-req-requesterName' : undefined}
                  className={inputClass}
                  placeholder="e.g. Dr. Mensah"
                />
                {fieldErrors.requesterName ? (
                  <p
                    id="err-req-requesterName"
                    className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                  >
                    {fieldErrors.requesterName}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="req-contactPhone"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Contact Phone <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <input
                  id="req-contactPhone"
                  name="contactPhone"
                  type="tel"
                  required
                  value={form.contactPhone}
                  onChange={(e) => updateField('contactPhone', e.target.value)}
                  aria-invalid={fieldErrors.contactPhone ? 'true' : 'false'}
                  aria-describedby={fieldErrors.contactPhone ? 'err-req-contactPhone' : undefined}
                  className={inputClass}
                  placeholder="e.g. +15559876543"
                />
                {fieldErrors.contactPhone ? (
                  <p
                    id="err-req-contactPhone"
                    className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                  >
                    {fieldErrors.contactPhone}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Requester Type
                </legend>
                <div className="mt-1 flex flex-wrap gap-4">
                  {[
                    { value: RequesterType.HOSPITAL, label: 'Hospital' },
                    { value: RequesterType.CLINIC, label: 'Clinic' },
                    { value: RequesterType.INDIVIDUAL, label: 'Individual' },
                  ].map((opt) => (
                    <label key={opt.value} className="inline-flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="requesterType"
                        value={opt.value}
                        checked={form.requesterType === opt.value}
                        onChange={() => updateField('requesterType', opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Urgency
                </legend>
                <div className="mt-1 flex flex-wrap gap-4">
                  {[
                    { value: RequestUrgency.ROUTINE, label: 'Routine' },
                    { value: RequestUrgency.URGENT, label: 'Urgent' },
                    { value: RequestUrgency.EMERGENCY, label: 'Emergency' },
                  ].map((opt) => (
                    <label key={opt.value} className="inline-flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="urgency"
                        value={opt.value}
                        checked={form.urgency === opt.value}
                        onChange={() => updateField('urgency', opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="req-facilityName"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Hospital / Facility (Optional)
                </label>
                <input
                  id="req-facilityName"
                  type="text"
                  value={form.facilityName}
                  onChange={(e) => updateField('facilityName', e.target.value)}
                  className={inputClass}
                  placeholder="e.g. City General Hospital"
                />
              </div>

              <div>
                <label
                  htmlFor="req-patientRef"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Patient Reference (Optional)
                </label>
                <input
                  id="req-patientRef"
                  type="text"
                  value={form.patientRef}
                  onChange={(e) => updateField('patientRef', e.target.value)}
                  className={inputClass}
                  placeholder="Optional ward / case ID"
                />
              </div>

              <div>
                <label
                  htmlFor="req-notes"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Notes (Optional)
                </label>
                <input
                  id="req-notes"
                  type="text"
                  value={form.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  className={inputClass}
                  placeholder="Pickup person or notes"
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
              <Button type="submit" isLoading={createMutation.isPending}>
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>{createMutation.isPending ? 'Reserving Units...' : 'Reserve Blood Units'}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}

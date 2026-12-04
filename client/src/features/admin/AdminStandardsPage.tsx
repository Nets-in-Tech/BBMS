import { useEffect, useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  updateStandardsSchema,
  type UpdateDonorScreeningStandardInput,
  type UpdateLabTestStandardInput,
} from '@bloodbank/shared';
import { Save, ShieldAlert } from 'lucide-react';
import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ApiError, adminApi } from '../../lib/api';

interface ScreeningFormStrings {
  minAge: string;
  maxAge: string;
  minWeightKg: string;
  minHemoglobinMale: string;
  minHemoglobinFemale: string;
  minSystolicBp: string;
  maxSystolicBp: string;
  minDiastolicBp: string;
  maxDiastolicBp: string;
  minPulse: string;
  maxPulse: string;
  minTempC: string;
  maxTempC: string;
}

interface LabFormState {
  requireHivNegative: boolean;
  requireHbvNegative: boolean;
  requireHcvNegative: boolean;
  requireSyphilisNegative: boolean;
  requireMalariaNegative: boolean;
  requireVisualPass: boolean;
  defaultShelfLifeDays: string;
  lowStockThreshold: string;
}

const DEFAULT_SCREENING_STRINGS: ScreeningFormStrings = {
  minAge: '18',
  maxAge: '65',
  minWeightKg: '50',
  minHemoglobinMale: '13',
  minHemoglobinFemale: '12.5',
  minSystolicBp: '90',
  maxSystolicBp: '180',
  minDiastolicBp: '60',
  maxDiastolicBp: '100',
  minPulse: '50',
  maxPulse: '100',
  minTempC: '36',
  maxTempC: '37.5',
};

const DEFAULT_LAB_FORM: LabFormState = {
  requireHivNegative: true,
  requireHbvNegative: true,
  requireHcvNegative: true,
  requireSyphilisNegative: true,
  requireMalariaNegative: true,
  requireVisualPass: true,
  defaultShelfLifeDays: '35',
  lowStockThreshold: '5',
};

type FieldErrorMap = Record<string, string>;

const SCREENING_NUMBER_FIELDS: ReadonlyArray<{
  key: keyof ScreeningFormStrings;
  label: string;
  step?: string;
  unit?: string;
}> = [
  { key: 'minAge', label: 'Minimum Donor Age', step: '1', unit: 'yrs' },
  { key: 'maxAge', label: 'Maximum Donor Age', step: '1', unit: 'yrs' },
  { key: 'minWeightKg', label: 'Minimum Weight', step: '0.5', unit: 'kg' },
  { key: 'minHemoglobinMale', label: 'Min Hemoglobin (Male)', step: '0.1', unit: 'g/dL' },
  { key: 'minHemoglobinFemale', label: 'Min Hemoglobin (Female)', step: '0.1', unit: 'g/dL' },
  { key: 'minSystolicBp', label: 'Min Systolic BP', step: '1', unit: 'mmHg' },
  { key: 'maxSystolicBp', label: 'Max Systolic BP', step: '1', unit: 'mmHg' },
  { key: 'minDiastolicBp', label: 'Min Diastolic BP', step: '1', unit: 'mmHg' },
  { key: 'maxDiastolicBp', label: 'Max Diastolic BP', step: '1', unit: 'mmHg' },
  { key: 'minPulse', label: 'Min Pulse', step: '1', unit: 'bpm' },
  { key: 'maxPulse', label: 'Max Pulse', step: '1', unit: 'bpm' },
  { key: 'minTempC', label: 'Min Temperature', step: '0.1', unit: '°C' },
  { key: 'maxTempC', label: 'Max Temperature', step: '0.1', unit: '°C' },
];

const LAB_CHECK_FIELDS: ReadonlyArray<{
  key:
    | 'requireHivNegative'
    | 'requireHbvNegative'
    | 'requireHcvNegative'
    | 'requireSyphilisNegative'
    | 'requireMalariaNegative'
    | 'requireVisualPass';
  label: string;
}> = [
  { key: 'requireHivNegative', label: 'Require HIV Non-Reactive' },
  { key: 'requireHbvNegative', label: 'Require Hepatitis B (HBV) Non-Reactive' },
  { key: 'requireHcvNegative', label: 'Require Hepatitis C (HCV) Non-Reactive' },
  { key: 'requireSyphilisNegative', label: 'Require Syphilis Non-Reactive' },
  { key: 'requireMalariaNegative', label: 'Require Malaria Negative' },
  { key: 'requireVisualPass', label: 'Require Visual Bag Inspection Pass' },
];

/**
 * Admin Clinical Standards configuration page for DonorScreeningStandard and LabTestStandard.
 */
export function AdminStandardsPage() {
  const queryClient = useQueryClient();
  const formHeadingId = useId();

  const [screeningForm, setScreeningForm] = useState<ScreeningFormStrings>(
    DEFAULT_SCREENING_STRINGS,
  );
  const [labForm, setLabForm] = useState<LabFormState>(DEFAULT_LAB_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap>({});
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const standardsQuery = useQuery({
    queryKey: ['admin', 'standards'],
    queryFn: () => adminApi.getStandards(),
  });

  useEffect(() => {
    if (!standardsQuery.data) return;
    const { screeningStandard, labStandard } = standardsQuery.data;
    setScreeningForm({
      minAge: String(screeningStandard.minAge),
      maxAge: String(screeningStandard.maxAge),
      minWeightKg: String(screeningStandard.minWeightKg),
      minHemoglobinMale: String(screeningStandard.minHemoglobinMale),
      minHemoglobinFemale: String(screeningStandard.minHemoglobinFemale),
      minSystolicBp: String(screeningStandard.minSystolicBp),
      maxSystolicBp: String(screeningStandard.maxSystolicBp),
      minDiastolicBp: String(screeningStandard.minDiastolicBp),
      maxDiastolicBp: String(screeningStandard.maxDiastolicBp),
      minPulse: String(screeningStandard.minPulse),
      maxPulse: String(screeningStandard.maxPulse),
      minTempC: String(screeningStandard.minTempC),
      maxTempC: String(screeningStandard.maxTempC),
    });
    setLabForm({
      requireHivNegative: labStandard.requireHivNegative,
      requireHbvNegative: labStandard.requireHbvNegative,
      requireHcvNegative: labStandard.requireHcvNegative,
      requireSyphilisNegative: labStandard.requireSyphilisNegative,
      requireMalariaNegative: labStandard.requireMalariaNegative,
      requireVisualPass: labStandard.requireVisualPass,
      defaultShelfLifeDays: String(labStandard.defaultShelfLifeDays),
      lowStockThreshold: String(labStandard.lowStockThreshold),
    });
  }, [standardsQuery.data]);

  const updateMutation = useMutation({
    mutationFn: adminApi.updateStandards,
    onSuccess: async (updated) => {
      queryClient.setQueryData(['admin', 'standards'], updated);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      setFieldErrors({});
      setBanner({
        tone: 'success',
        text: 'Clinical screening and lab standards updated. Subsequent nurse screenings and lab evaluations use the new thresholds.',
      });
    },
    onError: (err: unknown) => {
      setBanner({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save clinical standards.',
      });
    },
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBanner(null);

    const parsedNumber = (value: string): number =>
      value.trim() === '' ? Number.NaN : Number(value);

    const screeningPayload: UpdateDonorScreeningStandardInput = {
      minAge: parsedNumber(screeningForm.minAge),
      maxAge: parsedNumber(screeningForm.maxAge),
      minWeightKg: parsedNumber(screeningForm.minWeightKg),
      minHemoglobinMale: parsedNumber(screeningForm.minHemoglobinMale),
      minHemoglobinFemale: parsedNumber(screeningForm.minHemoglobinFemale),
      minSystolicBp: parsedNumber(screeningForm.minSystolicBp),
      maxSystolicBp: parsedNumber(screeningForm.maxSystolicBp),
      minDiastolicBp: parsedNumber(screeningForm.minDiastolicBp),
      maxDiastolicBp: parsedNumber(screeningForm.maxDiastolicBp),
      minPulse: parsedNumber(screeningForm.minPulse),
      maxPulse: parsedNumber(screeningForm.maxPulse),
      minTempC: parsedNumber(screeningForm.minTempC),
      maxTempC: parsedNumber(screeningForm.maxTempC),
    };

    const labPayload: UpdateLabTestStandardInput = {
      requireHivNegative: labForm.requireHivNegative,
      requireHbvNegative: labForm.requireHbvNegative,
      requireHcvNegative: labForm.requireHcvNegative,
      requireSyphilisNegative: labForm.requireSyphilisNegative,
      requireMalariaNegative: labForm.requireMalariaNegative,
      requireVisualPass: labForm.requireVisualPass,
      defaultShelfLifeDays: parsedNumber(labForm.defaultShelfLifeDays),
      lowStockThreshold: parsedNumber(labForm.lowStockThreshold),
    };

    const parsed = updateStandardsSchema.safeParse({
      screeningStandard: screeningPayload,
      labStandard: labPayload,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrorMap = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      if (firstKey) {
        document.getElementById(`std-${firstKey}`)?.focus();
      }
      return;
    }

    setFieldErrors({});
    await updateMutation.mutateAsync(parsed.data);
  };

  const inputClass =
    'min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-rose-400';

  const latestAudit = standardsQuery.data?.screeningStandard;

  return (
    <AppShell
      title="Clinical Standards Configuration"
      subtitle="Configure donor eligibility ranges, lab safety gates, shelf life, and low-stock thresholds."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Evidence-Based Clinical Safeguards"
          message="Changes saved here immediately guide Nurse donor eligibility evaluations and Lab safety releases across the blood bank."
          metricLabel={
            latestAudit?.updatedByName
              ? `Last updated by ${latestAudit.updatedByName}`
              : 'Active Standards'
          }
        />

        {standardsQuery.isError ? (
          <Alert tone="error">
            {standardsQuery.error instanceof ApiError
              ? standardsQuery.error.message
              : 'Unable to load current standards.'}
          </Alert>
        ) : null}

        {banner ? <Alert tone={banner.tone}>{banner.text}</Alert> : null}

        <form
          method="post"
          noValidate
          aria-labelledby={formHeadingId}
          onSubmit={handleSubmit}
          className="space-y-6"
        >
          <Card>
            <CardHeader>
              <CardTitle id={formHeadingId}>Donor Screening Standards</CardTitle>
              <CardDescription>
                Define acceptable age, weight, hemoglobin, blood pressure, pulse, and temperature
                thresholds. Minimum bounds must remain strictly lower than maximum bounds.
              </CardDescription>
            </CardHeader>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SCREENING_NUMBER_FIELDS.map((field) => {
                const errorPath = `screeningStandard.${field.key}`;
                const err = fieldErrors[errorPath];
                return (
                  <div key={field.key}>
                    <label
                      htmlFor={`std-${errorPath}`}
                      className="mb-1 flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      <span>{field.label}</span>
                      {field.unit ? (
                        <span className="text-slate-500 dark:text-slate-400">{field.unit}</span>
                      ) : null}
                    </label>
                    <input
                      id={`std-${errorPath}`}
                      type="number"
                      step={field.step ?? '1'}
                      value={screeningForm[field.key]}
                      onChange={(e) => {
                        setScreeningForm((prev) => ({ ...prev, [field.key]: e.target.value }));
                        if (err) {
                          setFieldErrors((prev) => {
                            const next = { ...prev };
                            delete next[errorPath];
                            return next;
                          });
                        }
                      }}
                      aria-invalid={err ? 'true' : 'false'}
                      aria-describedby={err ? `err-${errorPath}` : undefined}
                      className={inputClass}
                    />
                    {err ? (
                      <p
                        id={`err-${errorPath}`}
                        className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                      >
                        {err}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Lab Safety & Inventory Standards</CardTitle>
                  <CardDescription>
                    Control infectious-disease clearance rules, default red-cell shelf life, and
                    low-stock warning threshold.
                  </CardDescription>
                </div>
                <ShieldAlert
                  className="h-5 w-5 text-crimson-700 dark:text-rose-400"
                  aria-hidden="true"
                />
              </div>
            </CardHeader>

            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {LAB_CHECK_FIELDS.map((item) => (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200"
                  >
                    <input
                      type="checkbox"
                      checked={labForm[item.key]}
                      onChange={(e) =>
                        setLabForm((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-crimson-700"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="std-labStandard.defaultShelfLifeDays"
                    className="mb-1 block text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    Default Shelf Life (days)
                  </label>
                  <input
                    id="std-labStandard.defaultShelfLifeDays"
                    type="number"
                    step="1"
                    value={labForm.defaultShelfLifeDays}
                    onChange={(e) => {
                      setLabForm((prev) => ({ ...prev, defaultShelfLifeDays: e.target.value }));
                      if (fieldErrors['labStandard.defaultShelfLifeDays']) {
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next['labStandard.defaultShelfLifeDays'];
                          return next;
                        });
                      }
                    }}
                    aria-invalid={fieldErrors['labStandard.defaultShelfLifeDays'] ? 'true' : 'false'}
                    aria-describedby={
                      fieldErrors['labStandard.defaultShelfLifeDays']
                        ? 'err-labStandard.defaultShelfLifeDays'
                        : undefined
                    }
                    className={inputClass}
                  />
                  {fieldErrors['labStandard.defaultShelfLifeDays'] ? (
                    <p
                      id="err-labStandard.defaultShelfLifeDays"
                      className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                    >
                      {fieldErrors['labStandard.defaultShelfLifeDays']}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="std-labStandard.lowStockThreshold"
                    className="mb-1 block text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    Low Stock Alert Threshold (units)
                  </label>
                  <input
                    id="std-labStandard.lowStockThreshold"
                    type="number"
                    step="1"
                    value={labForm.lowStockThreshold}
                    onChange={(e) => {
                      setLabForm((prev) => ({ ...prev, lowStockThreshold: e.target.value }));
                      if (fieldErrors['labStandard.lowStockThreshold']) {
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next['labStandard.lowStockThreshold'];
                          return next;
                        });
                      }
                    }}
                    aria-invalid={fieldErrors['labStandard.lowStockThreshold'] ? 'true' : 'false'}
                    aria-describedby={
                      fieldErrors['labStandard.lowStockThreshold']
                        ? 'err-labStandard.lowStockThreshold'
                        : undefined
                    }
                    className={inputClass}
                  />
                  {fieldErrors['labStandard.lowStockThreshold'] ? (
                    <p
                      id="err-labStandard.lowStockThreshold"
                      className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                    >
                      {fieldErrors['labStandard.lowStockThreshold']}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {latestAudit
                ? `Updated at ${latestAudit.updatedAt.slice(0, 16).replace('T', ' ')} UTC`
                : 'Loaded default clinical thresholds'}
            </p>
            <Button type="submit" disabled={updateMutation.isPending || standardsQuery.isLoading}>
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{updateMutation.isPending ? 'Saving Standards…' : 'Save Clinical Standards'}</span>
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

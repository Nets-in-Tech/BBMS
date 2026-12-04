import { useId, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  Gender,
  createScreeningSchema,
  donorDetailsStepSchema,
  logCollectionSchema,
  type PrintableBagLabelDTO,
  type ScreeningEvaluationResult,
} from '@bloodbank/shared';
import { ArrowLeft, ArrowRight, CheckCircle2, Droplet, RotateCcw, XCircle } from 'lucide-react';
import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ApiError, nurseApi } from '../../lib/api';
import { PrintableBagLabelCard } from './PrintableBagLabelCard';

interface ScreeningFormState {
  fullName: string;
  phone: string;
  nationalId: string;
  dateOfBirth: string;
  gender: Gender;
  address: string;
  preliminaryBloodType: '' | BloodType;
  weightKg: string;
  hemoglobin: string;
  systolicBp: string;
  diastolicBp: string;
  pulse: string;
  temperatureC: string;
  questionnairePassed: boolean;
}

const INITIAL_FORM_STATE: ScreeningFormState = {
  fullName: '',
  phone: '',
  nationalId: '',
  dateOfBirth: '',
  gender: Gender.MALE,
  address: '',
  preliminaryBloodType: '',
  weightKg: '',
  hemoglobin: '',
  systolicBp: '',
  diastolicBp: '',
  pulse: '',
  temperatureC: '',
  questionnairePassed: false,
};

type ScreeningFieldKey = keyof ScreeningFormState;
type FormFieldErrors = Partial<Record<ScreeningFieldKey, string>>;
type WizardStep = 1 | 2;

const STEP_ONE_FIELDS: readonly ScreeningFieldKey[] = [
  'fullName',
  'phone',
  'nationalId',
  'dateOfBirth',
  'gender',
  'address',
  'preliminaryBloodType',
];

function toOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return undefined;
  }
  const num = Number(trimmed);
  return Number.isNaN(num) ? undefined : num;
}

function buildDonorCandidate(state: ScreeningFormState) {
  return {
    fullName: state.fullName,
    phone: state.phone,
    nationalId: state.nationalId,
    dateOfBirth: state.dateOfBirth,
    gender: state.gender,
    address: state.address,
    preliminaryBloodType: state.preliminaryBloodType === '' ? undefined : state.preliminaryBloodType,
  };
}

function buildScreeningCandidate(state: ScreeningFormState) {
  return {
    ...buildDonorCandidate(state),
    weightKg: toOptionalNumber(state.weightKg),
    hemoglobin: toOptionalNumber(state.hemoglobin),
    systolicBp: toOptionalNumber(state.systolicBp),
    diastolicBp: toOptionalNumber(state.diastolicBp),
    pulse: toOptionalNumber(state.pulse),
    temperatureC: toOptionalNumber(state.temperatureC),
    questionnairePassed: state.questionnairePassed,
  };
}

/**
 * Collection Nurse two-step donor intake and screening workflow:
 * Step 1: Donor Details -> Next -> Step 2: Screening Vitals & Questionnaire,
 * with side-by-side step headers highlighting the active step in bold.
 */
export function NurseScreeningPage() {
  const queryClient = useQueryClient();
  const formHeadingId = useId();
  const fullNameRef = useRef<HTMLInputElement>(null);
  const weightInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [form, setForm] = useState<ScreeningFormState>(INITIAL_FORM_STATE);
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isScreening, setIsScreening] = useState(false);

  const [screeningResult, setScreeningResult] = useState<ScreeningEvaluationResult | null>(null);
  const [volumeMl, setVolumeMl] = useState<number>(450);
  const [isLoggingCollection, setIsLoggingCollection] = useState(false);
  const [bagLabel, setBagLabel] = useState<PrintableBagLabelDTO | null>(null);

  const updateField = <K extends ScreeningFieldKey>(key: K, value: ScreeningFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerError(null);
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const resetWorkflow = () => {
    setStep(1);
    setForm(INITIAL_FORM_STATE);
    setFieldErrors({});
    setServerError(null);
    setScreeningResult(null);
    setBagLabel(null);
    setVolumeMl(450);
    setTimeout(() => fullNameRef.current?.focus(), 0);
  };

  const handleNextStep = () => {
    setServerError(null);
    const parsed = donorDetailsStepSchema.safeParse(buildDonorCandidate(form));
    if (!parsed.success) {
      const nextErrors: FormFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as ScreeningFieldKey | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      const firstKey = Object.keys(nextErrors)[0];
      if (firstKey) {
        document.getElementById(`screening-${firstKey}`)?.focus();
      }
      return;
    }

    setStep(2);
    setTimeout(() => weightInputRef.current?.focus(), 0);
  };

  const handleBackStep = () => {
    setServerError(null);
    setStep(1);
    setTimeout(() => fullNameRef.current?.focus(), 0);
  };

  const handleScreeningSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 1) {
      handleNextStep();
      return;
    }

    setServerError(null);

    const parsed = createScreeningSchema.safeParse(buildScreeningCandidate(form));
    if (!parsed.success) {
      const nextErrors: FormFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as ScreeningFieldKey | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);

      const firstKey = Object.keys(nextErrors)[0] as ScreeningFieldKey | undefined;
      if (firstKey && STEP_ONE_FIELDS.includes(firstKey)) {
        setStep(1);
        setTimeout(() => document.getElementById(`screening-${firstKey}`)?.focus(), 0);
      } else if (firstKey) {
        document.getElementById(`screening-${firstKey}`)?.focus();
      }
      return;
    }

    setIsScreening(true);
    try {
      const result = await nurseApi.createScreening(parsed.data);
      setScreeningResult(result);
      await queryClient.invalidateQueries({ queryKey: ['nurse', 'dashboard'] });
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to evaluate donor screening. Please try again.');
      }
    } finally {
      setIsScreening(false);
    }
  };

  const handleLogCollection = async () => {
    if (!screeningResult) {
      return;
    }
    setServerError(null);
    const parsed = logCollectionSchema.safeParse({
      screeningId: screeningResult.screeningId,
      volumeMl,
    });
    if (!parsed.success) {
      setServerError(parsed.error.issues[0]?.message ?? 'Invalid collection volume');
      return;
    }

    setIsLoggingCollection(true);
    try {
      const label = await nurseApi.logCollection(parsed.data);
      setBagLabel(label);
      await queryClient.invalidateQueries({ queryKey: ['nurse', 'dashboard'] });
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to log collection. Please try again.');
      }
    } finally {
      setIsLoggingCollection(false);
    }
  };

  const inputClass =
    'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-rose-400 dark:focus:ring-rose-400/30';

  return (
    <AppShell
      title="Donor Intake & Screening"
      subtitle="Each donation visit records fresh donor information and verifies clinical eligibility."
    >
      <div className="space-y-6">
        <div className="print:hidden">
          <GoodDeedBanner
            title="Thank You for Welcoming Every Donor"
            message="Donor details stay linked to the blood unit for vein-to-vein traceability—no donor portal account needed."
            metricLabel="Clinical Screening"
          />
        </div>

        {serverError ? (
          <div className="print:hidden">
            <Alert tone="error">{serverError}</Alert>
          </div>
        ) : null}

        {bagLabel ? (
          <Card className="print:border-0 print:bg-white print:p-0 print:shadow-none">
            <div className="mb-5 print:hidden">
              <Alert tone="success" title="Collection Logged Successfully">
                Blood unit <span className="font-mono font-semibold">{bagLabel.bagCode}</span> has
                been queued for laboratory testing.
              </Alert>
            </div>

            <PrintableBagLabelCard label={bagLabel} />

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800 print:hidden">
              <Button variant="outline" onClick={resetWorkflow}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Insert New Donor</span>
              </Button>
            </div>
          </Card>
        ) : screeningResult ? (
          <Card className="print:hidden">
            {screeningResult.isEligible ? (
              <div className="space-y-5">
                <Alert tone="success" title="Can Donate — Donor Eligible">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      All vitals and screening criteria passed. Confirm collection volume to
                      generate the bag barcode label.
                    </span>
                  </div>
                </Alert>

                <div className="max-w-xs space-y-2">
                  <label
                    htmlFor="collection-volume"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Collection Volume (mL)
                  </label>
                  <select
                    id="collection-volume"
                    value={volumeMl}
                    onChange={(e) => setVolumeMl(Number(e.target.value))}
                    className={inputClass}
                  >
                    <option value={450}>450 mL (Standard Whole Blood)</option>
                    <option value={350}>350 mL (Low-Weight Standard)</option>
                    <option value={250}>250 mL (Partial Collection)</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button onClick={handleLogCollection} isLoading={isLoggingCollection}>
                    <Droplet className="h-4 w-4" aria-hidden="true" />
                    <span>{isLoggingCollection ? 'Logging Collection...' : 'Log Collection'}</span>
                  </Button>
                  <Button variant="outline" onClick={resetWorkflow}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Insert New Donor</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <Alert tone="error" title="Can't Donate — Donor Deferred">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-medium">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Failed screening criteria:</span>
                    </div>
                    <ul className="list-disc space-y-1 pl-5">
                      {screeningResult.deferralReasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                </Alert>

                <Button variant="outline" onClick={resetWorkflow}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Insert New Donor</span>
                </Button>
              </div>
            )}
          </Card>
        ) : (
          <Card className="print:hidden">
            <CardHeader>
              <CardTitle id={formHeadingId}>New Donor & Screening Assessment</CardTitle>
              <CardDescription>
                Complete donor details first, then proceed to screening vitals. Eligibility is
                computed server-side against current blood bank standards.
              </CardDescription>
            </CardHeader>

            {/* Side-by-side step titles with the active step emphasized in bold */}
            <nav aria-label="Screening steps" className="mb-6">
              <ol className="grid grid-cols-2 gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <li
                  aria-current={step === 1 ? 'step' : undefined}
                  className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm transition-colors ${
                    step === 1
                      ? 'border-crimson-700/40 bg-rose-50 font-bold text-crimson-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'border-slate-200 bg-stone-50 font-normal text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                      step === 1
                        ? 'bg-crimson-700 font-bold text-white dark:bg-rose-500'
                        : 'bg-slate-200 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    1
                  </span>
                  <span>Donor Details</span>
                </li>

                <li
                  aria-current={step === 2 ? 'step' : undefined}
                  className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm transition-colors ${
                    step === 2
                      ? 'border-crimson-700/40 bg-rose-50 font-bold text-crimson-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-300'
                      : 'border-slate-200 bg-stone-50 font-normal text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                      step === 2
                        ? 'bg-crimson-700 font-bold text-white dark:bg-rose-500'
                        : 'bg-slate-200 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    2
                  </span>
                  <span>Screening Vitals & Questionnaire</span>
                </li>
              </ol>
            </nav>

            <form
              method="post"
              noValidate
              aria-labelledby={formHeadingId}
              onSubmit={handleScreeningSubmit}
              className="space-y-6"
            >
              {step === 1 ? (
                <fieldset className="space-y-4">
                  <legend className="sr-only">Donor Details</legend>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="screening-fullName"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Full Name <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        ref={fullNameRef}
                        id="screening-fullName"
                        name="fullName"
                        type="text"
                        required
                        enterKeyHint="next"
                        value={form.fullName}
                        onChange={(e) => updateField('fullName', e.target.value)}
                        aria-invalid={fieldErrors.fullName ? 'true' : 'false'}
                        aria-describedby={fieldErrors.fullName ? 'err-fullName' : undefined}
                        className={inputClass}
                        placeholder="e.g. Jane Doe"
                      />
                      {fieldErrors.fullName ? (
                        <p id="err-fullName" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                          {fieldErrors.fullName}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-phone"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Phone Number <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-phone"
                        name="phone"
                        type="tel"
                        required
                        enterKeyHint="next"
                        value={form.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                        aria-invalid={fieldErrors.phone ? 'true' : 'false'}
                        aria-describedby={fieldErrors.phone ? 'err-phone' : undefined}
                        className={inputClass}
                        placeholder="e.g. +15551234567"
                      />
                      {fieldErrors.phone ? (
                        <p id="err-phone" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                          {fieldErrors.phone}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-dateOfBirth"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Date of Birth <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-dateOfBirth"
                        name="dateOfBirth"
                        type="date"
                        required
                        value={form.dateOfBirth}
                        onChange={(e) => updateField('dateOfBirth', e.target.value)}
                        aria-invalid={fieldErrors.dateOfBirth ? 'true' : 'false'}
                        aria-describedby={fieldErrors.dateOfBirth ? 'err-dateOfBirth' : undefined}
                        className={inputClass}
                      />
                      {fieldErrors.dateOfBirth ? (
                        <p
                          id="err-dateOfBirth"
                          className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                        >
                          {fieldErrors.dateOfBirth}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-nationalId"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        National ID (Optional)
                      </label>
                      <input
                        id="screening-nationalId"
                        name="nationalId"
                        type="text"
                        value={form.nationalId}
                        onChange={(e) => updateField('nationalId', e.target.value)}
                        className={inputClass}
                        placeholder="Optional ID reference"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <fieldset>
                      <legend className="mb-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                        Gender <span aria-hidden="true" className="text-crimson-700">*</span>
                      </legend>
                      <div className="flex flex-wrap gap-4 pt-1">
                        {[
                          { value: Gender.MALE, label: 'Male' },
                          { value: Gender.FEMALE, label: 'Female' },
                          { value: Gender.OTHER, label: 'Other' },
                        ].map((option) => (
                          <label
                            key={option.value}
                            className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800 dark:text-slate-200"
                          >
                            <input
                              type="radio"
                              name="gender"
                              value={option.value}
                              checked={form.gender === option.value}
                              onChange={() => updateField('gender', option.value)}
                              className="h-4 w-4"
                            />
                            <span>{option.label}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>

                    <div>
                      <label
                        htmlFor="screening-preliminaryBloodType"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Preliminary / Self-Reported Blood Type (Optional)
                      </label>
                      <select
                        id="screening-preliminaryBloodType"
                        name="preliminaryBloodType"
                        value={form.preliminaryBloodType}
                        onChange={(e) =>
                          updateField('preliminaryBloodType', e.target.value as '' | BloodType)
                        }
                        className={inputClass}
                      >
                        <option value="">Unknown (Confirm in Lab)</option>
                        {Object.values(BloodType).map((bt) => (
                          <option key={bt} value={bt}>
                            {BLOOD_TYPE_LABELS[bt]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="screening-address"
                      className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Address / Contact Notes (Optional)
                    </label>
                    <textarea
                      id="screening-address"
                      name="address"
                      rows={2}
                      value={form.address}
                      onChange={(e) => updateField('address', e.target.value)}
                      className={inputClass}
                      placeholder="Street or city"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <Button variant="outline" onClick={resetWorkflow}>
                      Clear Form
                    </Button>
                    <Button type="button" onClick={handleNextStep}>
                      <span>Next</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </fieldset>
              ) : (
                <fieldset className="space-y-4">
                  <legend className="sr-only">Screening Vitals & Questionnaire</legend>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="screening-weightKg"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Weight (kg) <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        ref={weightInputRef}
                        id="screening-weightKg"
                        name="weightKg"
                        type="number"
                        step="0.1"
                        required
                        value={form.weightKg}
                        onChange={(e) => updateField('weightKg', e.target.value)}
                        aria-invalid={fieldErrors.weightKg ? 'true' : 'false'}
                        aria-describedby={fieldErrors.weightKg ? 'err-weightKg' : undefined}
                        className={inputClass}
                        placeholder="e.g. 65"
                      />
                      {fieldErrors.weightKg ? (
                        <p id="err-weightKg" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                          {fieldErrors.weightKg}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-hemoglobin"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Hemoglobin (g/dL) <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-hemoglobin"
                        name="hemoglobin"
                        type="number"
                        step="0.1"
                        required
                        value={form.hemoglobin}
                        onChange={(e) => updateField('hemoglobin', e.target.value)}
                        aria-invalid={fieldErrors.hemoglobin ? 'true' : 'false'}
                        aria-describedby={fieldErrors.hemoglobin ? 'err-hemoglobin' : undefined}
                        className={inputClass}
                        placeholder="e.g. 14.0"
                      />
                      {fieldErrors.hemoglobin ? (
                        <p id="err-hemoglobin" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                          {fieldErrors.hemoglobin}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-temperatureC"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Temperature (°C) <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-temperatureC"
                        name="temperatureC"
                        type="number"
                        step="0.1"
                        required
                        value={form.temperatureC}
                        onChange={(e) => updateField('temperatureC', e.target.value)}
                        aria-invalid={fieldErrors.temperatureC ? 'true' : 'false'}
                        aria-describedby={fieldErrors.temperatureC ? 'err-temperatureC' : undefined}
                        className={inputClass}
                        placeholder="e.g. 36.7"
                      />
                      {fieldErrors.temperatureC ? (
                        <p
                          id="err-temperatureC"
                          className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                        >
                          {fieldErrors.temperatureC}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-systolicBp"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Systolic BP (mmHg) <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-systolicBp"
                        name="systolicBp"
                        type="number"
                        required
                        value={form.systolicBp}
                        onChange={(e) => updateField('systolicBp', e.target.value)}
                        aria-invalid={fieldErrors.systolicBp ? 'true' : 'false'}
                        aria-describedby={fieldErrors.systolicBp ? 'err-systolicBp' : undefined}
                        className={inputClass}
                        placeholder="e.g. 120"
                      />
                      {fieldErrors.systolicBp ? (
                        <p id="err-systolicBp" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                          {fieldErrors.systolicBp}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-diastolicBp"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Diastolic BP (mmHg) <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-diastolicBp"
                        name="diastolicBp"
                        type="number"
                        required
                        value={form.diastolicBp}
                        onChange={(e) => updateField('diastolicBp', e.target.value)}
                        aria-invalid={fieldErrors.diastolicBp ? 'true' : 'false'}
                        aria-describedby={fieldErrors.diastolicBp ? 'err-diastolicBp' : undefined}
                        className={inputClass}
                        placeholder="e.g. 80"
                      />
                      {fieldErrors.diastolicBp ? (
                        <p
                          id="err-diastolicBp"
                          className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                        >
                          {fieldErrors.diastolicBp}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="screening-pulse"
                        className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                      >
                        Pulse (bpm) <span aria-hidden="true" className="text-crimson-700">*</span>
                      </label>
                      <input
                        id="screening-pulse"
                        name="pulse"
                        type="number"
                        required
                        value={form.pulse}
                        onChange={(e) => updateField('pulse', e.target.value)}
                        aria-invalid={fieldErrors.pulse ? 'true' : 'false'}
                        aria-describedby={fieldErrors.pulse ? 'err-pulse' : undefined}
                        className={inputClass}
                        placeholder="e.g. 72"
                      />
                      {fieldErrors.pulse ? (
                        <p id="err-pulse" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                          {fieldErrors.pulse}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-stone-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                    <label className="inline-flex cursor-pointer items-start gap-3 text-sm text-slate-800 dark:text-slate-200">
                      <input
                        id="screening-questionnairePassed"
                        name="questionnairePassed"
                        type="checkbox"
                        checked={form.questionnairePassed}
                        onChange={(e) => updateField('questionnairePassed', e.target.checked)}
                        className="mt-0.5 h-4 w-4"
                      />
                      <span>
                        <strong className="font-semibold">Medical deferral questionnaire passed</strong>{' '}
                        — donor confirms no recent disqualifying illness, medication, tattoo, or
                        travel deferrals.
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <Button variant="outline" onClick={handleBackStep}>
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>Back</span>
                    </Button>
                    <div className="flex flex-wrap gap-3">
                      <Button variant="outline" onClick={resetWorkflow}>
                        Clear Form
                      </Button>
                      <Button type="submit" isLoading={isScreening}>
                        {isScreening ? 'Evaluating Screening...' : 'Evaluate Eligibility'}
                      </Button>
                    </div>
                  </div>
                </fieldset>
              )}
            </form>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

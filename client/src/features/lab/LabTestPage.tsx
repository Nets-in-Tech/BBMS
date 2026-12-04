import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import {
  BLOOD_TYPE_LABELS,
  BagStatus,
  BinaryTestResult,
  BloodType,
  ReactiveResult,
  discardBagSchema,
  submitLabTestSchema,
  type LabTestEvaluationDTO,
} from '@bloodbank/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ApiError, labApi } from '../../lib/api';

interface LabFormState {
  confirmedBloodType: '' | BloodType;
  hivResult: ReactiveResult;
  hbvResult: ReactiveResult;
  hcvResult: ReactiveResult;
  syphilisResult: ReactiveResult;
  malariaResult: BinaryTestResult;
  visualCheckPassed: boolean;
  notes: string;
}

const INITIAL_LAB_FORM: LabFormState = {
  confirmedBloodType: '',
  hivResult: ReactiveResult.NON_REACTIVE,
  hbvResult: ReactiveResult.NON_REACTIVE,
  hcvResult: ReactiveResult.NON_REACTIVE,
  syphilisResult: ReactiveResult.NON_REACTIVE,
  malariaResult: BinaryTestResult.NEGATIVE,
  visualCheckPassed: true,
  notes: '',
};

/**
 * Lab Technician testing, blood typing, safe release, and biohazard discard page.
 */
export function LabTestPage() {
  const { bagId } = useParams({ from: '/lab/bags/$bagId/test' });
  const queryClient = useQueryClient();
  const formHeadingId = useId();

  const bagQuery = useQuery({
    queryKey: ['lab', 'bag', bagId],
    queryFn: () => labApi.getBag(bagId),
  });

  const [form, setForm] = useState<LabFormState>(INITIAL_LAB_FORM);
  const [bloodTypeError, setBloodTypeError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submittedEval, setSubmittedEval] = useState<LabTestEvaluationDTO | null>(null);
  const [releasedStatus, setReleasedStatus] = useState<BagStatus | null>(null);
  const [discardedReason, setDiscardedReason] = useState<string | null>(null);
  const [discardReasonInput, setDiscardReasonInput] = useState(
    'Reactive screening / biohazard quarantine',
  );
  const [discardError, setDiscardError] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: labApi.submitTest,
    onSuccess: async (evaluation) => {
      setSubmittedEval(evaluation);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['lab'] });
    },
    onError: (error: unknown) => {
      setActionError(
        error instanceof ApiError ? error.message : 'Unable to submit lab test results.',
      );
    },
  });

  const releaseMutation = useMutation({
    mutationFn: (targetBagId: string) => labApi.releaseBag(targetBagId),
    onSuccess: async (released) => {
      setReleasedStatus(released.status);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['lab'] });
    },
    onError: (error: unknown) => {
      setActionError(error instanceof ApiError ? error.message : 'Unable to release blood bag.');
    },
  });

  const discardMutation = useMutation({
    mutationFn: ({ targetBagId, reason }: { targetBagId: string; reason: string }) =>
      labApi.discardBag(targetBagId, { reason }),
    onSuccess: async (discarded) => {
      setDiscardedReason(discarded.discardReason);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['lab'] });
    },
    onError: (error: unknown) => {
      setActionError(error instanceof ApiError ? error.message : 'Unable to discard blood bag.');
    },
  });

  const handleSubmitTest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBloodTypeError(null);
    setActionError(null);

    const parsed = submitLabTestSchema.safeParse({
      bloodBagId: bagId,
      confirmedBloodType: form.confirmedBloodType === '' ? undefined : form.confirmedBloodType,
      hivResult: form.hivResult,
      hbvResult: form.hbvResult,
      hcvResult: form.hcvResult,
      syphilisResult: form.syphilisResult,
      malariaResult: form.malariaResult,
      visualCheckPassed: form.visualCheckPassed,
      notes: form.notes,
    });

    if (!parsed.success) {
      const btIssue = parsed.error.issues.find((i) => i.path[0] === 'confirmedBloodType');
      if (btIssue) {
        setBloodTypeError('Confirmed ABO/Rh blood type is required.');
        document.getElementById('lab-confirmedBloodType')?.focus();
      } else {
        setActionError(parsed.error.issues[0]?.message ?? 'Please review lab test inputs.');
      }
      return;
    }

    await submitMutation.mutateAsync(parsed.data);
  };

  const handleDiscard = async () => {
    setDiscardError(null);
    setActionError(null);
    const parsed = discardBagSchema.safeParse({ reason: discardReasonInput });
    if (!parsed.success) {
      setDiscardError(parsed.error.issues[0]?.message ?? 'Discard reason is required');
      return;
    }
    await discardMutation.mutateAsync({ targetBagId: bagId, reason: parsed.data.reason });
  };

  const bag = bagQuery.data;
  const activeEval = submittedEval ?? bag?.labTest ?? null;
  const currentBagStatus =
    releasedStatus ?? (discardedReason ? BagStatus.DISCARDED : activeEval?.bagStatus ?? bag?.status);

  const inputClass =
    'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

  const reactiveFieldList: ReadonlyArray<{
    key: 'hivResult' | 'hbvResult' | 'hcvResult' | 'syphilisResult';
    label: string;
  }> = [
    { key: 'hivResult', label: 'HIV Screening' },
    { key: 'hbvResult', label: 'Hepatitis B (HBsAg)' },
    { key: 'hcvResult', label: 'Hepatitis C (Anti-HCV)' },
    { key: 'syphilisResult', label: 'Syphilis (RPR / TPPA)' },
  ];

  return (
    <AppShell
      title="Laboratory Testing & Blood Typing"
      subtitle="Verify infectious disease markers and confirm ABO/Rh blood group before inventory release."
    >
      <div className="space-y-6">
        <div>
          <Link
            to="/lab"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-crimson-700 hover:underline dark:text-rose-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Pending Lab Queue</span>
          </Link>
        </div>

        {bagQuery.isLoading ? (
          <Card>
            <p className="text-sm text-slate-600 dark:text-slate-300">Loading blood bag...</p>
          </Card>
        ) : bagQuery.isError || !bag ? (
          <Alert tone="error">Unable to load blood bag details.</Alert>
        ) : (
          <>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Unit Under Test
                  </p>
                  <p className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100">
                    {bag.bagCode}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span>
                    Donor Ref: <strong className="font-mono">{bag.donorRef}</strong>
                  </span>
                  <span>
                    Volume: <strong>{bag.volumeMl} mL</strong>
                  </span>
                  {bag.preliminaryBloodType ? (
                    <Badge tone="neutral">
                      Preliminary: {BLOOD_TYPE_LABELS[bag.preliminaryBloodType]}
                    </Badge>
                  ) : null}
                  <Badge
                    tone={
                      currentBagStatus === BagStatus.AVAILABLE
                        ? 'success'
                        : currentBagStatus === BagStatus.CONTAMINATED ||
                            currentBagStatus === BagStatus.DISCARDED
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {currentBagStatus?.replace('_', ' ')}
                  </Badge>
                </div>
              </div>
            </Card>

            {actionError ? <Alert tone="error">{actionError}</Alert> : null}

            {activeEval ? (
              <Card>
                {activeEval.isSafe ? (
                  <div className="space-y-5">
                    <Alert tone="success" title="Blood Status: Safe — Ready for Inventory">
                      <div className="flex flex-wrap items-center gap-2">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>
                          All infectious markers passed. Confirmed blood group:{' '}
                          <strong>{BLOOD_TYPE_LABELS[activeEval.confirmedBloodType]}</strong>.
                        </span>
                      </div>
                    </Alert>

                    {currentBagStatus === BagStatus.AVAILABLE ? (
                      <Alert tone="info">
                        Unit <span className="font-mono font-semibold">{bag.bagCode}</span> has been
                        released to <strong>Available Inventory</strong>.
                      </Alert>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          onClick={() => releaseMutation.mutate(bag.bagId)}
                          isLoading={releaseMutation.isPending}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {releaseMutation.isPending
                              ? 'Releasing...'
                              : 'Mark Safe / Release to Inventory'}
                          </span>
                        </Button>
                      </div>
                    )}

                    <div>
                      <Link
                        to="/lab"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Back to Queue</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <Alert tone="error" title="Blood Status: Contaminated — Quarantined">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 font-medium">
                          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                          <span>
                            This unit failed safety screening and is permanently locked out of
                            inventory circulation.
                          </span>
                        </div>
                        <ul className="list-disc space-y-1 pl-5">
                          {activeEval.problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                          ))}
                        </ul>
                      </div>
                    </Alert>

                    {currentBagStatus === BagStatus.DISCARDED ? (
                      <Alert tone="warning" title="Biohazard Discarded">
                        Unit marked as discarded ({discardedReason ?? 'Biohazard protocol'}).
                      </Alert>
                    ) : (
                      <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/50 p-4 dark:border-red-900/50 dark:bg-red-950/20">
                        <label
                          htmlFor="lab-discard-reason"
                          className="block text-sm font-medium text-slate-900 dark:text-slate-100"
                        >
                          Biohazard Discard Reason
                        </label>
                        <input
                          id="lab-discard-reason"
                          type="text"
                          value={discardReasonInput}
                          onChange={(e) => {
                            setDiscardReasonInput(e.target.value);
                            setDiscardError(null);
                          }}
                          className={inputClass}
                        />
                        {discardError ? (
                          <p className="text-xs font-medium text-red-600 dark:text-rose-400">
                            {discardError}
                          </p>
                        ) : null}
                        <Button
                          variant="danger"
                          onClick={handleDiscard}
                          isLoading={discardMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {discardMutation.isPending
                              ? 'Discarding...'
                              : 'Mark Biohazard / Discard'}
                          </span>
                        </Button>
                      </div>
                    )}

                    <div>
                      <Link
                        to="/lab"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Back to Queue</span>
                      </Link>
                    </div>
                  </div>
                )}
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle id={formHeadingId}>Lab Test & ABO/Rh Grouping Form</CardTitle>
                  <CardDescription>
                    All markers are evaluated server-side against active laboratory standards.
                  </CardDescription>
                </CardHeader>

                <form
                  method="post"
                  noValidate
                  aria-labelledby={formHeadingId}
                  onSubmit={handleSubmitTest}
                  className="space-y-6"
                >
                  <div className="max-w-sm">
                    <label
                      htmlFor="lab-confirmedBloodType"
                      className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Confirmed Blood Type (ABO / Rh){' '}
                      <span aria-hidden="true" className="text-crimson-700">*</span>
                    </label>
                    <select
                      id="lab-confirmedBloodType"
                      name="confirmedBloodType"
                      required
                      value={form.confirmedBloodType}
                      onChange={(e) => {
                        setForm((prev) => ({
                          ...prev,
                          confirmedBloodType: e.target.value as '' | BloodType,
                        }));
                        setBloodTypeError(null);
                      }}
                      aria-invalid={bloodTypeError ? 'true' : 'false'}
                      aria-describedby={bloodTypeError ? 'err-confirmedBloodType' : undefined}
                      className={inputClass}
                    >
                      <option value="">Select confirmed blood group...</option>
                      {Object.values(BloodType).map((bt) => (
                        <option key={bt} value={bt}>
                          {BLOOD_TYPE_LABELS[bt]}
                        </option>
                      ))}
                    </select>
                    {bloodTypeError ? (
                      <p
                        id="err-confirmedBloodType"
                        className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400"
                      >
                        {bloodTypeError}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {reactiveFieldList.map((item) => (
                      <fieldset
                        key={item.key}
                        className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                      >
                        <legend className="px-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                          {item.label}
                        </legend>
                        <div className="mt-2 flex gap-5">
                          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                            <input
                              type="radio"
                              name={item.key}
                              value={ReactiveResult.NON_REACTIVE}
                              checked={form[item.key] === ReactiveResult.NON_REACTIVE}
                              onChange={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  [item.key]: ReactiveResult.NON_REACTIVE,
                                }))
                              }
                            />
                            <span>Non-Reactive</span>
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                            <input
                              type="radio"
                              name={item.key}
                              value={ReactiveResult.REACTIVE}
                              checked={form[item.key] === ReactiveResult.REACTIVE}
                              onChange={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  [item.key]: ReactiveResult.REACTIVE,
                                }))
                              }
                            />
                            <span>Reactive</span>
                          </label>
                        </div>
                      </fieldset>
                    ))}

                    <fieldset className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                      <legend className="px-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        Malaria Screening
                      </legend>
                      <div className="mt-2 flex gap-5">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="malariaResult"
                            value={BinaryTestResult.NEGATIVE}
                            checked={form.malariaResult === BinaryTestResult.NEGATIVE}
                            onChange={() =>
                              setForm((prev) => ({
                                ...prev,
                                malariaResult: BinaryTestResult.NEGATIVE,
                              }))
                            }
                          />
                          <span>Negative</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="malariaResult"
                            value={BinaryTestResult.POSITIVE}
                            checked={form.malariaResult === BinaryTestResult.POSITIVE}
                            onChange={() =>
                              setForm((prev) => ({
                                ...prev,
                                malariaResult: BinaryTestResult.POSITIVE,
                              }))
                            }
                          />
                          <span>Positive</span>
                        </label>
                      </div>
                    </fieldset>

                    <fieldset className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                      <legend className="px-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        Visual / Hemolysis Inspection
                      </legend>
                      <div className="mt-2 flex gap-5">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="visualCheckPassed"
                            checked={form.visualCheckPassed === true}
                            onChange={() =>
                              setForm((prev) => ({ ...prev, visualCheckPassed: true }))
                            }
                          />
                          <span>Pass (Clear)</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="visualCheckPassed"
                            checked={form.visualCheckPassed === false}
                            onChange={() =>
                              setForm((prev) => ({ ...prev, visualCheckPassed: false }))
                            }
                          />
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                            Fail
                          </span>
                        </label>
                      </div>
                    </fieldset>
                  </div>

                  <div>
                    <label
                      htmlFor="lab-notes"
                      className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Laboratory Notes (Optional)
                    </label>
                    <textarea
                      id="lab-notes"
                      rows={2}
                      value={form.notes}
                      onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                      className={inputClass}
                      placeholder="Optional reagent lot or visual observation notes"
                    />
                  </div>

                  <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
                    <Button type="submit" isLoading={submitMutation.isPending}>
                      <FlaskConical className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {submitMutation.isPending ? 'Evaluating Results...' : 'Submit Lab Results'}
                      </span>
                    </Button>
                  </div>
                </form>
              </Card>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

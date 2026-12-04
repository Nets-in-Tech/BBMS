import { useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EmployeeRole,
  createEmployeeSchema,
  updateEmployeeSchema,
  type EmployeeDTO,
} from '@bloodbank/shared';
import { Eye, EyeOff, KeyRound, UserCheck, UserPlus, UserX } from 'lucide-react';
import { GoodDeedBanner } from '../../components/BloodBankGraphics';
import { AppShell } from '../../components/layout/AppShell';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { DataTable, type TableColumn } from '../../components/ui/DataTable';
import { ApiError, adminApi } from '../../lib/api';
import { ROLE_LABELS } from '../../lib/roleRoutes';

interface CreateEmployeeFormState {
  fullName: string;
  username: string;
  password: string;
  role: EmployeeRole;
}

const INITIAL_CREATE_STATE: CreateEmployeeFormState = {
  fullName: '',
  username: '',
  password: '',
  role: EmployeeRole.COLLECTION_NURSE,
};

type CreateFieldKey = keyof CreateEmployeeFormState;
type CreateFieldErrors = Partial<Record<CreateFieldKey, string>>;

/**
 * Admin staff management page: create employees for clinical roles,
 * update roles, activate/deactivate accounts, and reset passwords.
 */
export function AdminEmployeesPage() {
  const queryClient = useQueryClient();
  const formHeadingId = useId();
  const dialogTitleId = useId();
  const resetDialogRef = useRef<HTMLDialogElement>(null);

  const [form, setForm] = useState<CreateEmployeeFormState>(INITIAL_CREATE_STATE);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<CreateFieldErrors>({});
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<EmployeeDTO | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  const employeesQuery = useQuery({
    queryKey: ['admin', 'employees'],
    queryFn: () => adminApi.listEmployees(),
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createEmployee,
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] });
      setForm(INITIAL_CREATE_STATE);
      setFieldErrors({});
      setActionError(null);
      setActionSuccess(
        `Added ${created.fullName} (@${created.username}) as ${ROLE_LABELS[created.role]}.`,
      );
    },
    onError: (error: unknown) => {
      setActionSuccess(null);
      setActionError(
        error instanceof ApiError ? error.message : 'Unable to create employee right now.',
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Parameters<typeof adminApi.updateEmployee>[1] }) =>
      adminApi.updateEmployee(id, input),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'employees'] });
      setActionError(null);
      setActionSuccess(`Updated staff record for ${updated.fullName} (@${updated.username}).`);
    },
    onError: (error: unknown) => {
      setActionSuccess(null);
      setActionError(
        error instanceof ApiError ? error.message : 'Unable to update employee right now.',
      );
    },
  });

  const handleFieldChange = <K extends CreateFieldKey>(
    key: K,
    value: CreateEmployeeFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setActionError(null);
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionSuccess(null);
    setActionError(null);

    const parsed = createEmployeeSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrors: CreateFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as CreateFieldKey | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      const firstKey = Object.keys(nextErrors)[0];
      if (firstKey) {
        document.getElementById(`emp-${firstKey}`)?.focus();
      }
      return;
    }

    await createMutation.mutateAsync(parsed.data);
  };

  const openResetDialog = (employee: EmployeeDTO) => {
    setResetTarget(employee);
    setNewPassword('');
    setResetError(null);
    resetDialogRef.current?.showModal();
  };

  const closeResetDialog = () => {
    resetDialogRef.current?.close();
    setResetTarget(null);
    setNewPassword('');
    setResetError(null);
  };

  const handleResetPasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetTarget) {
      return;
    }
    const parsed = updateEmployeeSchema.safeParse({ password: newPassword });
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message ?? 'Password must be at least 8 characters');
      return;
    }

    try {
      await updateMutation.mutateAsync({ id: resetTarget.id, input: { password: newPassword } });
      closeResetDialog();
    } catch (error: unknown) {
      setResetError(error instanceof ApiError ? error.message : 'Unable to reset password.');
    }
  };

  const inputClass =
    'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-rose-400 dark:focus:ring-rose-400/30';

  const employees = employeesQuery.data ?? [];

  const columns: TableColumn<EmployeeDTO>[] = [
    {
      key: 'fullName',
      header: 'Staff Member',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">{row.fullName}</p>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">@{row.username}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <select
          aria-label={`Role for ${row.username}`}
          value={row.role}
          disabled={updateMutation.isPending}
          onChange={(e) => {
            setActionSuccess(null);
            void updateMutation.mutate({
              id: row.id,
              input: { role: e.target.value as EmployeeRole },
            });
          }}
          className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
          {Object.values(EmployeeRole).map((roleValue) => (
            <option key={roleValue} value={roleValue}>
              {ROLE_LABELS[roleValue]}
            </option>
          ))}
        </select>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'success' : 'danger'}>
          {row.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={updateMutation.isPending}
            onClick={() => {
              setActionSuccess(null);
              void updateMutation.mutate({
                id: row.id,
                input: { isActive: !row.isActive },
              });
            }}
          >
            {row.isActive ? (
              <>
                <UserX className="h-4 w-4" aria-hidden="true" />
                <span>Deactivate</span>
              </>
            ) : (
              <>
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Reactivate</span>
              </>
            )}
          </Button>
          <Button
            variant="outline"
            disabled={updateMutation.isPending}
            onClick={() => openResetDialog(row)}
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Reset Password</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AppShell
      title="Staff & Employees"
      subtitle="Add blood bank personnel, assign clinical roles, and manage account access."
    >
      <div className="space-y-6">
        <GoodDeedBanner
          title="Empowering Every Clinical Station"
          message="Create accounts for Collection Nurses, Lab Technicians, and Inventory Officials so each team works safely in its dedicated workspace."
          metricLabel={`${employees.filter((e) => e.isActive).length} active staff`}
        />

        {actionSuccess ? <Alert tone="success">{actionSuccess}</Alert> : null}
        {actionError ? <Alert tone="error">{actionError}</Alert> : null}

        <Card>
          <CardHeader>
            <CardTitle id={formHeadingId}>Add New Employee</CardTitle>
            <CardDescription>
              New staff accounts are active immediately and can sign in on the login page.
            </CardDescription>
          </CardHeader>

          <form
            method="post"
            noValidate
            aria-labelledby={formHeadingId}
            onSubmit={handleCreateSubmit}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="emp-fullName"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Full Name <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <input
                  id="emp-fullName"
                  name="fullName"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  aria-invalid={fieldErrors.fullName ? 'true' : 'false'}
                  aria-describedby={fieldErrors.fullName ? 'err-emp-fullName' : undefined}
                  className={inputClass}
                  placeholder="e.g. Alice Nurse"
                />
                {fieldErrors.fullName ? (
                  <p id="err-emp-fullName" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                    {fieldErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="emp-username"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Username <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <input
                  id="emp-username"
                  name="username"
                  type="text"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={form.username}
                  onChange={(e) => handleFieldChange('username', e.target.value)}
                  aria-invalid={fieldErrors.username ? 'true' : 'false'}
                  aria-describedby={fieldErrors.username ? 'err-emp-username' : undefined}
                  className={inputClass}
                  placeholder="e.g. nurse1"
                />
                {fieldErrors.username ? (
                  <p id="err-emp-username" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                    {fieldErrors.username}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="emp-password"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Initial Password <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <div className="relative">
                  <input
                    id="emp-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={form.password}
                    onChange={(e) => handleFieldChange('password', e.target.value)}
                    aria-invalid={fieldErrors.password ? 'true' : 'false'}
                    aria-describedby={fieldErrors.password ? 'err-emp-password' : undefined}
                    className={`${inputClass} pr-11`}
                    placeholder="Minimum 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide initial password' : 'Show initial password'}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-stone-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p id="err-emp-password" className="mt-1 text-xs font-medium text-red-600 dark:text-rose-400">
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="emp-role"
                  className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Role <span aria-hidden="true" className="text-crimson-700">*</span>
                </label>
                <select
                  id="emp-role"
                  name="role"
                  value={form.role}
                  onChange={(e) => handleFieldChange('role', e.target.value as EmployeeRole)}
                  className={inputClass}
                >
                  {Object.values(EmployeeRole).map((roleValue) => (
                    <option key={roleValue} value={roleValue}>
                      {ROLE_LABELS[roleValue]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" isLoading={createMutation.isPending}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{createMutation.isPending ? 'Adding Employee...' : 'Add Employee'}</span>
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Staff Directory</CardTitle>
            <CardDescription>
              Historical records stay intact when staff are deactivated. The last active
              administrator cannot be deactivated or demoted.
            </CardDescription>
          </CardHeader>

          {employeesQuery.isError ? (
            <Alert tone="error">Unable to load employee directory.</Alert>
          ) : (
            <DataTable
              caption="Blood bank staff directory"
              columns={columns}
              rows={employees}
              getRowKey={(row) => row.id}
              emptyMessage="No employees found."
            />
          )}
        </Card>

        <dialog
          ref={resetDialogRef}
          aria-labelledby={dialogTitleId}
          onCancel={(e) => {
            e.preventDefault();
            closeResetDialog();
          }}
          className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <h1 id={dialogTitleId} className="text-lg font-semibold">
            Reset Password {resetTarget ? `for @${resetTarget.username}` : ''}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Enter a new temporary password (minimum 8 characters).
          </p>

          <form onSubmit={handleResetPasswordSubmit} className="mt-4 space-y-4">
            {resetError ? <Alert tone="error">{resetError}</Alert> : null}

            <div>
              <label
                htmlFor="reset-new-password"
                className="mb-1 block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                New Password
              </label>
              <input
                id="reset-new-password"
                type="password"
                autoFocus
                required
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setResetError(null);
                }}
                className={inputClass}
                placeholder="Minimum 8 characters"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={closeResetDialog}>
                Cancel
              </Button>
              <Button type="submit" isLoading={updateMutation.isPending}>
                Save Password
              </Button>
            </div>
          </form>
        </dialog>
      </div>
    </AppShell>
  );
}

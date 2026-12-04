import { useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { EmployeeRole, loginSchema } from '@bloodbank/shared';
import {
  BloodDropletLogo,
  LoginDropletArtwork,
  ThemeToggle,
} from '../../components/BloodBankGraphics';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../lib/api';
import { getRoleHomePath } from '../../lib/roleRoutes';

interface LoginFieldErrors {
  username?: string;
  password?: string;
}

interface DemoEvaluatorAccount {
  role: EmployeeRole;
  label: string;
  username: string;
  password: string;
}

const DEMO_EVALUATOR_ACCOUNTS: readonly DemoEvaluatorAccount[] = [
  {
    role: EmployeeRole.ADMIN,
    label: 'Login as Admin',
    username: 'admin',
    password: 'ChangeMe123!',
  },
  {
    role: EmployeeRole.COLLECTION_NURSE,
    label: 'Login as Nurse',
    username: 'nurse.demo',
    password: 'NurseDemo123!',
  },
  {
    role: EmployeeRole.LAB_TECHNICIAN,
    label: 'Login as Lab Tech',
    username: 'lab.demo',
    password: 'LabDemo123!',
  },
  {
    role: EmployeeRole.INVENTORY_OFFICIAL,
    label: 'Login as Inventory Official',
    username: 'inventory.demo',
    password: 'InventoryDemo123!',
  },
];

function validateField(
  field: 'username' | 'password',
  values: { username: string; password: string },
): string | undefined {
  const result = loginSchema.safeParse(values);
  if (result.success) {
    return undefined;
  }
  return result.error.issues.find((issue) => issue.path[0] === field)?.message;
}

/**
 * Staff sign-in screen featuring blood-droplet visual identity,
 * Zod client validation, accessible error announcements, and Light/Dark theme toggle.
 */
export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const headingId = useId();
  const usernameId = useId();
  const passwordId = useId();
  const usernameErrorId = useId();
  const passwordErrorId = useId();

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState<{ username: boolean; password: boolean }>({
    username: false,
    password: false,
  });
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeDemoRole, setActiveDemoRole] = useState<EmployeeRole | null>(null);

  const handleBlur = (field: 'username' | 'password') => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateField(field, { username, password });
    setFieldErrors((prev) => ({ ...prev, [field]: err }));
  };

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    setServerError(null);
    if (touched.username && fieldErrors.username) {
      const err = validateField('username', { username: value, password });
      setFieldErrors((prev) => ({ ...prev, username: err }));
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    setServerError(null);
    if (touched.password && fieldErrors.password) {
      const err = validateField('password', { username, password: value });
      setFieldErrors((prev) => ({ ...prev, password: err }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);

    const parsed = loginSchema.safeParse({ username, password });
    if (!parsed.success) {
      const nextErrors: LoginFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'username' && !nextErrors.username) {
          nextErrors.username = issue.message;
        }
        if (key === 'password' && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
      }
      setTouched({ username: true, password: true });
      setFieldErrors(nextErrors);

      if (nextErrors.username) {
        usernameRef.current?.focus();
      } else if (nextErrors.password) {
        passwordRef.current?.focus();
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(parsed.data);
      await navigate({ to: getRoleHomePath(user.role) });
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async (account: DemoEvaluatorAccount) => {
    setServerError(null);
    setFieldErrors({});
    setIsSubmitting(true);
    setActiveDemoRole(account.role);
    try {
      const user = await login({
        username: account.username,
        password: account.password,
      });
      await navigate({ to: getRoleHomePath(user.role) });
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in with the demo account right now.');
      }
    } finally {
      setIsSubmitting(false);
      setActiveDemoRole(null);
    }
  };

  return (
    <div className="relative min-h-screen bg-stone-50 px-4 py-8 dark:bg-slate-950 sm:px-6">
      {/* Soft top-right ambient droplet glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-gradient-to-b from-rose-100/50 to-transparent dark:from-rose-950/20"
      />

      <div className="relative mx-auto flex max-w-5xl flex-col gap-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BloodDropletLogo className="h-8 w-8" />
            <span className="text-base font-bold text-slate-900 dark:text-slate-100">
              VitalDrop
            </span>
          </div>
          <ThemeToggle />
        </div>

        <div className="grid items-stretch gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <LoginDropletArtwork />
          </div>

          <div className="lg:col-span-6">
            <section className="flex h-full flex-col justify-center rounded-2xl border border-rose-200/80 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-6 space-y-1">
                <h1
                  id={headingId}
                  className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
                >
                  Staff Sign In
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Authorized blood bank personnel only. Enter your staff credentials to continue.
                </p>
              </div>

              {serverError ? (
                <Alert tone="error" className="mb-5">
                  {serverError}
                </Alert>
              ) : null}

              <form
                method="post"
                noValidate
                aria-labelledby={headingId}
                onSubmit={handleSubmit}
                className="space-y-5"
              >
                <div>
                  <label
                    htmlFor={usernameId}
                    className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Username <span aria-hidden="true" className="text-crimson-700">*</span>
                  </label>
                  <div className="relative">
                    <User
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      ref={usernameRef}
                      id={usernameId}
                      name="username"
                      type="text"
                      required
                      autoComplete="username"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      value={username}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      onBlur={() => handleBlur('username')}
                      aria-invalid={fieldErrors.username ? 'true' : 'false'}
                      aria-describedby={fieldErrors.username ? usernameErrorId : undefined}
                      className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-rose-400 dark:focus:ring-rose-400/30"
                      placeholder="e.g. nurse1"
                    />
                  </div>
                  {fieldErrors.username ? (
                    <p
                      id={usernameErrorId}
                      className="mt-1.5 text-xs font-medium text-red-600 dark:text-rose-400"
                    >
                      {fieldErrors.username}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor={passwordId}
                    className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Password <span aria-hidden="true" className="text-crimson-700">*</span>
                  </label>
                  <div className="relative">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      ref={passwordRef}
                      id={passwordId}
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      enterKeyHint="done"
                      value={password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      onBlur={() => handleBlur('password')}
                      aria-invalid={fieldErrors.password ? 'true' : 'false'}
                      aria-describedby={fieldErrors.password ? passwordErrorId : undefined}
                      className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-crimson-700 focus:outline-none focus:ring-2 focus:ring-crimson-700/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-rose-400 dark:focus:ring-rose-400/30"
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-stone-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password ? (
                    <p
                      id={passwordErrorId}
                      className="mt-1.5 text-xs font-medium text-red-600 dark:text-rose-400"
                    >
                      {fieldErrors.password}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" isLoading={isSubmitting && !activeDemoRole} className="w-full">
                  {isSubmitting && !activeDemoRole ? 'Signing in...' : 'Sign In'}
                </Button>
              </form>

              <div className="mt-6 rounded-xl border border-rose-200/80 bg-stone-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Demo Access (Capstone Evaluators)
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Sign directly into any clinical or oversight workspace with seeded evaluator
                  accounts.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DEMO_EVALUATOR_ACCOUNTS.map((account) => (
                    <Button
                      key={account.role}
                      type="button"
                      variant="outline"
                      disabled={isSubmitting}
                      isLoading={isSubmitting && activeDemoRole === account.role}
                      onClick={() => void handleDemoLogin(account)}
                      className="min-h-[40px] w-full text-xs"
                    >
                      {account.label}
                    </Button>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

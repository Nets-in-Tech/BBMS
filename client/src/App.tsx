import { BLOOD_TYPE_LABELS, BloodType } from '@bloodbank/shared';

export function App() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-xl border border-rose-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-semibold text-crimson-700 dark:text-rose-400">
          Blood Bank Management System
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Phase 1 workspace initialized. Universal donor reference: {BLOOD_TYPE_LABELS[BloodType.O_NEG]}
        </p>
      </div>
    </main>
  );
}

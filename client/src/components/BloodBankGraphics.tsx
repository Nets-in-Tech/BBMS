import { HeartHandshake, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

/**
 * Clean geometric blood-droplet brand mark with subtle internal shine.
 */
export function BloodDropletLogo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M20 4C20 4 8.5 17.1 8.5 25.5C8.5 31.85 13.65 37 20 37C26.35 37 31.5 31.85 31.5 25.5C31.5 17.1 20 4 20 4Z"
        className="fill-crimson-700 dark:fill-rose-500"
      />
      <path
        d="M15.2 21.5C13.9 23.6 13.6 26.2 14.5 28.4"
        stroke="white"
        strokeOpacity="0.7"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M15.5 26.2H18L19.4 23.4L21.3 28.6L22.7 26.2H24.8"
        stroke="white"
        strokeOpacity="0.92"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Tasteful blood-droplet-inspired artwork panel for the login screen.
 */
export function LoginDropletArtwork() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 via-white to-crimson-50 p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/30">
      {/* Subtle decorative droplet watermark */}
      <svg
        viewBox="0 0 200 240"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -bottom-10 h-60 w-52 opacity-[0.08] dark:opacity-[0.12]"
      >
        <path
          d="M100 12C100 12 24 98 24 152C24 194 58 228 100 228C142 228 176 194 176 152C176 98 100 12 100 12Z"
          className="fill-crimson-700 dark:fill-rose-400"
        />
      </svg>

      <div className="relative z-10 flex flex-col justify-between gap-8">
        <div className="flex items-center gap-3">
          <BloodDropletLogo className="h-11 w-11" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-crimson-700 dark:text-rose-400">
              VitalDrop Clinical Suite
            </p>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Blood Bank Operations
            </h2>
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-2xl font-semibold leading-snug text-slate-900 dark:text-slate-100">
            Every verified unit connects a generous donor to a patient in need.
          </p>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Unified vein-to-vein traceability from donor screening and barcode labeling to
            laboratory verification and FEFO inventory dispatch.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 pt-2">
          {[
            { label: 'Screen & Label', step: '01' },
            { label: 'Lab Verify', step: '02' },
            { label: 'FEFO Dispatch', step: '03' },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-rose-200/70 bg-white/80 p-3 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full bg-crimson-700 dark:bg-rose-400" />
                <span className="text-xs font-semibold text-crimson-700 dark:text-rose-400">
                  {item.step}
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Subtle, encouraging good-deed / donation impression banner for role dashboards.
 */
export function GoodDeedBanner({
  title,
  message,
  metricLabel,
}: {
  title: string;
  message: string;
  metricLabel?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-rose-200/80 bg-gradient-to-r from-rose-50/90 via-white to-stone-50 px-5 py-4 dark:border-slate-800 dark:from-rose-950/25 dark:via-slate-900 dark:to-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-crimson-700/10 text-crimson-700 dark:bg-rose-500/15 dark:text-rose-400">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{message}</p>
          </div>
        </div>
        {metricLabel ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-crimson-800 dark:border-rose-900/60 dark:bg-slate-950 dark:text-rose-300">
            <span className="h-2 w-2 rounded-full bg-crimson-600 dark:bg-rose-400" />
            {metricLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Accessible Light/Dark theme toggle button synchronized with ThemeContext.
 */
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      {isDark ? (
        <>
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span>Light</span>
        </>
      ) : (
        <>
          <Moon className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <span>Dark</span>
        </>
      )}
    </button>
  );
}

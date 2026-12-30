import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { toggleTheme } from '@/features/studio/store/editorUiSlice';
import { Button } from '@/shared/ui/Button';
import { FroggieLogo } from '@/shared/ui/FroggieLogo';
import { cn } from '@/shared/utils/cn';

interface AuthCardShellProps {
  title: string;
  subtitle: string;
  activeTab?: 'login' | 'signup';
  redirectQuery?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardShell({
  title,
  subtitle,
  activeTab,
  redirectQuery,
  children,
  footer,
}: AuthCardShellProps) {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const querySuffix = redirectQuery ? `?redirect=${encodeURIComponent(redirectQuery)}` : '';

  return (
    <div className="flex-1 min-h-screen flex flex-col lg:flex-row bg-light-surface-container-lowest dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      {/* Left 50% Froggie Brand Showcase Panel */}
      <aside
        aria-label="Froggie Brand Showcase"
        className="hidden lg:flex lg:w-1/2 xl:w-[48%] flex-col justify-between p-8 xl:p-12 bg-dark-background text-dark-on-surface border-r border-dark-outline-variant/40 relative overflow-hidden shrink-0"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(98,223,125,0.16),transparent_62%)]"
        />

        <div className="relative z-10">
          <FroggieLogo to="/" inverted />
        </div>

        <div className="relative z-10 flex flex-col items-center text-center max-w-md mx-auto my-auto py-6 gap-5">
          <img
            src="/auth-frog.png"
            alt="Froggie AI Smart Studio Mascot"
            width={607}
            height={1080}
            className="w-64 xl:w-72 2xl:w-80 max-h-[60vh] h-auto object-contain drop-shadow-[0_24px_44px_rgba(98,223,125,0.32)] select-none"
          />

          <h2 className="font-display text-display-lg tracking-tight text-white">
            Build resumes that <span className="text-dark-primary">stand out.</span>
          </h2>
        </div>

        <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between text-[12px] font-label text-dark-on-surface-variant">
          <span>LaTeX • ATS Checker • Interview Studio</span>
          <span className="text-dark-primary font-semibold">Verified Cloud Workspace</span>
        </div>
      </aside>

      {/* Right 50% Clean Form Workspace Panel (Light & Dark Theme Aware) */}
      <div className="flex-1 flex flex-col min-w-0 bg-light-surface-container-lowest dark:bg-dark-surface">
        {/* Top Utility Header */}
        <div className="flex items-center justify-between lg:justify-end gap-3 px-5 sm:px-8 pt-5">
          <div className="lg:hidden">
            <FroggieLogo to="/" compact />
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-label-md font-label text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Home</span>
            </Link>
            <Button
              variant="icon"
              icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
              aria-label="Toggle light and dark mode"
              onClick={() => dispatch(toggleTheme())}
            />
          </div>
        </div>

        {/* Centered Auth Form Container */}
        <div className="flex-1 flex items-center justify-center px-5 sm:px-10 py-6">
          <div className="w-full max-w-[420px] flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-headline text-[24px] leading-tight font-bold text-light-on-surface dark:text-dark-on-surface">
                  {title}
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  {subtitle}
                </p>
              </div>
              <img
                src="/auth-frog.png"
                alt="Froggie Mascot"
                width={607}
                height={1080}
                className="w-20 h-auto object-contain shrink-0 lg:hidden select-none"
              />
            </div>

            {activeTab && (
              <nav
                aria-label="Authentication mode"
                className="flex items-center gap-5 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60"
              >
                <Link
                  to={`/login${querySuffix}`}
                  className={cn(
                    'pb-2.5 text-label-lg font-label border-b-2 -mb-px transition-colors',
                    activeTab === 'login'
                      ? 'border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                      : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                  )}
                >
                  Sign In
                </Link>
                <Link
                  to={`/signup${querySuffix}`}
                  className={cn(
                    'pb-2.5 text-label-lg font-label border-b-2 -mb-px transition-colors',
                    activeTab === 'signup'
                      ? 'border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-semibold'
                      : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                  )}
                >
                  Create Account
                </Link>
              </nav>
            )}

            <div className="flex flex-col gap-4">{children}</div>

            {footer ? (
              <div className="pt-2 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {footer}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

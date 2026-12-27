import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store';
import { toggleTheme } from '../../store/slices/editorUiSlice';
import { Button } from '../common/Button';
import { FrogMascot } from '../common/FrogMascot';
import { FroggieLogo } from '../resume/FroggieLogo';
import { cn } from '../../utils/cn';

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
          <FroggieLogo inverted />
        </div>

        <div className="relative z-10 flex flex-col items-center text-center max-w-md mx-auto my-auto py-8 gap-5">
          <FrogMascot
            label="Froggie AI Smart Studio Mascot"
            className="w-56 xl:w-64 drop-shadow-[0_18px_42px_rgba(98,223,125,0.24)]"
          />

          <div className="flex flex-col gap-2">
            <h2 className="font-display text-display-lg tracking-tight text-white">
              Build resumes that <span className="text-dark-primary">stand out.</span>
            </h2>
            <p className="font-body text-body-md text-dark-on-surface-variant leading-relaxed">
              ATS-compliant LaTeX resumes &amp; cover letters, instant JD tailoring, and proctored AI mock interviews engineered for modern hiring.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-dark-primary/12 border border-dark-primary/40 text-dark-primary font-label text-label-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-dark-primary" aria-hidden="true" />
              ATS Parameter Ready
            </span>
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/15 text-dark-on-surface font-label text-label-sm">
              AI LaTeX Studio
            </span>
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/15 text-dark-on-surface font-label text-label-sm">
              AI Mock Interviewer
            </span>
          </div>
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
            <FroggieLogo compact />
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/resume"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-label-md font-label text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>Studio</span>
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
              <FrogMascot className="w-20 shrink-0 lg:hidden" />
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

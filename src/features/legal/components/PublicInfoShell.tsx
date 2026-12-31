import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { HomeFooter } from '@/features/home/components/HomeFooter';
import { HomeNavbar } from '@/features/home/components/HomeNavbar';
import { toggleTheme } from '@/features/studio/store/editorUiSlice';

interface PublicInfoShellProps {
  badge: string;
  title: string;
  subtitle: string;
  lastUpdated?: string;
  children: ReactNode;
}

/**
 * Shared public editorial page wrapper with sticky landing header and footer
 * used for Privacy Policy, Terms of Service, About, and Contact routes.
 */
export function PublicInfoShell({
  badge,
  title,
  subtitle,
  lastUpdated,
  children,
}: PublicInfoShellProps) {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface overflow-x-clip">
      <HomeNavbar
        isAuthenticated={isAuthenticated}
        user={user}
        theme={theme}
        onToggleTheme={() => dispatch(toggleTheme())}
      />

      <main className="flex-1">
        <article className="max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="mb-8 pb-6 border-b border-light-outline-variant/65 dark:border-dark-outline-variant/65">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline underline-offset-4"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Home</span>
              </Link>
              {lastUpdated ? (
                <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Last updated: {lastUpdated}
                </span>
              ) : null}
            </div>

            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-label text-[11px] font-semibold uppercase tracking-[0.14em]">
              {badge}
            </span>
            <h1 className="mt-3 font-display text-[32px] sm:text-[42px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface leading-[1.12]">
              {title}
            </h1>
            <p className="mt-3 font-body text-body-md sm:text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {subtitle}
            </p>
          </div>

          <div className="space-y-8 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            {children}
          </div>
        </article>
      </main>

      <HomeFooter isAuthenticated={isAuthenticated} />
    </div>
  );
}

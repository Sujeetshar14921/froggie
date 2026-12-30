import { Link } from 'react-router-dom';
import type { AuthUser } from '@/features/auth/types';
import { Button } from '@/shared/ui/Button';
import { UserAvatar } from '@/shared/ui/UserAvatar';
import { FroggieLogo } from '@/shared/ui/FroggieLogo';

interface HomeNavbarProps {
  isAuthenticated: boolean;
  user: AuthUser | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

/**
 * Sticky frosted navigation header for the landing page.
 */
export function HomeNavbar({
  isAuthenticated,
  user,
  theme,
  onToggleTheme,
}: HomeNavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-light-outline-variant/55 dark:border-dark-outline-variant/55 bg-light-surface/80 dark:bg-dark-surface/80 backdrop-blur-md">
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex-1 flex items-center justify-start min-w-0">
          <FroggieLogo to="/" className="hidden sm:flex" />
          <FroggieLogo to="/" compact className="flex sm:hidden" />
        </div>

        <nav
          aria-label="Primary landing navigation"
          className="flex items-center justify-center gap-4 sm:gap-8 shrink-0 font-label text-[12px] sm:text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
        >
          <a
            href="#features"
            className="font-semibold text-light-primary dark:text-dark-primary whitespace-nowrap transition-colors"
          >
            Features
          </a>
          <a
            href="#workflow"
            className="whitespace-nowrap hover:text-light-primary dark:hover:text-dark-primary transition-colors"
          >
            Workflow
          </a>
          <a
            href="#feedback"
            className="whitespace-nowrap hover:text-light-primary dark:hover:text-dark-primary transition-colors"
          >
            Feedback
          </a>
        </nav>

        <div className="flex-1 flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0">
          <Button
            variant="icon"
            icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
            aria-label="Toggle light and dark mode"
            onClick={onToggleTheme}
          />

          {isAuthenticated && user ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 sm:gap-2 pl-1.5 pr-2.5 sm:pr-3.5 py-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary transition-colors font-label text-label-sm sm:text-label-md"
            >
              <UserAvatar user={user} size="xs" />
              <span className="hidden sm:inline">Dashboard</span>
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-[12px] sm:text-label-md font-semibold hover:opacity-95 shadow-sm transition-opacity whitespace-nowrap"
            >
              <span>Login</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { toggleTheme } from '@/features/studio/store/editorUiSlice';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';
import { UserAvatar } from '@/shared/ui/UserAvatar';
import { FroggieLogo } from '@/shared/ui/FroggieLogo';

interface WorkspaceNavbarProps {
  rightReserveClassName?: string;
}

export function WorkspaceNavbar({ rightReserveClassName }: WorkspaceNavbarProps) {
  const dispatch = useAppDispatch();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const theme = useAppSelector((state) => state.editorUi.theme);

  return (
    <header className="sticky top-0 z-30 border-b border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface/85 dark:bg-dark-surface/85 backdrop-blur-md shrink-0">
      <div
        className={cn(
          'max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-3',
          rightReserveClassName,
        )}
      >
        <div className="flex items-center min-w-0">
          <FroggieLogo to={isAuthenticated ? '/dashboard' : '/'} compact />
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Button
            variant="icon"
            icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
            aria-label="Toggle light and dark mode"
            onClick={() => dispatch(toggleTheme())}
          />

          {isAuthenticated && user ? (
            <Link
              to="/settings"
              title="Settings & Profile"
              className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary transition-colors font-label text-label-sm"
            >
              <UserAvatar user={user} size="xs" />
              <span className="hidden md:inline max-w-[110px] truncate">{user.name}</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                settings
              </span>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-2.5 py-1.5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface"
              >
                Sign in
              </Link>
              <Link
                to="/resume"
                className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-95"
              >
                Studio
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

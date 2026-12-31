import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { DEFAULT_ENTRY_FILE } from '@/features/studio/utils/latexProject';
import { clearResumeMemoryCaches } from '@/features/studio/api/resumeStorageService';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useLogoutSessionMutation } from '@/features/auth/api/authApi';
import { baseApi } from '@/shared/api/baseApi';
import { useListJobsQuery } from '@/features/jobs/api/jobsApi';
import { signOut } from '@/features/auth/store/authSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import { cn } from '@/shared/utils/cn';
import { WorkspaceNavbar } from './WorkspaceNavbar';

interface WorkspaceShellProps {
  activeResumeId?: string;
  rightReserveClassName?: string;
  fullBleed?: boolean;
  hideNavbar?: boolean;
  children: ReactNode;
}

interface RailNavItem {
  id: string;
  label: string;
  icon: string;
  to: string;
  active: boolean;
  badge: number;
}

export function WorkspaceShell({
  activeResumeId = DEFAULT_RESUME_ID,
  rightReserveClassName,
  fullBleed = false,
  hideNavbar = false,
  children,
}: WorkspaceShellProps) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { data: jobsData } = useListJobsQuery(undefined, { skip: !isAuthenticated });
  const totalJobsCount = jobsData?.summary.totalApplications ?? 0;

  const [logoutSession] = useLogoutSessionMutation();

  const studioEntryFile = useAppSelector((state) =>
    state.resumeHistory.present.id === activeResumeId
      ? state.resumeHistory.present.entryFile || DEFAULT_ENTRY_FILE
      : DEFAULT_ENTRY_FILE,
  );
  const studioUrl = `/resume?id=${encodeURIComponent(activeResumeId || DEFAULT_RESUME_ID)}&file=${encodeURIComponent(studioEntryFile)}`;

  const handleSignOut = async () => {
    try {
      await logoutSession().unwrap();
    } catch {
      // Proceed cleanly even if backend logout request fails
    }
    clearResumeMemoryCaches();
    dispatch(signOut());
    dispatch(baseApi.util.resetApiState());
    dispatch(showToast({ message: 'Signed out.' }));
    navigate('/login');
  };

  const homeItem: RailNavItem = {
    id: 'home',
    label: 'Home',
    icon: 'home',
    to: '/',
    active: pathname === '/',
    badge: 0,
  };

  const featureItems: RailNavItem[] = [
    ...(isAuthenticated
      ? [
          {
            id: 'dashboard',
            label: 'Dashboard',
            icon: 'dashboard',
            to: '/dashboard',
            active: pathname === '/dashboard',
            badge: 0,
          },
        ]
      : []),
    {
      id: 'studio',
      label: 'Studio',
      icon: 'edit_document',
      to: studioUrl,
      active: pathname === '/resume' || pathname.startsWith('/resume/'),
      badge: 0,
    },
    {
      id: 'templates',
      label: 'Templates',
      icon: 'palette',
      to: '/templates',
      active: pathname === '/templates',
      badge: 0,
    },
    {
      id: 'ats',
      label: 'ATS Checker',
      icon: 'fact_check',
      to: '/ats',
      active: pathname === '/ats',
      badge: 0,
    },
    {
      id: 'interviewer',
      label: 'AI Interviewer',
      icon: 'record_voice_over',
      to: '/interviewer',
      active: pathname === '/interviewer',
      badge: 0,
    },
    ...(isAuthenticated
      ? [
          {
            id: 'jobs',
            label: 'Jobs',
            icon: 'work',
            to: '/jobs',
            active: pathname === '/jobs',
            badge: totalJobsCount,
          },
        ]
      : []),
  ];

  const mobileItems = [homeItem, ...featureItems];

  const renderRailButton = (item: RailNavItem) => (
    <Link
      key={item.id}
      to={item.to}
      title={item.label}
      aria-label={item.label}
      className={cn(
        'group relative w-10 h-10 rounded-xl flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
        item.active
          ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm'
          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
      )}
    >
      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
        {item.icon}
      </span>

      {item.badge > 0 ? (
        <span
          className={cn(
            'absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-label font-semibold flex items-center justify-center tabular-nums ring-2 ring-light-surface-container-low dark:ring-dark-surface-container-low',
            item.active
              ? 'bg-light-on-primary text-light-primary dark:bg-dark-on-primary dark:text-dark-primary'
              : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary',
          )}
        >
          {item.badge}
        </span>
      ) : null}

      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute left-full ml-2.5 px-2.5 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-label text-label-sm whitespace-nowrap shadow-md z-50"
      >
        {item.label}
        {item.badge > 0 ? ` (${item.badge})` : ''}
      </span>
    </Link>
  );

  return (
    <div
      className={cn(
        fullBleed ? 'flex-1 h-full min-h-0 overflow-hidden' : 'min-h-screen',
        'w-full flex bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface',
      )}
    >
      {/* Full-Height Far-Left Slim Feature Icon Rail */}
      <aside
        aria-label="Workspace features sidebar"
        className={cn(
          'hidden sm:flex flex-col items-center justify-between w-14 shrink-0 border-r border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80 py-3 z-40',
          fullBleed ? 'h-full' : 'sticky top-0 h-dvh',
        )}
      >
        <nav className="flex flex-col items-center gap-1.5 w-full px-1.5">
          {renderRailButton(homeItem)}
          <div
            aria-hidden="true"
            className="w-6 h-px bg-light-outline-variant/60 dark:bg-dark-outline-variant/60 my-0.5"
          />
          {featureItems.map((item) => renderRailButton(item))}
        </nav>

        {isAuthenticated ? (
          <div className="flex flex-col items-center pt-2 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 w-full px-1.5">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign out"
              aria-label="Sign out"
              className="group relative w-10 h-10 rounded-xl flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error dark:focus-visible:ring-dark-error"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                logout
              </span>
              <span
                role="tooltip"
                className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 absolute left-full ml-2.5 px-2.5 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-error dark:text-dark-error font-label text-label-sm whitespace-nowrap shadow-md z-50"
              >
                Sign out
              </span>
            </button>
          </div>
        ) : null}
      </aside>

      {/* Main Column: Top Navbar + Page Content Aligned Identically */}
      <div
        className={cn(
          'flex-1 min-w-0 flex flex-col',
          fullBleed ? 'min-h-0 h-full overflow-hidden' : 'min-h-screen',
        )}
      >
        {!hideNavbar ? (
          <WorkspaceNavbar rightReserveClassName={rightReserveClassName} />
        ) : null}

        {/* Mobile Slim Feature Icon Strip */}
        <nav
          aria-label="Workspace features"
          className="sm:hidden shrink-0 border-b border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80 px-2 py-1.5 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar"
        >
          {mobileItems.map((item) => (
            <Link
              key={item.id}
              to={item.to}
              title={item.label}
              aria-label={item.label}
              className={cn(
                'relative min-w-[40px] h-10 px-2 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                item.active
                  ? 'bg-light-primary/15 text-light-primary dark:bg-dark-primary/20 dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
              )}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {item.icon}
              </span>
              {item.badge > 0 ? (
                <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[9px] font-label font-semibold flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          ))}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              title="Sign out"
              aria-label="Sign out"
              className="min-w-[40px] h-10 px-2 rounded-xl flex items-center justify-center shrink-0 text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30 transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                logout
              </span>
            </button>
          ) : null}
        </nav>

        <div
          className={cn(
            'flex-1 w-full flex flex-col',
            fullBleed
              ? 'min-h-0 overflow-hidden'
              : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6',
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

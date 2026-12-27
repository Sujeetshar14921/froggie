import { useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { clearResumeMemoryCaches } from '../../services/resumeStorageService';
import { useAppDispatch, useAppSelector } from '../../store';
import { useLogoutSessionMutation } from '../../store/api/authApi';
import { resumeApi, useListServerTemplatesQuery } from '../../store/api/resumeApi';
import { signOut } from '../../store/slices/authSlice';
import { showToast, toggleTheme } from '../../store/slices/editorUiSlice';
import { cn } from '../../utils/cn';
import { Button } from '../common/Button';
import { UserAvatar } from '../common/UserAvatar';
import { FroggieLogo } from '../resume/FroggieLogo';

export type DashboardFilterTab = 'all' | 'recent' | 'latex';

interface DashboardSidebarProps {
  activeTab: DashboardFilterTab;
  onSelectTab?: (tab: DashboardFilterTab) => void;
  totalResumes: number;
  latexResumesCount: number;
  activeResumeId: string;
  onCreateNew: () => void;
  onCreateCustomResume?: () => void;
  onCreateCustomCoverLetter?: () => void;
  onImportZip?: (file: File) => void;
  isCreating?: boolean;
  isImportingZip?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const FUTURE_FEATURES = [
  { id: 'portfolio', label: 'Portfolio Website', icon: 'language', eta: 'Soon' },
];

export function DashboardSidebar({
  activeTab,
  onSelectTab,
  totalResumes,
  latexResumesCount,
  activeResumeId,
  onCreateNew,
  onCreateCustomResume,
  onCreateCustomCoverLetter,
  onImportZip,
  isCreating = false,
  isImportingZip = false,
  mobileOpen,
  onCloseMobile,
}: DashboardSidebarProps) {
  const zipInputRef = useRef<HTMLInputElement>(null);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { data: serverTemplates = [] } = useListServerTemplatesQuery();

  const isDashboardRoute = pathname === '/dashboard' || pathname === '/';
  const isTemplatesRoute = pathname === '/templates';
  const isAtsRoute = pathname === '/ats';
  const isInterviewerRoute = pathname === '/interviewer';

  const [logoutSession] = useLogoutSessionMutation();

  const handleProjectFilter = (tab: DashboardFilterTab) => {
    onCloseMobile();
    if (!isDashboardRoute) {
      navigate(`/dashboard?tab=${tab}`);
    }
    onSelectTab?.(tab);
  };

  const handleSignOut = async () => {
    onCloseMobile();
    try {
      await logoutSession().unwrap();
    } catch {
      // Proceed with local cleanup even if backend request fails
    }
    clearResumeMemoryCaches();
    dispatch(signOut());
    dispatch(resumeApi.util.resetApiState());
    dispatch(showToast({ message: 'Signed out.' }));
    navigate('/login');
  };

  const sidebarBody = (
    <div className="h-full flex flex-col justify-between bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md gap-gutter-md overflow-y-auto">
      <div className="flex flex-col gap-gutter-md">
        {/* Sidebar Brand Header + Theme Toggle */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <FroggieLogo />
          <div className="flex items-center gap-1">
            <Button
              variant="icon"
              icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
              aria-label="Toggle light and dark mode"
              onClick={() => dispatch(toggleTheme())}
            />
            <button
              type="button"
              aria-label="Close workspace sidebar"
              onClick={onCloseMobile}
              className="lg:hidden w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Primary Create Resume Action Button */}
        <Button
          variant="primary"
          icon="add"
          disabled={isCreating}
          onClick={() => {
            onCloseMobile();
            onCreateNew();
          }}
          className="w-full py-2.5 justify-center shadow-sm"
        >
          {isCreating ? 'Creating...' : 'New Resume'}
        </Button>

        {(onCreateCustomResume || onCreateCustomCoverLetter) ? (
          <div className="grid grid-cols-2 gap-1.5">
            {onCreateCustomResume ? (
              <Button
                variant="outline"
                size="sm"
                icon="code"
                disabled={isCreating}
                onClick={() => {
                  onCloseMobile();
                  onCreateCustomResume();
                }}
                title="Write a custom LaTeX resume from scratch without a preset template"
                className="justify-center px-2 text-[11px]"
              >
                Blank LaTeX
              </Button>
            ) : null}
            {onCreateCustomCoverLetter ? (
              <Button
                variant="outline"
                size="sm"
                icon="mail"
                disabled={isCreating}
                onClick={() => {
                  onCloseMobile();
                  onCreateCustomCoverLetter();
                }}
                title="Write a custom LaTeX cover letter from scratch without a template"
                className="justify-center px-2 text-[11px]"
              >
                Cover Letter
              </Button>
            ) : null}
          </div>
        ) : null}

        {onImportZip ? (
          <>
            <input
              ref={zipInputRef}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              className="sr-only"
              aria-label="Import LaTeX .zip archive"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                e.target.value = '';
                if (selected) {
                  onCloseMobile();
                  onImportZip(selected);
                }
              }}
            />
            <Button
              variant="outline"
              icon="folder_zip"
              disabled={isImportingZip}
              onClick={() => zipInputRef.current?.click()}
              title="Import a LaTeX .zip archive (auto-detects resume.tex or cover-letter.tex)"
              className="w-full py-2 justify-center"
            >
              {isImportingZip ? 'Importing .zip...' : 'Import .zip'}
            </Button>
          </>
        ) : null}

        {/* Resumes / Projects Navigation */}
        <div className="flex flex-col gap-1">
          <div className="px-2 pb-1 font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Projects
          </div>

          <button
            type="button"
            onClick={() => handleProjectFilter('all')}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg font-label text-label-md transition-colors',
              isDashboardRoute && activeTab === 'all'
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                folder_copy
              </span>
              <span>All Resumes</span>
            </span>
            <span className="px-1.5 py-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-[11px] tabular-nums">
              {totalResumes}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleProjectFilter('recent')}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg font-label text-label-md transition-colors',
              isDashboardRoute && activeTab === 'recent'
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                schedule
              </span>
              <span>Recent Edits</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleProjectFilter('latex')}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg font-label text-label-md transition-colors',
              isDashboardRoute && activeTab === 'latex'
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                code
              </span>
              <span>LaTeX Projects</span>
            </span>
            <span className="px-1.5 py-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-[11px] tabular-nums">
              {latexResumesCount}
            </span>
          </button>
        </div>

        {/* Active Studio Tools (including shared Templates tool page!) */}
        <div className="flex flex-col gap-1 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="px-2 pb-1 font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Studio Tools
          </div>

          <Link
            to={`/resume?id=${encodeURIComponent(activeResumeId)}&file=main.tex`}
            onClick={onCloseMobile}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              edit_document
            </span>
            <span>LaTeX Studio</span>
          </Link>

          <Link
            to={
              pathname === '/resume' && activeResumeId
                ? `/templates?resumeId=${encodeURIComponent(activeResumeId)}`
                : '/templates'
            }
            onClick={onCloseMobile}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg font-label text-label-md transition-colors',
              isTemplatesRoute
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                palette
              </span>
              <span>Templates</span>
            </span>
            {serverTemplates.length > 0 ? (
              <span className="px-1.5 py-0.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-[11px] tabular-nums">
                {serverTemplates.length}
              </span>
            ) : null}
          </Link>

          <Link
            to="/ats"
            onClick={onCloseMobile}
            className={cn(
              'w-full flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-md transition-colors',
              isAtsRoute
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
            )}
          >
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              fact_check
            </span>
            <span>AI ATS Checker</span>
          </Link>

          <Link
            to="/interviewer"
            onClick={onCloseMobile}
            className={cn(
              'w-full flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-md transition-colors',
              isInterviewerRoute
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
            )}
          >
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              record_voice_over
            </span>
            <span>AI Interviewer</span>
          </Link>
        </div>

        {/* Future Modules Slots */}
        <div className="flex flex-col gap-1 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="px-2 pb-1 font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Upcoming Features
          </div>

          {FUTURE_FEATURES.map((feat) => (
            <button
              key={feat.id}
              type="button"
              onClick={() => {
                dispatch(
                  showToast({
                    message: `${feat.label} will be added here in an upcoming workspace update.`,
                  }),
                );
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-left"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                  {feat.icon}
                </span>
                <span className="truncate">{feat.label}</span>
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-[10px] uppercase shrink-0">
                {feat.eta}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Sidebar Bottom: Settings + Account + Sign Out */}
      <div className="pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-2">
        <Link
          to="/settings"
          onClick={onCloseMobile}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            settings
          </span>
          <span>Settings</span>
        </Link>

        {user ? (
          <div className="px-3 py-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserAvatar user={user} size="sm" />
              <div className="min-w-0">
                <div className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {user.name}
                </div>
                <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {user.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              title="Sign out"
              aria-label="Sign out"
              onClick={handleSignOut}
              className="w-7 h-7 rounded-md flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/40 shrink-0"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                logout
              </span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Dashboard workspace sidebar"
        className="hidden lg:flex w-64 shrink-0 lg:sticky lg:top-0 lg:h-dvh border-r border-light-outline-variant dark:border-dark-outline-variant flex-col"
      >
        {sidebarBody}
      </aside>

      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
          className="lg:hidden fixed inset-0 z-50 bg-light-on-surface/50 flex"
          onClick={onCloseMobile}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full overscroll-contain border-r border-light-outline-variant dark:border-dark-outline-variant shadow-2xl"
          >
            {sidebarBody}
          </aside>
        </div>
      ) : null}
    </>
  );
}

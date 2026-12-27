import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { UserAvatar } from '../components/common/UserAvatar';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import { clearResumeMemoryCaches } from '../services/resumeStorageService';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useLogoutSessionMutation,
  useUpdateUserPreferencesMutation,
} from '../store/api/authApi';
import { resumeApi, useListResumesQuery } from '../store/api/resumeApi';
import { setAuthenticatedUser, signOut } from '../store/slices/authSlice';
import { setTheme, showToast } from '../store/slices/editorUiSlice';

export function SettingsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { user } = useAppSelector((state) => state.auth);
  const { data: savedResumes = [] } = useListResumesQuery();

  const [updatePreferences, { isLoading: isSavingPrefs }] =
    useUpdateUserPreferencesMutation();
  const [logoutSession] = useLogoutSessionMutation();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState<boolean>(
    user?.preferences?.emailNotifications ?? true,
  );

  useEffect(() => {
    document.title = 'Settings — Froggie AI Smart Studio';
  }, []);

  useEffect(() => {
    if (typeof user?.preferences?.emailNotifications === 'boolean') {
      setEmailNotifications(user.preferences.emailNotifications);
    }
  }, [user?.preferences?.emailNotifications]);

  const latexResumesCount = useMemo(
    () => savedResumes.filter((r) => (r.files?.length ?? 0) > 0).length,
    [savedResumes],
  );
  const activeResumeId = savedResumes[0]?.id || DEFAULT_RESUME_ID;

  const handleToggleThemePreference = async () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    dispatch(setTheme(nextTheme));
    try {
      const res = await updatePreferences({ theme: nextTheme }).unwrap();
      dispatch(setAuthenticatedUser(res.user));
      dispatch(showToast({ message: `Saved ${nextTheme} theme preference.`, variant: 'success' }));
    } catch {
      dispatch(showToast({ message: `Applied ${nextTheme} mode locally.`, variant: 'warning' }));
    }
  };

  const handleToggleNotifications = async () => {
    const nextVal = !emailNotifications;
    setEmailNotifications(nextVal);
    try {
      const res = await updatePreferences({ emailNotifications: nextVal }).unwrap();
      dispatch(setAuthenticatedUser(res.user));
      dispatch(
        showToast({
          message: nextVal ? 'Email notifications enabled.' : 'Email notifications muted.',
          variant: 'success',
        }),
      );
    } catch {
      setEmailNotifications(!nextVal);
      dispatch(showToast({ message: 'Unable to save preference right now.', variant: 'error' }));
    }
  };

  const handleSignOut = async () => {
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

  return (
    <ErrorBoundary variant="page" title="Settings error">
      <div className="flex-1 flex min-h-0 bg-light-surface dark:bg-dark-surface">
        <DashboardSidebar
          activeTab="all"
          totalResumes={savedResumes.length}
          latexResumesCount={latexResumesCount}
          activeResumeId={activeResumeId}
          onCreateNew={() => navigate('/resume')}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 max-w-3xl w-full mx-auto px-gutter-md lg:px-gutter-xl py-gutter-lg lg:py-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-start gap-3">
            <button
              type="button"
              aria-label="Open navigation sidebar"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden mt-0.5 w-9 h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
            </button>
            <div>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary font-label text-label-sm mb-2"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Dashboard</span>
              </Link>
              <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Settings
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Manage workspace appearance, notifications, and your Froggie account.
              </p>
            </div>
          </div>

          {/* Appearance Card */}
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-title text-title-lg">Appearance</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Current theme: <strong className="capitalize">{theme}</strong> (synced with Supabase profile)
              </p>
            </div>
            <Button
              variant="outline"
              icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
              disabled={isSavingPrefs}
              onClick={() => void handleToggleThemePreference()}
            >
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </Button>
          </section>

          {/* Notifications Card */}
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-title text-title-lg">Account Alerts &amp; Updates</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Receive security &amp; password notices for {user?.email ?? 'your account'}.
              </p>
            </div>
            <Button
              variant={emailNotifications ? 'primary' : 'outline'}
              icon={emailNotifications ? 'notifications_active' : 'notifications_off'}
              disabled={isSavingPrefs}
              onClick={() => void handleToggleNotifications()}
            >
              {emailNotifications ? 'Enabled' : 'Muted'}
            </Button>
          </section>

          {/* Account Info Card */}
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-3 min-w-0">
              {user ? <UserAvatar user={user} size="md" /> : null}
              <div className="min-w-0">
                <h2 className="font-title text-title-lg">Account</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {user
                    ? `${user.name} • ${user.email} (${user.provider})`
                    : 'Signed out'}
                </p>
              </div>
            </div>
            <Button
              variant="danger"
              size="sm"
              icon="logout"
              onClick={() => void handleSignOut()}
            >
              Sign out
            </Button>
          </section>
        </main>
      </div>
    </ErrorBoundary>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/shared/ui/Button';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { UserAvatar } from '@/shared/ui/UserAvatar';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import { DeleteAccountModal } from '@/features/settings/components/DeleteAccountModal';
import { ProfileEditorCard } from '@/features/settings/components/ProfileEditorCard';
import {
  AI_LANGUAGE_STORAGE_KEY,
  getInterviewLanguageMeta,
  getSavedAiLanguage,
  INTERVIEW_LANGUAGES,
  saveAiLanguageLocally,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { clearResumeMemoryCaches } from '@/features/studio/api/resumeStorageService';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useDeleteAccountMutation, useLogoutSessionMutation, useUpdateUserPreferencesMutation } from '@/features/auth/api/authApi';
import { baseApi } from '@/shared/api/baseApi';
import { useListResumesQuery } from '@/features/studio/api/studioApi';
import { setAuthenticatedUser, signOut } from '@/features/auth/store/authSlice';
import { setTheme, showToast } from '@/features/studio/store/editorUiSlice';

export function SettingsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { user } = useAppSelector((state) => state.auth);
  const { data: savedResumes = [] } = useListResumesQuery();

  const [updatePreferences, { isLoading: isSavingPrefs }] =
    useUpdateUserPreferencesMutation();
  const [logoutSession] = useLogoutSessionMutation();
  const [deleteAccount, { isLoading: isDeletingAccount }] =
    useDeleteAccountMutation();

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [emailNotifications, setEmailNotifications] = useState<boolean>(
    user?.preferences?.emailNotifications ?? true,
  );
  const [aiLanguage, setAiLanguage] = useState<InterviewerLangCode>(() =>
    getSavedAiLanguage(user?.preferences?.aiLanguage),
  );

  useEffect(() => {
    document.title = 'Settings — Froggie AI Smart Studio';
  }, []);

  useEffect(() => {
    if (typeof user?.preferences?.emailNotifications === 'boolean') {
      setEmailNotifications(user.preferences.emailNotifications);
    }
  }, [user?.preferences?.emailNotifications]);

  useEffect(() => {
    if (user?.preferences?.aiLanguage) {
      const next = getSavedAiLanguage(user.preferences.aiLanguage);
      setAiLanguage(next);
      saveAiLanguageLocally(next);
    }
  }, [user?.preferences?.aiLanguage]);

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

  const handleChangeAiLanguage = async (nextCode: InterviewerLangCode) => {
    setAiLanguage(nextCode);
    saveAiLanguageLocally(nextCode);
    const meta = getInterviewLanguageMeta(nextCode);
    try {
      const res = await updatePreferences({ aiLanguage: nextCode }).unwrap();
      dispatch(setAuthenticatedUser(res.user));
      dispatch(
        showToast({
          message: `Saved AI Language: ${meta.label}`,
          variant: 'success',
        }),
      );
    } catch {
      dispatch(
        showToast({
          message: `Applied AI Language (${meta.label}) locally.`,
          variant: 'warning',
        }),
      );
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
    dispatch(baseApi.util.resetApiState());
    dispatch(showToast({ message: 'Signed out.' }));
    navigate('/login');
  };

  const handleConfirmDeleteAccount = async (payload: { reason: string; details?: string }) => {
    setDeleteError(null);
    try {
      const res = await deleteAccount(payload).unwrap();
      clearResumeMemoryCaches();
      try {
        localStorage.removeItem(AI_LANGUAGE_STORAGE_KEY);
        localStorage.removeItem('froggie_ai_model_v1');
        sessionStorage.removeItem('froggie_guest_draft_v1');
      } catch {
        // Ignore local storage cleanup errors
      }
      setDeleteModalOpen(false);
      dispatch(baseApi.util.resetApiState());
      dispatch(
        showToast({
          message: res.message || 'Your account has been permanently deleted.',
          variant: 'success',
        }),
      );
      navigate('/login', { replace: true });
      dispatch(signOut());
    } catch (err) {
      const message =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to delete account right now. Please try again.';
      setDeleteError(message);
    }
  };

  return (
    <ErrorBoundary variant="page" title="Settings error">
      <WorkspaceShell activeResumeId={activeResumeId}>
        <main className="flex-1 min-w-0 w-full flex flex-col gap-gutter-lg">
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
              Manage your profile, workspace appearance, notifications, and Froggie account.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div className="lg:col-span-7">
              {user ? <ProfileEditorCard user={user} /> : null}
            </div>

            <div className="lg:col-span-5 flex flex-col gap-gutter-lg">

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

          {/* AI Language Card */}
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="min-w-0 flex-1">
              <h2 className="font-title text-title-lg">AI Language</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {getInterviewLanguageMeta(aiLanguage).sampleGreetingHint}
              </p>
            </div>
            <div className="relative min-w-[210px]">
              <select
                aria-label="AI Language"
                value={aiLanguage}
                disabled={isSavingPrefs}
                onChange={(e) => void handleChangeAiLanguage(e.target.value as InterviewerLangCode)}
                className="w-full appearance-none rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface pl-3 pr-9 py-2 text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none cursor-pointer"
              >
                {INTERVIEW_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <span
                className="pointer-events-none material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                expand_more
              </span>
            </div>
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
              variant="outline"
              size="sm"
              icon="logout"
              onClick={() => void handleSignOut()}
            >
              Sign out
            </Button>
          </section>

          {/* Delete Account Card */}
          <section className="rounded-lg border border-light-error/35 dark:border-dark-error/35 bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="min-w-0 flex-1">
              <h2 className="font-title text-title-lg text-light-error dark:text-dark-error">
                Delete Account
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Permanently remove your account, saved resumes, cover letters, job tracker items, and interview history.
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              icon="delete_forever"
              onClick={() => {
                setDeleteError(null);
                setDeleteModalOpen(true);
              }}
            >
              Delete Account
            </Button>
          </section>
            </div>
          </div>
        </main>
      </WorkspaceShell>

      <DeleteAccountModal
        open={deleteModalOpen}
        userEmail={user?.email ?? ''}
        isDeleting={isDeletingAccount}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeletingAccount) {
            setDeleteError(null);
            setDeleteModalOpen(false);
          }
        }}
        onConfirm={handleConfirmDeleteAccount}
      />
    </ErrorBoundary>
  );
}

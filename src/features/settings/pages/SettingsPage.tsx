import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { subscribePageCommands, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import { Button } from '@/shared/ui/Button';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { UserAvatar } from '@/shared/ui/UserAvatar';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import { DeleteAccountModal } from '@/features/settings/components/DeleteAccountModal';
import { ProfileEditorCard } from '@/features/settings/components/ProfileEditorCard';
import {
  AI_LANGUAGE_STORAGE_KEY,
  AI_VOICE_COUNTRY_STORAGE_KEY,
  AI_VOICE_GENDER_STORAGE_KEY,
  ASSISTANT_COUNTRIES,
  getCountryMeta,
  getInterviewLanguageMeta,
  getSavedAiLanguage,
  getSavedAiVoiceCountry,
  getSavedAiVoiceGender,
  INTERVIEW_LANGUAGES,
  saveAiLanguageLocally,
  saveAiVoiceCountryLocally,
  saveAiVoiceGenderLocally,
  type AssistantCountryCode,
  type AssistantVoiceGender,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { AssistantSpeechController } from '@/shared/utils/assistantSpeech';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { clearResumeMemoryCaches } from '@/features/studio/api/resumeStorageService';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';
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
  const [aiVoiceCountry, setAiVoiceCountry] = useState<AssistantCountryCode>(() =>
    getSavedAiVoiceCountry(user?.preferences?.aiVoiceCountry),
  );
  const [aiVoiceGender, setAiVoiceGender] = useState<AssistantVoiceGender>(() =>
    getSavedAiVoiceGender(user?.preferences?.aiVoiceGender),
  );
  const [isTestingVoice, setIsTestingVoice] = useState(false);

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
    if (user?.preferences?.aiVoiceCountry) {
      const nextCountry = getSavedAiVoiceCountry(user.preferences.aiVoiceCountry);
      setAiVoiceCountry(nextCountry);
      saveAiVoiceCountryLocally(nextCountry);
    }
    if (user?.preferences?.aiVoiceGender) {
      const nextGender = getSavedAiVoiceGender(user.preferences.aiVoiceGender);
      setAiVoiceGender(nextGender);
      saveAiVoiceGenderLocally(nextGender);
    }
  }, [
    user?.preferences?.aiLanguage,
    user?.preferences?.aiVoiceCountry,
    user?.preferences?.aiVoiceGender,
  ]);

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

  const handleChangeVoiceCountry = async (nextCountry: AssistantCountryCode) => {
    setAiVoiceCountry(nextCountry);
    saveAiVoiceCountryLocally(nextCountry);
    const meta = getCountryMeta(nextCountry);
    try {
      const res = await updatePreferences({ aiVoiceCountry: nextCountry }).unwrap();
      dispatch(setAuthenticatedUser(res.user));
      dispatch(showToast({ message: `Saved accent country: ${meta.label}`, variant: 'success' }));
    } catch {
      dispatch(showToast({ message: `Applied ${meta.label} accent locally.`, variant: 'warning' }));
    }
  };

  const handleChangeVoiceGender = async (nextGender: AssistantVoiceGender) => {
    setAiVoiceGender(nextGender);
    saveAiVoiceGenderLocally(nextGender);
    try {
      const res = await updatePreferences({ aiVoiceGender: nextGender }).unwrap();
      dispatch(setAuthenticatedUser(res.user));
      dispatch(
        showToast({
          message: `Saved assistant voice: ${nextGender === 'female' ? 'Female' : 'Male'}`,
          variant: 'success',
        }),
      );
    } catch {
      dispatch(
        showToast({
          message: `Switched assistant voice to ${nextGender} locally.`,
          variant: 'warning',
        }),
      );
    }
  };

  const handleTestVoice = () => {
    const ctrl = new AssistantSpeechController();
    const countryMeta = getCountryMeta(aiVoiceCountry);
    const sample =
      aiLanguage === 'hi-IN'
        ? `नमस्ते! मैं Froggie AI हूँ। Hello! Your resume and interview coach is ready in a warm ${countryMeta.accentHint}.`
        : aiLanguage === 'hinglish'
          ? `Hello! Main Froggie AI hoon, ready with your ${countryMeta.accentHint} to help you ace interviews and polish your resume!`
          : `Hello there! I am Froggie, your AI assistant speaking cleanly in a friendly ${countryMeta.accentHint}. Let's build something awesome today!`;

    setIsTestingVoice(true);
    void ctrl.speak(
      sample,
      {
        language: aiLanguage,
        country: aiVoiceCountry,
        gender: aiVoiceGender,
      },
      {
        onStart: () => setIsTestingVoice(true),
        onEnd: () => setIsTestingVoice(false),
      },
    );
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
        localStorage.removeItem(AI_VOICE_COUNTRY_STORAGE_KEY);
        localStorage.removeItem(AI_VOICE_GENDER_STORAGE_KEY);
        localStorage.removeItem(STORAGE_KEYS.aiModel);
        sessionStorage.removeItem(STORAGE_KEYS.guestDraft);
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

  const settingsCmdRef = useRef<(cmd: Extract<FroggiePageCommand, { scope: 'settings' }>) => void>(
    () => {},
  );
  settingsCmdRef.current = (cmd) => {
    if (cmd.action === 'set_language') void handleChangeAiLanguage(cmd.code);
    else if (cmd.action === 'set_country') void handleChangeVoiceCountry(cmd.code);
    else if (cmd.action === 'set_gender') void handleChangeVoiceGender(cmd.gender);
    else if (cmd.action === 'test_voice') void handleTestVoice();
    else if (cmd.action === 'toggle_notifications') void handleToggleNotifications();
    else if (cmd.action === 'sign_out') void handleSignOut();
  };

  useEffect(() => subscribePageCommands('settings', (cmd) => settingsCmdRef.current(cmd)), []);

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
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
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

          {/* Unified AI Assistant Voice, Language, Country Accent & Persona Card */}
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-title text-title-lg">AI Assistant Voice &amp; Accent</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Applies identically to both <strong>AI Interviewer</strong> and <strong>Froggie Copilot</strong>.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={isTestingVoice ? 'graphic_eq' : 'volume_up'}
                onClick={handleTestVoice}
              >
                {isTestingVoice ? 'Speaking...' : 'Test Voice'}
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Conversation Language
                </label>
                <div className="relative">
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
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Country / Voice Accent
                </label>
                <div className="relative">
                  <select
                    aria-label="Country Accent"
                    value={aiVoiceCountry}
                    disabled={isSavingPrefs}
                    onChange={(e) => void handleChangeVoiceCountry(e.target.value as AssistantCountryCode)}
                    className="w-full appearance-none rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface pl-3 pr-9 py-2 text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none cursor-pointer"
                  >
                    {ASSISTANT_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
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
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>{getInterviewLanguageMeta(aiLanguage).sampleGreetingHint}</span>{' '}
                <span className="opacity-80">({getCountryMeta(aiVoiceCountry).accentHint})</span>
              </div>

              <div
                role="group"
                aria-label="Assistant Voice Gender"
                className="inline-flex rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-0.5 bg-light-surface dark:bg-dark-surface"
              >
                <button
                  type="button"
                  disabled={isSavingPrefs}
                  onClick={() => void handleChangeVoiceGender('female')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    aiVoiceGender === 'female'
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Female Voice
                </button>
                <button
                  type="button"
                  disabled={isSavingPrefs}
                  onClick={() => void handleChangeVoiceGender('male')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    aiVoiceGender === 'male'
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Male Voice
                </button>
              </div>
            </div>
          </section>

          {/* Notifications Card */}
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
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

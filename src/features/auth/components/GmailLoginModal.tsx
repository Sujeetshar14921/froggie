import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { savePendingExportRedirect } from '@/shared/api/apiClient';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useGetGoogleOAuthUrlMutation } from '@/features/auth/api/authApi';
import { closeGmailModal } from '@/features/auth/store/authSlice';
import { closeGuestModal, showToast } from '@/features/studio/store/editorUiSlice';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Button } from '@/shared/ui/Button';
import { useClickOutside } from '@/shared/hooks/useClickOutside';

export function GmailLoginModal() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const gmailModalOpen = useAppSelector((state) => state.auth.gmailModalOpen);
  const pendingExportFormat = useAppSelector((state) => state.editorUi.pendingExportFormat);
  const [getGoogleOAuthUrl, { isLoading }] = useGetGoogleOAuthUrlMutation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useClickOutside(modalRef, gmailModalOpen, () => {
    if (gmailModalOpen && !isLoading) {
      setErrorMsg(null);
      dispatch(closeGmailModal());
    }
  });

  if (!gmailModalOpen) return null;

  const returnTo = `${location.pathname}${location.search}` || '/dashboard';

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    if (pendingExportFormat) {
      savePendingExportRedirect({
        format: pendingExportFormat,
        returnTo,
      });
    }
    try {
      const { url } = await getGoogleOAuthUrl({ redirect: returnTo }).unwrap();
      window.location.assign(url);
    } catch (err) {
      const message =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Google OAuth could not be started right now.';
      setErrorMsg(message);
      dispatch(showToast({ message, variant: 'error' }));
    }
  };

  const handleEmailSignIn = () => {
    if (pendingExportFormat) {
      savePendingExportRedirect({
        format: pendingExportFormat,
        returnTo,
      });
    }
    dispatch(closeGmailModal());
    dispatch(closeGuestModal());
    navigate(`/login?redirect=${encodeURIComponent(returnTo)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-scrim/45 dark:bg-dark-scrim/65 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmail-modal-title"
    >
      <div
        ref={modalRef}
        className="w-full max-w-md rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-overlay p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container font-display font-bold text-title-sm text-light-on-primary-container dark:text-dark-on-primary-container">
              G
            </span>
            <div>
              <h2
                id="gmail-modal-title"
                className="font-display text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
              >
                Sign in with Google
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Connect your Google account via Supabase OAuth
              </p>
            </div>
          </div>
          <Button
            variant="icon"
            icon="close"
            onClick={() => {
              setErrorMsg(null);
              dispatch(closeGmailModal());
            }}
            aria-label="Close Google sign-in modal"
          />
        </div>

        {errorMsg && (
          <AlertBanner variant="error" icon="error" title="OAuth unavailable" description={errorMsg} />
        )}

        <div className="flex flex-col gap-gutter-sm">
          <Button
            variant="primary"
            icon="open_in_new"
            disabled={isLoading}
            onClick={handleGoogleSignIn}
          >
            {isLoading ? 'Redirecting to Google...' : 'Continue Directly with Google'}
          </Button>
          <Button variant="outline" icon="mail" disabled={isLoading} onClick={handleEmailSignIn}>
            Log in with Confirmed Email &amp; Password
          </Button>
        </div>

        <p className="font-body text-label-sm text-light-outline dark:text-dark-outline">
          You will be redirected to Google to authorize Froggie, then returned directly to{' '}
          <span className="font-mono">{returnTo}</span>.
        </p>
      </div>
    </div>
  );
}

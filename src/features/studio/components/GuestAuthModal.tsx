import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import { savePendingExportRedirect } from '@/shared/api/apiClient';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { openGmailModal } from '@/features/auth/store/authSlice';
import { closeGuestModal } from '@/features/studio/store/editorUiSlice';
import type { ExportFormat } from '@/features/studio/types/resume';
import { Button } from '@/shared/ui/Button';

interface GuestAuthModalProps {
  onCompletePendingExport?: (format: ExportFormat) => void;
}

export function GuestAuthModal({ onCompletePendingExport }: GuestAuthModalProps) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { guestModalOpen, pendingExportFormat } = useAppSelector((state) => state.editorUi);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const modalRef = useRef<HTMLDivElement>(null);

  useClickOutside(modalRef, guestModalOpen, () => {
    if (guestModalOpen) {
      dispatch(closeGuestModal());
    }
  });

  if (!guestModalOpen) return null;

  const returnTo = `${location.pathname}${location.search}` || '/resume';

  const persistPendingIfNeeded = () => {
    if (pendingExportFormat) {
      savePendingExportRedirect({
        format: pendingExportFormat,
        returnTo,
      });
    }
  };

  const handleGoogleSignIn = () => {
    if (isAuthenticated && pendingExportFormat && onCompletePendingExport) {
      const fmt = pendingExportFormat;
      dispatch(closeGuestModal());
      onCompletePendingExport(fmt);
      return;
    }
    persistPendingIfNeeded();
    dispatch(closeGuestModal());
    dispatch(openGmailModal());
  };

  const handleEmailNavigate = (target: '/login' | '/signup') => {
    persistPendingIfNeeded();
    dispatch(closeGuestModal());
    navigate(`${target}?redirect=${encodeURIComponent(returnTo)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-scrim/45 dark:bg-dark-scrim/65 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guest-export-modal-title"
    >
      <div
        ref={modalRef}
        className="w-full max-w-md rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-overlay p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-start justify-between gap-gutter-sm">
          <div>
            <h2
              id="guest-export-modal-title"
              className="font-display text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Sign in to Download {pendingExportFormat ?? 'Resume'}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-gutter-xs">
              Editing and live LaTeX preview work freely as a guest. Sign in to save to your cloud workspace and download {pendingExportFormat ?? 'your file'}.
            </p>
          </div>
          <Button
            variant="icon"
            icon="close"
            onClick={() => dispatch(closeGuestModal())}
            aria-label="Close download authentication prompt"
          />
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <Button variant="primary" icon="account_circle" onClick={handleGoogleSignIn}>
            Continue Directly with Google
          </Button>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <Button variant="outline" icon="login" onClick={() => handleEmailNavigate('/login')}>
              Log In
            </Button>
            <Button variant="outline" icon="person_add" onClick={() => handleEmailNavigate('/signup')}>
              Create Account
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

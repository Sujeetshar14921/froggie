import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/shared/ui/Button';

interface DeleteAccountModalProps {
  open: boolean;
  userEmail: string;
  isDeleting?: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: (payload: { reason: string; details?: string }) => Promise<void>;
}

const DELETE_ACCOUNT_REASONS = [
  { id: 'got_job', label: 'Got a job / no longer job hunting', icon: 'celebration' },
  { id: 'latex_issues', label: 'Not satisfied with resume or LaTeX output', icon: 'description' },
  { id: 'features_mismatch', label: "AI Interviewer or ATS didn't fit my needs", icon: 'tune' },
  { id: 'privacy', label: 'Privacy or data concerns', icon: 'shield' },
  { id: 'switching_email', label: 'Created another account / switching email', icon: 'switch_account' },
  { id: 'found_alternative', label: 'Found a better alternative', icon: 'explore' },
  { id: 'other', label: 'Other reason', icon: 'edit_note' },
] as const;

export function DeleteAccountModal({
  open,
  userEmail,
  isDeleting = false,
  errorMessage = null,
  onCancel,
  onConfirm,
}: DeleteAccountModalProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [customReason, setCustomReason] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedId('');
    setCustomReason('');
    setAdditionalDetails('');
    setValidationError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isDeleting, onCancel]);

  if (!open) return null;

  const selectedPreset = DELETE_ACCOUNT_REASONS.find((item) => item.id === selectedId);
  const resolvedReason =
    selectedId === 'other'
      ? customReason.trim()
      : selectedPreset?.label ?? '';
  const canSubmit = resolvedReason.length >= 3 && !isDeleting;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isDeleting) return;

    if (!selectedId) {
      setValidationError('Please select a reason before deleting your account.');
      return;
    }

    if (selectedId === 'other' && customReason.trim().length < 3) {
      setValidationError('Please describe your reason (at least 3 characters).');
      return;
    }

    setValidationError(null);
    const trimmedDetails = additionalDetails.trim();
    await onConfirm({
      reason: resolvedReason,
      ...(trimmedDetails ? { details: trimmedDetails } : {}),
    });
  };

  const activeError = validationError || errorMessage;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-scrim/45 dark:bg-dark-scrim/65 backdrop-blur-[1px] flex items-center justify-center p-gutter-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-dialog-title"
      onClick={() => {
        if (!isDeleting) onCancel();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg my-auto rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-overlay p-6 flex flex-col gap-5"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-full shrink-0 bg-light-error-container/60 dark:bg-dark-error-container/40 text-light-error dark:text-dark-error flex items-center justify-center">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              person_remove
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="delete-account-dialog-title"
              className="font-display text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Why are you deleting your account?
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Please share a quick reason before permanently deleting{' '}
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface break-all">
                {userEmail}
              </span>
              .
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Reason for deleting account"
          className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-0.5"
        >
          {DELETE_ACCOUNT_REASONS.map((option) => {
            const isSelected = selectedId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={isDeleting}
                onClick={() => {
                  setSelectedId(option.id);
                  setValidationError(null);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-center gap-3 ${
                  isSelected
                    ? 'border-light-error dark:border-dark-error bg-light-error-container/25 dark:bg-dark-error-container/20 text-light-on-surface dark:text-dark-on-surface'
                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] shrink-0 ${
                    isSelected
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                  aria-hidden="true"
                >
                  {option.icon}
                </span>
                <span className="font-body text-body-sm font-medium flex-1">
                  {option.label}
                </span>
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-light-error dark:border-dark-error'
                      : 'border-light-outline dark:border-dark-outline'
                  }`}
                  aria-hidden="true"
                >
                  {isSelected ? (
                    <span className="w-2 h-2 rounded-full bg-light-error dark:bg-dark-error" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {selectedId === 'other' ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="delete-account-custom-reason"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Your reason <span className="text-light-error dark:text-dark-error">*</span>
            </label>
            <textarea
              id="delete-account-custom-reason"
              rows={2}
              autoFocus
              maxLength={240}
              disabled={isDeleting}
              value={customReason}
              onChange={(e) => {
                setCustomReason(e.target.value);
                setValidationError(null);
              }}
              placeholder="Tell us why you are leaving..."
              className="w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-error dark:focus:border-dark-error focus:outline-none resize-none"
            />
          </div>
        ) : selectedId ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="delete-account-extra-details"
              className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              Additional feedback (optional)
            </label>
            <textarea
              id="delete-account-extra-details"
              rows={2}
              maxLength={1000}
              disabled={isDeleting}
              value={additionalDetails}
              onChange={(e) => setAdditionalDetails(e.target.value)}
              placeholder="Anything we could improve?"
              className="w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-none"
            />
          </div>
        ) : null}

        <div className="rounded-xl border border-light-error/30 dark:border-dark-error/30 bg-light-error-container/20 dark:bg-dark-error-container/15 px-3.5 py-2.5 flex items-start gap-2.5">
          <span
            className="material-symbols-outlined text-[18px] text-light-error dark:text-dark-error shrink-0 mt-0.5"
            aria-hidden="true"
          >
            warning
          </span>
          <p className="font-body text-[12px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant">
            This permanently deletes your account, saved resumes, cover letters, job tracker items, ATS reports, and AI interview records. This action cannot be undone.
          </p>
        </div>

        {activeError ? (
          <p
            role="alert"
            className="font-body text-body-sm text-light-error dark:text-dark-error bg-light-error-container/30 dark:bg-dark-error-container/25 rounded-lg px-3 py-2"
          >
            {activeError}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {!selectedId
              ? 'Select a reason above to enable deletion'
              : selectedId === 'other' && customReason.trim().length < 3
                ? 'Enter at least 3 characters'
                : 'Ready to permanently delete account'}
          </span>
          <div className="flex items-center gap-2.5 ml-auto">
            <Button
              variant="outline"
              onClick={onCancel}
              disabled={isDeleting}
              className="rounded-full px-5"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              icon="delete_forever"
              disabled={!canSubmit}
              className="rounded-full px-5"
            >
              {isDeleting ? 'Deleting account...' : 'Delete Account'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

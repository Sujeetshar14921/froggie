import { useEffect } from 'react';
import { Button } from '@/shared/ui/Button';

interface DeleteProjectModalProps {
  open: boolean;
  title: string;
  entryFile: string;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteProjectModal({
  open,
  title,
  entryFile,
  isDeleting = false,
  onCancel,
  onConfirm,
}: DeleteProjectModalProps) {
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

  return (
    <div
      className="fixed inset-0 z-50 bg-light-scrim/45 dark:bg-dark-scrim/65 backdrop-blur-[1px] flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-project-dialog-title"
      onClick={() => {
        if (!isDeleting) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-overlay p-6 flex flex-col gap-5"
      >
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-full shrink-0 bg-light-error-container/60 dark:bg-dark-error-container/40 text-light-error dark:text-dark-error flex items-center justify-center">
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              delete_forever
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id="delete-project-dialog-title"
              className="font-display text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              Delete this project?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1.5">
              Are you sure you want to permanently delete{' '}
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface break-words">
                &ldquo;{title}&rdquo;
              </span>{' '}
              (<span className="font-mono text-[12px]">{entryFile}</span>)? All its LaTeX source files will be removed and cannot be recovered.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button
            variant="outline"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-full px-5"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            icon="delete"
            onClick={onConfirm}
            disabled={isDeleting}
            className="rounded-full px-5"
          >
            {isDeleting ? 'Deleting...' : 'Delete Project'}
          </Button>
        </div>
      </div>
    </div>
  );
}

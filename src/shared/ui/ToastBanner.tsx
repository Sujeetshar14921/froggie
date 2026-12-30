import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { clearToast } from '@/features/studio/store/editorUiSlice';
import { cn } from '@/shared/utils/cn';

export function ToastBanner() {
  const dispatch = useAppDispatch();
  const toast = useAppSelector((state) => state.editorUi.toast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      dispatch(clearToast());
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [toast, dispatch]);

  if (!toast) return null;

  const iconName =
    toast.variant === 'error'
      ? 'error'
      : toast.variant === 'warning'
        ? 'warning'
        : 'check_circle';

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed bottom-20 lg:bottom-5 right-4 lg:right-5 z-50 flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-lg shadow-lg max-w-sm',
        toast.variant === 'error'
          ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container border border-light-error'
          : 'bg-light-inverse-surface text-light-inverse-on-surface dark:bg-dark-inverse-surface dark:text-dark-inverse-on-surface',
      )}
    >
      <span
        className={cn(
          'material-symbols-outlined text-title-md shrink-0',
          toast.variant === 'error'
            ? 'text-light-error dark:text-dark-error'
            : 'text-light-inverse-primary dark:text-dark-inverse-primary',
        )}
        aria-hidden="true"
      >
        {iconName}
      </span>
      <span className="font-label text-label-lg">{toast.message}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => dispatch(clearToast())}
        className="ml-gutter-xs opacity-75 hover:opacity-100"
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );
}

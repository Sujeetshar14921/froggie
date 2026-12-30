import { Button } from '@/shared/ui/Button';

interface JobsEmptyStateProps {
  isLoading: boolean;
  onOpenAddModal: () => void;
  onFocusQuickAdd: () => void;
}

/**
 * Initial loading placeholder and zero-application onboarding state for Job Tracker.
 */
export function JobsEmptyState({
  isLoading,
  onOpenAddModal,
  onFocusQuickAdd,
}: JobsEmptyStateProps) {
  if (isLoading) {
    return (
      <div className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-8 text-center font-body text-body-sm text-light-on-surface-variant">
        Loading your job pipeline...
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-10 text-center flex flex-col items-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-light-primary-container/60 dark:bg-dark-primary-container/60 flex items-center justify-center text-light-primary dark:text-dark-primary">
        <span className="material-symbols-outlined text-[26px]">work_history</span>
      </div>
      <div className="max-w-md flex flex-col gap-1">
        <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
          Start Tracking Your Applied Jobs
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Type a Company & Role in the <b>Quick Log</b> bar above — or open the full form to attach your resume and schedule your first round.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <Button variant="primary" icon="add" onClick={onOpenAddModal}>
          Add Applied Job
        </Button>
        <Button variant="outline" icon="bolt" onClick={onFocusQuickAdd}>
          Use Quick Log Bar
        </Button>
      </div>
    </div>
  );
}

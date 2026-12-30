import { cn } from '@/shared/utils/cn';
import type { JobsViewMode } from '@/features/jobs/config/jobsConfig';

interface JobsPageHeaderProps {
  totalJobs: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  viewMode: JobsViewMode;
  onChangeViewMode: (mode: JobsViewMode) => void;
}

/**
 * Top workspace header with job count badge, search filter, and Board / Timeline layout switcher.
 */
export function JobsPageHeader({
  totalJobs,
  searchQuery,
  onSearchChange,
  viewMode,
  onChangeViewMode,
}: JobsPageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-gutter-md">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Job Pipeline & Scheduler
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
            {totalJobs}
          </span>
        </div>
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
          Log applied jobs in seconds, 3-tap schedule rounds, and clear each stage step-by-step.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <div className="relative flex-1 sm:w-56">
          <span
            className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="text"
            aria-label="Search applied jobs"
            placeholder="Search company, role..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container pl-9 pr-3 py-1.5 font-body text-body-sm focus:border-light-primary focus:outline-none"
          />
        </div>

        {/* Board / List Switcher */}
        <div
          role="group"
          aria-label="Switch job tracker layout"
          className="inline-flex rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-0.5"
        >
          <button
            type="button"
            onClick={() => onChangeViewMode('board')}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-[12px] transition-colors',
              viewMode === 'board'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
            )}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              view_kanban
            </span>
            <span>Board</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('list')}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-[12px] transition-colors',
              viewMode === 'list'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
            )}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              view_agenda
            </span>
            <span>Timeline</span>
          </button>
        </div>
      </div>
    </header>
  );
}

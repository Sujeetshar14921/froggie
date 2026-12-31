import { cn } from '@/shared/utils/cn';

export type DashboardFilterTab = 'all' | 'recent' | 'latex';

interface DashboardProjectsToolbarProps {
  activeTab: DashboardFilterTab;
  onChangeTab: (tab: DashboardFilterTab) => void;
  totalCount: number;
  latexCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

/**
 * Filter tab strip (All Resumes, Recent Edits, LaTeX Projects) and search bar for dashboard projects.
 */
export function DashboardProjectsToolbar({
  activeTab,
  onChangeTab,
  totalCount,
  latexCount,
  searchQuery,
  onSearchChange,
}: DashboardProjectsToolbarProps) {
  const tabs = [
    { id: 'all', label: 'All Resumes', count: totalCount },
    { id: 'recent', label: 'Recent Edits', count: null },
    { id: 'latex', label: 'LaTeX Projects', count: latexCount },
  ] as const;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
      <div
        role="tablist"
        aria-label="Filter resume projects"
        className="w-full sm:w-auto inline-flex flex-nowrap sm:flex-wrap items-center gap-1 overflow-x-auto no-scrollbar rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low dark:bg-dark-surface-container p-1"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeTab(tab.id)}
              className={cn(
                'shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-sm transition-colors',
                active
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
              )}
            >
              <span>{tab.label}</span>
              {tab.count !== null ? (
                <span className="text-[11px] opacity-80 tabular-nums">{tab.count}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="relative w-full sm:w-72">
        <span
          className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          search
        </span>
        <input
          type="text"
          aria-label="Search resumes"
          placeholder="Search resumes by title or role..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container pl-9 pr-3 py-2 font-body text-body-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
        />
      </div>
    </div>
  );
}

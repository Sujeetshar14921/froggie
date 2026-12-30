import { useMemo } from 'react';
import type {
  JobApplication,
  JobApplicationStatus,
  JobRoundItem,
  JobTrackerSummary,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';
import { JobTimelineCard } from './JobTimelineCard';
import {
  ACTIVE_JOB_STATUSES,
  type ClearedRoundPromptInfo,
  type JobsFilterTab,
} from '@/features/jobs/config/jobsConfig';

interface JobTimelineListProps {
  jobs: JobApplication[];
  allJobsCount: number;
  summary?: JobTrackerSummary;
  activeTab: JobsFilterTab;
  onChangeTab: (tab: JobsFilterTab) => void;
  confirmDeleteId: string | null;
  recentlyClearedInfo: ClearedRoundPromptInfo | null;
  onEditJob: (job: JobApplication) => void;
  onRequestDelete: (jobId: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (jobId: string) => void;
  onOpenRoundModal: (job: JobApplication, round: JobRoundItem | null) => void;
  onMarkRoundCleared: (job: JobApplication, round: JobRoundItem) => void;
  onChangeStatus: (job: JobApplication, nextStatus: JobApplicationStatus) => void;
  onDismissClearedPrompt: () => void;
}

/**
 * Detailed timeline list view featuring stage filter pills and expandable round-by-round cards.
 */
export function JobTimelineList({
  jobs,
  allJobsCount,
  summary,
  activeTab,
  onChangeTab,
  confirmDeleteId,
  recentlyClearedInfo,
  onEditJob,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onOpenRoundModal,
  onMarkRoundCleared,
  onChangeStatus,
  onDismissClearedPrompt,
}: JobTimelineListProps) {
  const filterTabs: Array<{ id: JobsFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All Jobs', count: allJobsCount },
    { id: 'applied', label: 'Applied', count: summary?.appliedCount ?? 0 },
    { id: 'active', label: 'In Rounds', count: summary?.inProgressCount ?? 0 },
    { id: 'scheduled', label: 'Scheduled', count: summary?.scheduledCount ?? 0 },
    { id: 'offers', label: 'Offers', count: summary?.offersCount ?? 0 },
    { id: 'closed', label: 'Closed', count: summary?.rejectedCount ?? 0 },
  ];

  const filteredListJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (activeTab === 'applied' && job.status !== 'applied') return false;
      if (activeTab === 'active' && !ACTIVE_JOB_STATUSES.has(job.status)) return false;
      if (activeTab === 'scheduled') {
        const hasScheduled =
          job.status !== 'rejected' &&
          job.status !== 'withdrawn' &&
          job.rounds.some((r) => r.status === 'scheduled');
        if (!hasScheduled) return false;
      }
      if (activeTab === 'offers' && job.status !== 'offer') return false;
      if (
        activeTab === 'closed' &&
        job.status !== 'rejected' &&
        job.status !== 'withdrawn'
      ) {
        return false;
      }
      return true;
    });
  }, [jobs, activeTab]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {filterTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm border transition-colors',
                active
                  ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/40 dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-semibold'
                  : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary',
              )}
            >
              <span>{tab.label}</span>
              <span className="tabular-nums opacity-80">({tab.count})</span>
            </button>
          );
        })}
      </div>

      {filteredListJobs.length === 0 ? (
        <div className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 text-center font-body text-body-sm text-light-on-surface-variant">
          No applications match this filter.
        </div>
      ) : (
        filteredListJobs.map((job) => (
          <JobTimelineCard
            key={job.id}
            job={job}
            isConfirmingDelete={confirmDeleteId === job.id}
            clearedRoundName={
              recentlyClearedInfo?.jobId === job.id
                ? recentlyClearedInfo.roundName
                : null
            }
            onEditJob={onEditJob}
            onRequestDelete={onRequestDelete}
            onCancelDelete={onCancelDelete}
            onConfirmDelete={onConfirmDelete}
            onOpenRoundModal={onOpenRoundModal}
            onMarkRoundCleared={onMarkRoundCleared}
            onChangeStatus={onChangeStatus}
            onDismissClearedPrompt={onDismissClearedPrompt}
          />
        ))
      )}
    </div>
  );
}

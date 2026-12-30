import { useMemo, useState } from 'react';
import {
  JOB_STATUS_META,
  type JobApplication,
  type JobApplicationStatus,
  type JobRoundItem,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';
import { JobKanbanCard } from './JobKanbanCard';
import {
  JOB_BOARD_COLUMNS,
  type ClearedRoundPromptInfo,
} from '@/features/jobs/config/jobsConfig';

interface JobKanbanBoardProps {
  jobs: JobApplication[];
  confirmDeleteId: string | null;
  recentlyClearedInfo: ClearedRoundPromptInfo | null;
  onEditJob: (job: JobApplication) => void;
  onRequestDelete: (jobId: string) => void;
  onConfirmDelete: (jobId: string) => void;
  onOpenRoundModal: (job: JobApplication, round: JobRoundItem | null) => void;
  onMarkRoundCleared: (job: JobApplication, round: JobRoundItem) => void;
  onChangeStatus: (job: JobApplication, nextStatus: JobApplicationStatus) => void;
  onDismissClearedPrompt: () => void;
}

/**
 * 4-column Kanban stage board with a collapsible drawer for closed and rejected applications.
 */
export function JobKanbanBoard({
  jobs,
  confirmDeleteId,
  recentlyClearedInfo,
  onEditJob,
  onRequestDelete,
  onConfirmDelete,
  onOpenRoundModal,
  onMarkRoundCleared,
  onChangeStatus,
  onDismissClearedPrompt,
}: JobKanbanBoardProps) {
  const [showClosedInBoard, setShowClosedInBoard] = useState(false);

  const closedBoardJobs = useMemo(
    () => jobs.filter((j) => j.status === 'rejected' || j.status === 'withdrawn'),
    [jobs],
  );

  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label="Job application stage board"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start"
      >
        {JOB_BOARD_COLUMNS.map((col) => {
          const colJobs = jobs.filter((j) => col.statuses.includes(j.status));
          return (
            <div
              key={col.id}
              className={cn(
                'rounded-xl border border-light-outline-variant dark:border-dark-outline-variant border-t-4 bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 p-3 flex flex-col gap-2.5 min-h-[220px]',
                col.accentClass,
              )}
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div>
                  <div className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {col.title}
                  </div>
                  <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {col.subtitle}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-label text-[11px] font-semibold tabular-nums">
                  {colJobs.length}
                </span>
              </div>

              {colJobs.length === 0 ? (
                <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-4 text-center font-body text-[11px] text-light-on-surface-variant/75">
                  No jobs in {col.title}
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {colJobs.map((job) => (
                    <JobKanbanCard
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
                      onConfirmDelete={onConfirmDelete}
                      onOpenRoundModal={onOpenRoundModal}
                      onMarkRoundCleared={onMarkRoundCleared}
                      onChangeStatus={onChangeStatus}
                      onDismissClearedPrompt={onDismissClearedPrompt}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {closedBoardJobs.length > 0 ? (
        <div className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low/60 dark:bg-dark-surface-container/60">
          <button
            type="button"
            onClick={() => setShowClosedInBoard((prev) => !prev)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-label-md font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            <span>Closed / Rejected Applications ({closedBoardJobs.length})</span>
            <span className="material-symbols-outlined text-[18px]">
              {showClosedInBoard ? 'expand_less' : 'expand_more'}
            </span>
          </button>
          {showClosedInBoard ? (
            <div className="p-3 pt-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {closedBoardJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-title text-title-sm font-medium truncate">
                      {job.company} · {job.role}
                    </div>
                    <div className="font-body text-[11px] text-light-on-surface-variant truncate">
                      {JOB_STATUS_META[job.status].label} • Applied {job.appliedDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onChangeStatus(job, 'interviewing')}
                      className="px-2 py-1 rounded border border-light-outline-variant text-[11px] font-label hover:border-light-primary"
                    >
                      Reopen
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${job.company}`}
                      onClick={() => onConfirmDelete(job.id)}
                      className="w-7 h-7 rounded flex items-center justify-center text-light-error hover:bg-light-error-container/40"
                    >
                      <span className="material-symbols-outlined text-[15px]">delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

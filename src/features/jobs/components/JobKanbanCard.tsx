import { Link } from 'react-router-dom';
import {
  formatRelativeScheduleBadge,
  formatScheduledDateTime,
  JOB_STATUS_META,
  type JobApplication,
  type JobApplicationStatus,
  type JobRoundItem,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';
import { JobClearedPromptBanner } from './JobClearedPromptBanner';
import { getCountdownBadgeStyle } from '@/features/jobs/config/jobsConfig';

interface JobKanbanCardProps {
  job: JobApplication;
  isConfirmingDelete: boolean;
  clearedRoundName: string | null;
  onEditJob: (job: JobApplication) => void;
  onRequestDelete: (jobId: string) => void;
  onConfirmDelete: (jobId: string) => void;
  onOpenRoundModal: (job: JobApplication, round: JobRoundItem | null) => void;
  onMarkRoundCleared: (job: JobApplication, round: JobRoundItem) => void;
  onChangeStatus: (job: JobApplication, nextStatus: JobApplicationStatus) => void;
  onDismissClearedPrompt: () => void;
}

/**
 * Compact Kanban stage card displaying active round countdown, resume link, and stage controls.
 */
export function JobKanbanCard({
  job,
  isConfirmingDelete,
  clearedRoundName,
  onEditJob,
  onRequestDelete,
  onConfirmDelete,
  onOpenRoundModal,
  onMarkRoundCleared,
  onChangeStatus,
  onDismissClearedPrompt,
}: JobKanbanCardProps) {
  const activeRound =
    job.rounds.find(
      (r) => r.status === 'scheduled' || r.status === 'pending_result',
    ) ?? null;
  const countdown = formatRelativeScheduleBadge(activeRound?.scheduledAt);
  const clearedRoundsCount = job.rounds.filter((r) => r.status === 'cleared').length;

  return (
    <article className="rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3 flex flex-col gap-2 shadow-xs">
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <h3 className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
            {job.company}
          </h3>
          <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
            {job.role}
          </p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title="Edit job"
            aria-label={`Edit ${job.company}`}
            onClick={() => onEditJob(job)}
            className="w-6 h-6 rounded flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[15px]">edit</span>
          </button>
          <button
            type="button"
            title="Delete job"
            aria-label={`Delete ${job.company}`}
            onClick={() =>
              isConfirmingDelete ? onConfirmDelete(job.id) : onRequestDelete(job.id)
            }
            className={cn(
              'w-6 h-6 rounded flex items-center justify-center',
              isConfirmingDelete
                ? 'bg-light-error text-light-on-error'
                : 'text-light-error/80 hover:bg-light-error-container/40',
            )}
          >
            <span className="material-symbols-outlined text-[15px]">
              {isConfirmingDelete ? 'check' : 'delete'}
            </span>
          </button>
        </div>
      </div>

      {activeRound ? (
        <button
          type="button"
          onClick={() => onOpenRoundModal(job, activeRound)}
          className="w-full text-left rounded-lg border border-amber-500/35 bg-amber-500/10 dark:bg-amber-950/25 px-2.5 py-1.5 flex items-center justify-between gap-2 hover:opacity-90"
        >
          <div className="min-w-0">
            <div className="font-label text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
              {activeRound.name}
            </div>
            <div className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {formatScheduledDateTime(activeRound.scheduledAt)}
            </div>
          </div>
          {countdown ? (
            <span
              className={cn(
                'shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-label font-semibold',
                getCountdownBadgeStyle(countdown.tone),
              )}
            >
              {countdown.label}
            </span>
          ) : null}
        </button>
      ) : (
        <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span>
            {clearedRoundsCount} step{clearedRoundsCount === 1 ? '' : 's'} cleared
          </span>
          {job.resumeId && job.resumeTitle ? (
            <Link
              to={`/resume?id=${encodeURIComponent(job.resumeId)}`}
              className="text-light-primary dark:text-dark-primary hover:underline truncate max-w-[120px]"
            >
              {job.resumeTitle}
            </Link>
          ) : null}
        </div>
      )}

      {clearedRoundName ? (
        <JobClearedPromptBanner
          roundName={clearedRoundName}
          onScheduleNext={() => onOpenRoundModal(job, null)}
          onMarkOffer={() => onChangeStatus(job, 'offer')}
          onDismiss={onDismissClearedPrompt}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenRoundModal(job, null)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] hover:border-light-primary"
          >
            <span className="material-symbols-outlined text-[13px]">event</span>
            <span>Schedule</span>
          </button>
          {activeRound ? (
            <button
              type="button"
              onClick={() => onMarkRoundCleared(job, activeRound)}
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-emerald-600 text-white font-label text-[11px] font-medium hover:opacity-90"
            >
              <span>Clear ✓</span>
            </button>
          ) : null}
        </div>

        <select
          aria-label={`Stage for ${job.company}`}
          value={job.status}
          onChange={(e) =>
            onChangeStatus(job, e.target.value as JobApplicationStatus)
          }
          className="rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-transparent px-1.5 py-0.5 text-[10px] font-label focus:outline-none max-w-[95px]"
        >
          {(Object.keys(JOB_STATUS_META) as JobApplicationStatus[]).map((k) => (
            <option
              key={k}
              value={k}
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {JOB_STATUS_META[k].label}
            </option>
          ))}
        </select>
      </div>
    </article>
  );
}

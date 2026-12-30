import { Link } from 'react-router-dom';
import {
  formatScheduledDateTime,
  JOB_STATUS_META,
  ROUND_STATUS_META,
  type JobApplication,
  type JobApplicationStatus,
  type JobRoundItem,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';
import { JobClearedPromptBanner } from './JobClearedPromptBanner';

interface JobTimelineCardProps {
  job: JobApplication;
  isConfirmingDelete: boolean;
  clearedRoundName: string | null;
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
 * Full-width timeline application card showing full metadata, interactive round chain, and meeting actions.
 */
export function JobTimelineCard({
  job,
  isConfirmingDelete,
  clearedRoundName,
  onEditJob,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onOpenRoundModal,
  onMarkRoundCleared,
  onChangeStatus,
  onDismissClearedPrompt,
}: JobTimelineCardProps) {
  const statusMeta = JOB_STATUS_META[job.status];
  const activePendingRound =
    job.rounds.find(
      (r) => r.status === 'scheduled' || r.status === 'pending_result',
    ) ?? null;

  return (
    <article className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-5 flex flex-col gap-3 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-title text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
              {job.company}
            </h2>
            <span className="text-light-on-surface-variant">—</span>
            <span className="font-body text-body-md font-medium">{job.role}</span>
            {job.jobUrl ? (
              <a
                href={job.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[11px] font-label text-light-primary dark:text-dark-primary hover:underline"
              >
                <span>Posting</span>
                <span className="material-symbols-outlined text-[13px]">open_in_new</span>
              </a>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[12px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>Applied {job.appliedDate}</span>
            {job.workMode ? <span className="capitalize">• {job.workMode}</span> : null}
            {job.location ? <span>• {job.location}</span> : null}
            {job.salary ? <span>• {job.salary}</span> : null}
            {job.resumeId && job.resumeTitle ? (
              <Link
                to={`/resume?id=${encodeURIComponent(job.resumeId)}`}
                className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline"
              >
                <span className="material-symbols-outlined text-[13px]">description</span>
                <span>{job.resumeTitle}</span>
              </Link>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label={`Change status for ${job.company} ${job.role}`}
            value={job.status}
            onChange={(e) =>
              onChangeStatus(job, e.target.value as JobApplicationStatus)
            }
            className={cn(
              'rounded-full px-3 py-1 font-label text-label-sm font-medium focus:outline-none cursor-pointer',
              statusMeta.badgeClass,
            )}
          >
            {(Object.keys(JOB_STATUS_META) as JobApplicationStatus[]).map((key) => (
              <option
                key={key}
                value={key}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {JOB_STATUS_META[key].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            title="Edit job details"
            aria-label={`Edit ${job.company}`}
            onClick={() => onEditJob(job)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[17px]">edit</span>
          </button>

          {isConfirmingDelete ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onConfirmDelete(job.id)}
                className="px-2 py-1 rounded bg-light-error text-light-on-error text-[11px] font-label"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={onCancelDelete}
                className="px-2 py-1 rounded bg-light-surface-container text-[11px] font-label"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              title="Delete job application"
              aria-label={`Delete ${job.company}`}
              onClick={() => onRequestDelete(job.id)}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/40"
            >
              <span className="material-symbols-outlined text-[17px]">delete</span>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-lg bg-light-surface-container-low/80 dark:bg-dark-surface-container/70 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {job.rounds.map((round, idx) => {
            const rMeta = ROUND_STATUS_META[round.status];
            return (
              <div key={round.id} className="inline-flex items-center gap-2">
                {idx > 0 ? (
                  <span
                    className="material-symbols-outlined text-[15px] text-light-on-surface-variant/60"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => onOpenRoundModal(job, round)}
                  title={`Click to edit or update "${round.name}"`}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-label text-[12px] transition-opacity hover:opacity-85',
                    rMeta.chipClass,
                  )}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {rMeta.icon}
                  </span>
                  <span className="font-medium">{round.name}</span>
                  {round.status === 'scheduled' && round.scheduledAt ? (
                    <span className="opacity-85 text-[11px] font-mono">
                      • {formatScheduledDateTime(round.scheduledAt)}
                    </span>
                  ) : null}
                </button>
              </div>
            );
          })}
        </div>

        {clearedRoundName ? (
          <JobClearedPromptBanner
            roundName={clearedRoundName}
            onScheduleNext={() => onOpenRoundModal(job, null)}
            onMarkOffer={() => onChangeStatus(job, 'offer')}
            onDismiss={onDismissClearedPrompt}
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon="event"
              onClick={() => onOpenRoundModal(job, null)}
            >
              Schedule Next Round
            </Button>

            {activePendingRound ? (
              <button
                type="button"
                onClick={() => onMarkRoundCleared(job, activePendingRound)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-label text-label-sm font-medium hover:opacity-90"
              >
                <span className="material-symbols-outlined text-[15px]">check_circle</span>
                <span>Mark &quot;{activePendingRound.name}&quot; Cleared</span>
              </button>
            ) : null}
          </div>

          {activePendingRound?.meetingUrl ? (
            <a
              href={activePendingRound.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-label-sm font-label text-light-primary dark:text-dark-primary hover:underline"
            >
              <span className="material-symbols-outlined text-[15px]">videocam</span>
              <span>Join Round Link</span>
            </a>
          ) : null}
        </div>
      </div>

      {job.notes ? (
        <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
          {job.notes}
        </p>
      ) : null}
    </article>
  );
}

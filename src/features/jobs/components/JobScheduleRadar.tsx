import { Link } from 'react-router-dom';
import {
  buildGoogleCalendarUrl,
  formatRelativeScheduleBadge,
  formatScheduledDateTime,
  type JobApplication,
  type JobRoundItem,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';
import { getCountdownBadgeStyle, type ScheduledRadarItem } from '@/features/jobs/config/jobsConfig';

interface JobScheduleRadarProps {
  items: ScheduledRadarItem[];
  onMarkRoundCleared: (job: JobApplication, round: JobRoundItem) => void;
}

/**
 * Upcoming interview radar strip sorted soonest-first with meeting, Google Calendar, AI Prep, and quick-clear actions.
 */
export function JobScheduleRadar({
  items,
  onMarkRoundCleared,
}: JobScheduleRadarProps) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Upcoming interview radar"
      className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-emerald-500/10 dark:from-amber-950/30 dark:via-dark-surface-container-low dark:to-emerald-950/25 p-4 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface">
          <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-300">
            upcoming
          </span>
          <span>Upcoming Schedule Radar ({items.length})</span>
        </div>
        <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Sorted soonest first • Add to Google Calendar or Practice Mock Interview directly
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {items.slice(0, 6).map(({ job, round }) => {
          const countdown = formatRelativeScheduleBadge(round.scheduledAt);
          return (
            <div
              key={`${job.id}:${round.id}`}
              className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3 flex flex-col justify-between gap-2.5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-label text-label-md font-semibold truncate">
                    {job.company} · {round.name}
                  </div>
                  <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {job.role} • {formatScheduledDateTime(round.scheduledAt)}
                  </div>
                </div>
                {countdown ? (
                  <span
                    className={cn(
                      'shrink-0 px-2 py-0.5 rounded-full border font-label text-[10px] font-semibold',
                      getCountdownBadgeStyle(countdown.tone),
                    )}
                  >
                    {countdown.label}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                <div className="flex items-center gap-1">
                  {round.meetingUrl ? (
                    <a
                      href={round.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-primary/12 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary font-label text-[11px] font-medium hover:opacity-85"
                    >
                      <span className="material-symbols-outlined text-[13px]">videocam</span>
                      <span>Join</span>
                    </a>
                  ) : null}
                  <a
                    href={buildGoogleCalendarUrl({
                      company: job.company,
                      role: job.role,
                      roundName: round.name,
                      scheduledAt: round.scheduledAt!,
                      meetingUrl: round.meetingUrl,
                      notes: round.notes,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Save to Google Calendar"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] hover:border-light-primary"
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      calendar_add_on
                    </span>
                    <span>G-Cal</span>
                  </a>
                  <Link
                    to="/interviewer"
                    title="Practice AI mock interview for this round"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] hover:border-light-primary"
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      record_voice_over
                    </span>
                    <span>Prep</span>
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => onMarkRoundCleared(job, round)}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white font-label text-[11px] font-medium hover:opacity-90"
                >
                  Cleared ✓
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

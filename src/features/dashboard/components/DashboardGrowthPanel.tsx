import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { DailyPracticeDay, GrowthAnalyticsSnapshot } from '@/features/interviewer/types';
import {
  formatRelativeScheduleBadge,
  formatScheduledDateTime,
  type JobTrackerSummary,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';

interface DashboardGrowthPanelProps {
  analytics?: GrowthAnalyticsSnapshot;
  isLoading?: boolean;
  jobSummary?: JobTrackerSummary;
  isLoadingJobs?: boolean;
}

interface HeatmapCell {
  dateIso: string;
  displayDate: string;
  actionsCount: number;
  interviewsCount: number;
  resumeUpdatesCount: number;
  isFuture: boolean;
  isToday: boolean;
}

function getHeatmapTileClass(actionsCount: number): string {
  if (actionsCount <= 0) {
    return 'bg-light-surface-container-high/80 dark:bg-white/[0.07]';
  }
  if (actionsCount === 1) {
    return 'bg-emerald-500/35 dark:bg-emerald-500/30';
  }
  if (actionsCount <= 4) {
    return 'bg-emerald-500/60 dark:bg-emerald-500/55';
  }
  if (actionsCount <= 14) {
    return 'bg-emerald-500/85 dark:bg-emerald-500/80';
  }
  return 'bg-emerald-600 dark:bg-emerald-400';
}

function buildCompactStreakGrid(analytics: GrowthAnalyticsSnapshot): {
  weeks: HeatmapCell[][];
  monthMarkers: Array<{ label: string; colIndex: number }>;
  totalActiveDays: number;
} {
  const dayMap = new Map<string, DailyPracticeDay>();
  for (const d of analytics.last7Days) {
    dayMap.set(d.dateIso, d);
  }
  for (const d of analytics.activityHistory ?? []) {
    dayMap.set(d.dateIso, d);
  }

  const anchorIso =
    analytics.last7Days[analytics.last7Days.length - 1]?.dateIso ??
    new Date().toISOString().slice(0, 10);
  const anchorDate = new Date(`${anchorIso}T00:00:00Z`);

  const anchorDow = anchorDate.getUTCDay();
  const gridEnd = new Date(anchorDate);
  gridEnd.setUTCDate(anchorDate.getUTCDate() + (6 - anchorDow));

  // 16 weeks keeps dotted grid crisp, balanced, and compact vertically
  const WEEK_COUNT = 16;
  const gridStart = new Date(gridEnd);
  gridStart.setUTCDate(gridEnd.getUTCDate() - (WEEK_COUNT * 7 - 1));

  const weeks: HeatmapCell[][] = [];
  const monthMarkers: Array<{ label: string; colIndex: number }> = [];
  let prevLabeledMonth = -1;
  let lastMarkerCol = -4;

  for (let w = 0; w < WEEK_COUNT; w += 1) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const dt = new Date(gridStart);
      dt.setUTCDate(gridStart.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);
      const entry = dayMap.get(iso);
      const monthIdx = dt.getUTCMonth();

      if (dt.getUTCDate() <= 7 && monthIdx !== prevLabeledMonth && w - lastMarkerCol >= 3) {
        monthMarkers.push({
          label: dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
          colIndex: w,
        });
        prevLabeledMonth = monthIdx;
        lastMarkerCol = w;
      }

      col.push({
        dateIso: iso,
        displayDate: dt.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        }),
        actionsCount: Number(entry?.actionsCount ?? 0),
        interviewsCount: Number(entry?.interviewsCount ?? 0),
        resumeUpdatesCount: Number(entry?.resumeUpdatesCount ?? 0),
        isFuture: iso > anchorIso,
        isToday: iso === anchorIso,
      });
    }
    weeks.push(col);
  }

  let computedActive = 0;
  dayMap.forEach((d) => {
    if (d.actionsCount > 0) computedActive += 1;
  });

  return {
    weeks,
    monthMarkers,
    totalActiveDays: analytics.totalActiveDays ?? computedActive,
  };
}

function getComparisonBarVisual(
  score: number,
  prevScore: number | null,
): { barClass: string; badgeText: string; trendLabel: string } {
  if (prevScore === null) {
    return {
      barClass: 'bg-gradient-to-t from-indigo-600 to-sky-400',
      badgeText: 'Base',
      trendLabel: 'Baseline interview',
    };
  }
  const diff = score - prevScore;
  if (diff > 0) {
    return {
      barClass: 'bg-gradient-to-t from-emerald-600 to-teal-400',
      badgeText: `+${diff}%`,
      trendLabel: `Improved +${diff}% vs previous`,
    };
  }
  if (diff < 0) {
    return {
      barClass: 'bg-gradient-to-t from-rose-600 to-orange-400',
      badgeText: `${diff}%`,
      trendLabel: `Down ${diff}% vs previous`,
    };
  }
  return {
    barClass: 'bg-gradient-to-t from-amber-500 to-yellow-400',
    badgeText: '0%',
    trendLabel: 'Same as previous interview',
  };
}

export function DashboardGrowthPanel({
  analytics,
  isLoading = false,
  jobSummary,
  isLoadingJobs = false,
}: DashboardGrowthPanelProps) {
  const streakGrid = useMemo(
    () => (analytics ? buildCompactStreakGrid(analytics) : null),
    [analytics],
  );

  if (isLoading || !analytics || !streakGrid) {
    return (
      <section
        aria-label="Job tracker, interview readiness, and practice streak"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 animate-pulse"
      >
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-40 rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
          />
        ))}
      </section>
    );
  }

  const totalApplied = jobSummary?.totalApplications ?? 0;
  const appliedCount = jobSummary?.appliedCount ?? 0;
  const inProgressCount = jobSummary?.inProgressCount ?? 0;
  const offersCount = jobSummary?.offersCount ?? 0;
  const rejectedCount = jobSummary?.rejectedCount ?? 0;
  const scheduledCount = jobSummary?.scheduledCount ?? 0;
  const nextScheduled = jobSummary?.nextScheduledJob ?? null;
  const nextCountdown = formatRelativeScheduleBadge(nextScheduled?.scheduledAt);

  // Show up to 6 recent completed interviews chronologically (oldest -> newest)
  const chronologicalSessions = [...analytics.recentSessions].slice(0, 6).reverse();
  const latestSession = chronologicalSessions[chronologicalSessions.length - 1] ?? null;
  const prevSession =
    chronologicalSessions.length >= 2
      ? chronologicalSessions[chronologicalSessions.length - 2]
      : null;
  const latestVsPrevDelta =
    latestSession && prevSession
      ? latestSession.overallScorePct - prevSession.overallScorePct
      : null;
  const displayHeadlineScore = latestSession
    ? latestSession.overallScorePct
    : analytics.interviewCurrentAvgPct;

  return (
    <section
      aria-label="Job application status, interview performance graph, and practice streak"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
    >
      {/* Card 1: Clean Compact Job Applications Status */}
      <article className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Job Applications
            </p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="font-headline text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {isLoadingJobs && !jobSummary ? '...' : totalApplied}
              </span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[11px] font-label font-medium tabular-nums',
                  scheduledCount > 0
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                )}
              >
                {scheduledCount > 0
                  ? `${scheduledCount} scheduled`
                  : `${inProgressCount} active`}
              </span>
            </div>
          </div>

          <Link
            to="/jobs"
            title="Open Job Tracker"
            className="w-8 h-8 rounded-lg bg-light-primary-container/60 dark:bg-dark-primary-container/60 flex items-center justify-center text-light-primary dark:text-dark-primary hover:opacity-85 shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              work
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <div className="rounded-lg bg-sky-500/10 px-1.5 py-1.5 text-center">
            <div className="font-headline text-title-sm font-semibold text-sky-700 dark:text-sky-300 tabular-nums leading-tight">
              {appliedCount}
            </div>
            <div className="font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Applied
            </div>
          </div>
          <div className="rounded-lg bg-amber-500/10 px-1.5 py-1.5 text-center">
            <div className="font-headline text-title-sm font-semibold text-amber-700 dark:text-amber-300 tabular-nums leading-tight">
              {inProgressCount}
            </div>
            <div className="font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Rounds
            </div>
          </div>
          <div className="rounded-lg bg-emerald-500/12 px-1.5 py-1.5 text-center">
            <div className="font-headline text-title-sm font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums leading-tight">
              {offersCount}
            </div>
            <div className="font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Offers
            </div>
          </div>
          <div className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container px-1.5 py-1.5 text-center">
            <div className="font-headline text-title-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums leading-tight">
              {rejectedCount}
            </div>
            <div className="font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Closed
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {nextScheduled && nextCountdown ? (
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-label text-[10px] font-semibold">
                {nextCountdown.label}
              </span>
            ) : null}
            <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {nextScheduled
                ? `${nextScheduled.company} · ${formatScheduledDateTime(nextScheduled.scheduledAt)}`
                : 'No upcoming schedule'}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 font-label font-medium">
            <Link
              to="/jobs?new=1"
              className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary hover:underline"
            >
              + Add
            </Link>
            <Link
              to="/jobs"
              className="text-light-primary dark:text-dark-primary hover:underline"
            >
              Manage →
            </Link>
          </div>
        </div>
      </article>

      {/* Card 2: Colorful Previous-vs-Current Interview Performance Bar Graph */}
      <article className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Interview Readiness
            </p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="font-headline text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {displayHeadlineScore}%
              </span>
              {latestVsPrevDelta !== null ? (
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[11px] font-label font-semibold tabular-nums',
                    latestVsPrevDelta > 0
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : latestVsPrevDelta < 0
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
                  )}
                >
                  {latestVsPrevDelta > 0
                    ? `+${latestVsPrevDelta}% ↑ vs prev`
                    : latestVsPrevDelta < 0
                      ? `${latestVsPrevDelta}% ↓ vs prev`
                      : '0% vs prev'}
                </span>
              ) : chronologicalSessions.length === 1 ? (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-label font-medium bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  Baseline
                </span>
              ) : null}
            </div>
          </div>

          <span
            title="Average camera & focus integrity score"
            className="px-2 py-0.5 rounded-full text-[11px] font-label font-medium bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container shrink-0"
          >
            Integrity {analytics.averageIntegrityPct}%
          </span>
        </div>

        {/* Compact Colorful Vertical Comparison Bar Graph */}
        <div className="relative h-[70px] flex items-end gap-2 px-1 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50">
          {/* Subtle 50% horizontal guide */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-light-outline-variant/35 dark:border-dark-outline-variant/35"
          />

          {chronologicalSessions.length > 0 ? (
            Array.from({ length: 6 }, (_, slotIdx) => {
              const session = chronologicalSessions[slotIdx];
              if (!session) {
                return (
                  <div
                    key={`empty-${slotIdx}`}
                    className="flex-1 max-w-[34px] h-full flex flex-col justify-end items-center"
                  >
                    <div className="w-full h-1 rounded-t bg-light-surface-container-high/50 dark:bg-white/[0.06]" />
                  </div>
                );
              }
              const prevScore =
                slotIdx > 0 ? chronologicalSessions[slotIdx - 1].overallScorePct : null;
              const visual = getComparisonBarVisual(session.overallScorePct, prevScore);
              const heightPct = Math.max(8, Math.round(Math.min(100, session.overallScorePct) * 0.78));

              return (
                <div
                  key={session.id}
                  title={`${session.targetRole}: ${session.overallScorePct}% — ${visual.trendLabel} (${session.integrityScorePct}% integrity)`}
                  className="relative flex-1 max-w-[34px] h-full flex flex-col justify-end items-center"
                >
                  <span className="shrink-0 text-[9px] font-mono font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums leading-none mb-0.5">
                    {session.overallScorePct}%
                  </span>
                  <div
                    className={cn(
                      'w-full rounded-t-md shadow-xs transition-all duration-300',
                      visual.barClass,
                    )}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[11px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Run your first AI mock interview to compare scores.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="flex items-center gap-2 text-[10px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Up</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>Down</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              <span>Base</span>
            </span>
            <span className="opacity-70">· {analytics.interviewSessionsCount} runs</span>
          </div>
          <Link
            to="/interviewer"
            className="text-label-sm font-label font-medium text-light-primary dark:text-dark-primary hover:underline shrink-0"
          >
            Start Interview →
          </Link>
        </div>
      </article>

      {/* Card 3: Compact LeetCode-Style Streak */}
      <article className="md:col-span-2 xl:col-span-1 rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Practice Streaks
            </p>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="inline-flex items-center gap-1 font-headline text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                <span
                  className={cn(
                    'material-symbols-outlined text-[19px]',
                    analytics.currentStreakDays > 0
                      ? 'text-amber-500'
                      : 'text-light-on-surface-variant/60',
                  )}
                  aria-hidden="true"
                >
                  local_fire_department
                </span>
                <span>
                  {analytics.currentStreakDays}d
                </span>
              </span>
              <span className="text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Best {analytics.longestStreakDays}d
              </span>
            </div>
          </div>

          <span
            className={cn(
              'px-2 py-0.5 rounded-full text-[11px] font-label font-medium inline-flex items-center gap-1 shrink-0',
              analytics.practicedToday
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-warning/15 text-warning',
            )}
          >
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              {analytics.practicedToday ? 'verified' : 'schedule'}
            </span>
            <span>{analytics.practicedToday ? 'Today Done' : 'Pending'}</span>
          </span>
        </div>

        {/* Compact Dotted Streak Calendar */}
        <div className="flex flex-col gap-1">
          <div className="relative h-3.5 text-[10px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {streakGrid.monthMarkers.map((marker) => (
              <span
                key={`${marker.label}-${marker.colIndex}`}
                style={{ left: `${(marker.colIndex / streakGrid.weeks.length) * 100}%` }}
                className="absolute top-0 leading-none whitespace-nowrap"
              >
                {marker.label}
              </span>
            ))}
          </div>

          <div className="grid grid-flow-col auto-cols-fr gap-[3px]">
            {streakGrid.weeks.map((week, wIdx) => (
              <div key={wIdx} className="grid grid-rows-7 gap-[3px] place-items-center">
                {week.map((cell) => (
                  <div
                    key={cell.dateIso}
                    title={
                      cell.isFuture
                        ? ''
                        : `${cell.displayDate}: ${cell.actionsCount} action${cell.actionsCount === 1 ? '' : 's'}`
                    }
                    className={cn(
                      'w-2 h-2 rounded-full',
                      cell.isFuture
                        ? 'opacity-0 pointer-events-none'
                        : getHeatmapTileClass(cell.actionsCount),
                      cell.isToday &&
                      !cell.isFuture &&
                      'ring-1 ring-offset-1 ring-offset-light-surface-container-lowest dark:ring-offset-dark-surface-container-low ring-emerald-400 dark:ring-emerald-300',
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-[10px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span>
            Today: {analytics.todayActionsCount}/{analytics.dailyGoalActions} · {streakGrid.totalActiveDays} active days
          </span>
          <div className="inline-flex items-center gap-1 shrink-0" aria-label="Activity intensity legend">
            <span>Less</span>
            <span className="w-2 h-2 rounded-full bg-light-surface-container-high/80 dark:bg-white/[0.07]" />
            <span className="w-2 h-2 rounded-full bg-emerald-500/45" />
            <span className="w-2 h-2 rounded-full bg-emerald-500/80" />
            <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            <span>More</span>
          </div>
        </div>
      </article>
    </section>
  );
}

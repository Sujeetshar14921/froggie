import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { DailyPracticeDay, GrowthAnalyticsSnapshot } from '../../types/interviewer';
import { cn } from '../../utils/cn';

interface DashboardGrowthPanelProps {
  analytics?: GrowthAnalyticsSnapshot;
  isLoading?: boolean;
}

interface HeatmapCell {
  dateIso: string;
  displayDate: string;
  actionsCount: number;
  interviewsCount: number;
  resumeUpdatesCount: number;
  isFuture: boolean;
  isToday: boolean;
  monthIndex: number;
  dayOfMonth: number;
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

function buildLeetCodeStreakGrid(analytics: GrowthAnalyticsSnapshot): {
  weeks: HeatmapCell[][];
  monthLabels: Array<string | null>;
  totalActiveDays: number;
  totalActionsCount: number;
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

  // End grid on the Saturday of the current week (7 rows: Sun..Sat, just like LeetCode)
  const anchorDow = anchorDate.getUTCDay();
  const gridEnd = new Date(anchorDate);
  gridEnd.setUTCDate(anchorDate.getUTCDate() + (6 - anchorDow));

  const WEEK_COUNT = 22;
  const gridStart = new Date(gridEnd);
  gridStart.setUTCDate(gridEnd.getUTCDate() - (WEEK_COUNT * 7 - 1));

  const weeks: HeatmapCell[][] = [];
  const monthLabels: Array<string | null> = [];
  let prevLabeledMonth = -1;

  for (let w = 0; w < WEEK_COUNT; w += 1) {
    const col: HeatmapCell[] = [];
    let labelForWeek: string | null = null;

    for (let d = 0; d < 7; d += 1) {
      const dt = new Date(gridStart);
      dt.setUTCDate(gridStart.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);
      const entry = dayMap.get(iso);
      const monthIdx = dt.getUTCMonth();
      const dom = dt.getUTCDate();

      if (dom <= 7 && monthIdx !== prevLabeledMonth && !labelForWeek) {
        labelForWeek = dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
        prevLabeledMonth = monthIdx;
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
        monthIndex: monthIdx,
        dayOfMonth: dom,
      });
    }

    weeks.push(col);
    monthLabels.push(labelForWeek);
  }

  let computedActive = 0;
  let computedActions = 0;
  dayMap.forEach((d) => {
    if (d.actionsCount > 0) computedActive += 1;
    computedActions += Number(d.actionsCount ?? 0);
  });

  return {
    weeks,
    monthLabels,
    totalActiveDays: analytics.totalActiveDays ?? computedActive,
    totalActionsCount: analytics.totalActionsCount ?? computedActions,
  };
}

export function DashboardGrowthPanel({ analytics, isLoading = false }: DashboardGrowthPanelProps) {
  if (isLoading || !analytics) {
    return (
      <section
        aria-label="Growth and daily practice overview"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse"
      >
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-44 rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
          />
        ))}
      </section>
    );
  }

  const resumeDelta = analytics.resumeCurrentAvgScore - analytics.resumeInitialAvgScore;
  const interviewDelta = analytics.interviewCurrentAvgPct - analytics.interviewInitialScorePct;
  const goalPct = Math.min(
    100,
    Math.round((analytics.todayActionsCount / Math.max(1, analytics.dailyGoalActions)) * 100),
  );
  const actionsRemaining = Math.max(0, analytics.dailyGoalActions - analytics.todayActionsCount);

  // Show up to 6 recent sessions chronologically (oldest -> newest) for intuitive trend bars
  const chronologicalSessions = [...analytics.recentSessions].slice(0, 6).reverse();
  const streakGrid = useMemo(() => buildLeetCodeStreakGrid(analytics), [analytics]);

  return (
    <section
      aria-label="Resume growth, interview progress, and daily streak"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
    >
      {/* Card 1: Resume Growth & ATS Score Progress */}
      <article className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-5 flex flex-col justify-between gap-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Resume ATS Growth
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="font-headline text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                {analytics.resumeCurrentAvgScore}%
              </span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[11px] font-label font-medium',
                  resumeDelta >= 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-light-error-container text-light-on-error-container',
                )}
              >
                {resumeDelta >= 0 ? `+${resumeDelta}` : resumeDelta} pts vs start
              </span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-light-primary-container/60 dark:bg-dark-primary-container/60 flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              trending_up
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>Initial baseline: {analytics.resumeInitialAvgScore}%</span>
            <span>{analytics.resumeFixesAppliedCount} fixes applied</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={analytics.resumeCurrentAvgScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Average resume readiness score"
            className="h-2.5 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, analytics.resumeCurrentAvgScore))}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <span className="text-[11px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Auto-tracked from ATS & LaTeX edits
          </span>
          <Link
            to="/ats"
            className="text-label-sm font-label font-medium text-light-primary dark:text-dark-primary hover:underline shrink-0"
          >
            Run ATS Check →
          </Link>
        </div>
      </article>

      {/* Card 2: AI Interviewer Growth + Proctored Integrity */}
      <article className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-5 flex flex-col justify-between gap-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Interview Readiness
            </p>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <span className="font-headline text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                {analytics.interviewCurrentAvgPct}%
              </span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[11px] font-label font-medium',
                  interviewDelta >= 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-warning/15 text-warning',
                )}
              >
                {interviewDelta >= 0 ? `+${interviewDelta}%` : `${interviewDelta}%`} growth
              </span>
            </div>
          </div>

          <span
            title="Average camera & focus integrity score"
            className="px-2.5 py-1 rounded-full text-[11px] font-label font-medium bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container shrink-0"
          >
            Integrity {analytics.averageIntegrityPct}%
          </span>
        </div>

        {/* Mini Trend Bars across recent sessions */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end gap-1.5 h-12 pt-1">
            {chronologicalSessions.length > 0 ? (
              chronologicalSessions.map((session, idx) => (
                <div
                  key={session.id}
                  title={`${session.targetRole}: ${session.overallScorePct}% (${session.integrityScorePct}% integrity)`}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                >
                  <div className="w-full h-full flex items-end">
                    <div
                      className={cn(
                        'w-full rounded-t-md transition-all',
                        idx === chronologicalSessions.length - 1
                          ? 'bg-light-primary dark:bg-dark-primary'
                          : 'bg-light-primary/45 dark:bg-dark-primary/45',
                      )}
                      style={{ height: `${Math.max(14, session.overallScorePct)}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <div className="w-full h-full flex items-center text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Complete your first mock interview to unlock score trend bars.
              </div>
            )}
          </div>
          <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>{analytics.interviewSessionsCount} mock interview{analytics.interviewSessionsCount === 1 ? '' : 's'}</span>
            <span>
              {chronologicalSessions.length > 0
                ? `Latest: ${chronologicalSessions[chronologicalSessions.length - 1]?.overallScorePct ?? 0}%`
                : 'No runs yet'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <span className="text-[11px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Voice + Text + Webcam Guard
          </span>
          <Link
            to="/interviewer"
            className="text-label-sm font-label font-medium text-light-primary dark:text-dark-primary hover:underline shrink-0"
          >
            Start Interview →
          </Link>
        </div>
      </article>

      {/* Card 3: LeetCode-Style Streak & Contribution Calendar */}
      <article className="md:col-span-2 xl:col-span-1 rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Practice Streaks
            </p>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="inline-flex items-center gap-1 font-headline text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                <span
                  className={cn(
                    'material-symbols-outlined text-[22px]',
                    analytics.currentStreakDays > 0
                      ? 'text-amber-500'
                      : 'text-light-on-surface-variant/60',
                  )}
                  aria-hidden="true"
                >
                  local_fire_department
                </span>
                <span>
                  {analytics.currentStreakDays} Day{analytics.currentStreakDays === 1 ? '' : 's'}
                </span>
              </span>
              <span className="text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Max: {analytics.longestStreakDays}d • Active: {streakGrid.totalActiveDays}d
              </span>
            </div>
          </div>

          <span
            className={cn(
              'px-2.5 py-1 rounded-full text-[11px] font-label font-medium inline-flex items-center gap-1 shrink-0',
              analytics.practicedToday
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-warning/15 text-warning',
            )}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {analytics.practicedToday ? 'verified' : 'schedule'}
            </span>
            <span>{analytics.practicedToday ? 'Practiced Today' : 'Pending Today'}</span>
          </span>
        </div>

        {/* Today's Compact Goal Progress */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>
              Today: {analytics.todayActionsCount} / {analytics.dailyGoalActions} actions
            </span>
            <span>
              {actionsRemaining === 0 ? 'Daily goal met' : `${actionsRemaining} more today`}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={goalPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily practice goal completion"
            className="h-1.5 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
          >
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                analytics.practicedToday ? 'bg-emerald-500' : 'bg-warning',
              )}
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        {/* LeetCode-style Contribution Heatmap */}
        <div className="flex flex-col gap-1.5 pt-0.5">
          <div className="w-full overflow-x-auto no-scrollbar">
            <div className="min-w-[270px] flex flex-col gap-1">
              {/* Month Axis Labels */}
              <div className="grid grid-flow-col auto-cols-fr gap-[3px]">
                {streakGrid.monthLabels.map((lbl, wIdx) => (
                  <span
                    key={wIdx}
                    className="h-3.5 text-[10px] leading-none font-label text-light-on-surface-variant dark:text-dark-on-surface-variant truncate"
                  >
                    {lbl ?? ''}
                  </span>
                ))}
              </div>

              {/* 7-Row x 22-Week Activity Squares */}
              <div className="grid grid-flow-col auto-cols-fr gap-[3px]">
                {streakGrid.weeks.map((week, wIdx) => (
                  <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                    {week.map((cell) => (
                      <div
                        key={cell.dateIso}
                        title={
                          cell.isFuture
                            ? ''
                            : cell.actionsCount > 0
                              ? `${cell.actionsCount} action${cell.actionsCount === 1 ? '' : 's'} on ${cell.displayDate} (${cell.interviewsCount} interview, ${cell.resumeUpdatesCount} resume edit)`
                              : `No activity on ${cell.displayDate}`
                        }
                        aria-label={
                          cell.isFuture
                            ? undefined
                            : `${cell.displayDate}: ${cell.actionsCount} actions`
                        }
                        className={cn(
                          'w-full aspect-square rounded-[2.5px] transition-colors',
                          cell.isFuture
                            ? 'opacity-0 pointer-events-none'
                            : getHeatmapTileClass(cell.actionsCount),
                          cell.isToday &&
                            !cell.isFuture &&
                            'ring-1 ring-emerald-400 dark:ring-emerald-300',
                        )}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Stats + Less..More Legend */}
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>{streakGrid.totalActionsCount} total actions</span>
            <div className="inline-flex items-center gap-1 shrink-0" aria-label="Activity intensity legend">
              <span>Less</span>
              <span className="w-2.5 h-2.5 rounded-[2px] bg-light-surface-container-high/80 dark:bg-white/[0.07]" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500/35 dark:bg-emerald-500/30" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500/60 dark:bg-emerald-500/55" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-500/85 dark:bg-emerald-500/80" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-400" />
              <span>More</span>
            </div>
          </div>
        </div>
      </article>
    </section>
  );
}

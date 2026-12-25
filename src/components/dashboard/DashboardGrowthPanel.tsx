import { Link } from 'react-router-dom';
import type { GrowthAnalyticsSnapshot } from '../../types/interviewer';
import { cn } from '../../utils/cn';

interface DashboardGrowthPanelProps {
  analytics?: GrowthAnalyticsSnapshot;
  isLoading?: boolean;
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

      {/* Card 3: Daily Practice Streak & 7-Day Activity Tracker */}
      <article className="md:col-span-2 xl:col-span-1 rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-5 flex flex-col justify-between gap-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-label text-label-sm uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Daily Practice Habit
            </p>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <span className="font-headline text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                {analytics.currentStreakDays} Day{analytics.currentStreakDays === 1 ? '' : 's'}
              </span>
              <span className="text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Best: {analytics.longestStreakDays}d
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
            <span>{analytics.practicedToday ? 'Practiced Today' : 'Today Pending'}</span>
          </span>
        </div>

        {/* Today's Goal Bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span>
              Today&apos;s goal: {analytics.todayActionsCount} / {analytics.dailyGoalActions} actions
            </span>
            <span>
              {actionsRemaining === 0
                ? 'Daily goal met'
                : `${actionsRemaining} more today`}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={goalPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily practice goal completion"
            className="h-2 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
          >
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                analytics.practicedToday
                  ? 'bg-emerald-500'
                  : 'bg-warning',
              )}
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        {/* Last 7 Days Habit Strip */}
        <div className="grid grid-cols-7 gap-1.5 pt-1">
          {analytics.last7Days.map((day, idx) => {
            const isToday = idx === analytics.last7Days.length - 1;
            return (
              <div
                key={day.dateIso}
                title={`${day.dateIso}: ${day.actionsCount} action(s) • ${day.interviewsCount} interview(s) • ${day.resumeUpdatesCount} resume fix(es)`}
                className={cn(
                  'rounded-lg py-1.5 px-1 flex flex-col items-center gap-1 border text-center',
                  isToday
                    ? 'border-light-primary/60 dark:border-dark-primary/60 bg-light-surface-container/60 dark:bg-dark-surface-container/60'
                    : 'border-light-outline-variant/50 dark:border-dark-outline-variant/50',
                )}
              >
                <span className="text-[10px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {day.dayShort}
                </span>
                <span
                  className={cn(
                    'w-5 h-5 rounded-full flex items-center justify-center text-[12px]',
                    day.practiced
                      ? 'bg-emerald-500 text-white'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant/50',
                  )}
                >
                  {day.practiced ? (
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      check
                    </span>
                  ) : (
                    '·'
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </article>
    </section>
  );
}

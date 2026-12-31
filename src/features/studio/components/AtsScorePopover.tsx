import { Link } from 'react-router-dom';
import type { AtsAnalysis } from '@/features/studio/types/resume';

interface AtsScorePopoverProps {
  analysis: AtsAnalysis;
}

export function AtsScorePopover({ analysis }: AtsScorePopoverProps) {
  return (
    <div
      role="dialog"
      aria-label="Resume ATS Parameter Breakdown"
      className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[68px] sm:top-auto sm:mt-gutter-sm sm:w-96 max-h-[80dvh] overflow-y-auto rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg shadow-xl z-40"
    >
      <div className="flex items-center justify-between gap-gutter-sm mb-gutter-md">
        <div>
          <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Resume ATS Parameters
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Universal ATS formatting &amp; content rules (independent of JD)
          </p>
        </div>
        <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
          {analysis.score}/100
        </span>
      </div>

      <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden mb-gutter-md">
        <div
          className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-surface-enter"
          style={{ width: `${analysis.score}%` }}
        />
      </div>

      <ul className="flex flex-col gap-gutter-sm">
        {analysis.checks.map((check) => (
          <li key={check.id} className="flex items-start gap-gutter-sm">
            <span
              className={
                check.passed
                  ? 'material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary shrink-0 mt-0.5'
                  : 'material-symbols-outlined text-title-md text-warning shrink-0 mt-0.5'
              }
              aria-hidden="true"
            >
              {check.passed ? 'check_circle' : 'warning'}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {check.label ?? check.id}
                </span>
                <span className="font-label text-[11px] tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  {check.pointsAwarded}/{check.maxPoints}
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {check.message}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-gutter-md pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
        <Link
          to="/ats"
          className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-md hover:opacity-95 transition-opacity duration-state-change"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            fact_check
          </span>
          <span>Compare Against a Job Description</span>
        </Link>
      </div>
    </div>
  );
}

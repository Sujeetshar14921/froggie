import type { AtsReadabilityMetrics, AtsSectionAudit } from '@/features/ats/types';
import { cn } from '@/shared/utils/cn';

interface AtsSectionAuditPanelProps {
  sectionAudits: AtsSectionAudit[];
  readability: AtsReadabilityMetrics;
}

export function AtsSectionAuditPanel({
  sectionAudits,
  readability,
}: AtsSectionAuditPanelProps) {
  return (
    <section
      aria-label="Section Audit and Writing Quality Metrics"
      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 flex flex-col gap-4"
    >
      <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
        Sections &amp; Readability
      </h3>

      {/* Clean 4-Metric Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container p-3">
          <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Quantified
          </div>
          <div className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {readability.quantifiedBulletPct}%
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container p-3">
          <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Action Verbs
          </div>
          <div className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {readability.strongVerbPct}%
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container p-3">
          <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Word Count
          </div>
          <div className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {readability.wordCount}
          </div>
        </div>

        <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container p-3">
          <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Skim Time
          </div>
          <div className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
            ~{readability.estimatedReadSeconds}s
          </div>
        </div>
      </div>

      {/* Section Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {sectionAudits.map((sec) => {
          const badgeClass =
            sec.status === 'strong'
              ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
              : sec.status === 'needs-tuning'
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container';

          return (
            <article
              key={sec.id}
              className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container/40 p-3.5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {sec.sectionName}
                </h4>
                <div className="flex items-center gap-1.5">
                  <span className={cn('px-2 py-0.5 rounded-full font-label text-[11px]', badgeClass)}>
                    {sec.status === 'strong' ? 'Strong' : sec.status === 'needs-tuning' ? 'Needs Tuning' : 'Missing'}
                  </span>
                  <span className="font-label text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {sec.score}/{sec.maxScore}
                  </span>
                </div>
              </div>

              <ul className="flex flex-col gap-1 text-body-sm">
                {sec.passedChecks.slice(0, 2).map((check) => (
                  <li key={check} className="flex items-start gap-1.5 text-light-on-surface dark:text-dark-on-surface">
                    <span className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5" aria-hidden="true">
                      check_circle
                    </span>
                    <span>{check}</span>
                  </li>
                ))}
                {sec.failedChecks.map((issue) => (
                  <li key={issue} className="flex items-start gap-1.5 text-warning">
                    <span className="material-symbols-outlined text-[15px] shrink-0 mt-0.5" aria-hidden="true">
                      warning
                    </span>
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}

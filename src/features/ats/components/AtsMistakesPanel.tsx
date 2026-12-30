import { useState } from 'react';
import type { AtsMistakeItem, AtsMistakeSeverity } from '@/features/ats/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

interface AtsMistakesPanelProps {
  mistakes: AtsMistakeItem[];
  fixedMistakeIds?: string[];
  fixingMistakeId?: string | null;
  isFixingAll?: boolean;
  onAiFixMistake?: (mistake: AtsMistakeItem) => void;
}

export function AtsMistakesPanel({
  mistakes,
  fixedMistakeIds = [],
  fixingMistakeId = null,
  isFixingAll = false,
  onAiFixMistake,
}: AtsMistakesPanelProps) {
  const [filter, setFilter] = useState<'all' | AtsMistakeSeverity>('all');

  const counts = {
    critical: mistakes.filter((m) => m.severity === 'critical').length,
    warning: mistakes.filter((m) => m.severity === 'warning').length,
  };

  const visibleMistakes =
    filter === 'all' ? mistakes : mistakes.filter((m) => m.severity === filter);

  return (
    <section
      aria-label="Detected ATS Mistakes and Red Flags"
      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
          Issues to Fix ({mistakes.length})
        </h3>

        {mistakes.length > 0 ? (
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant">
            {(
              [
                { id: 'all', label: `All (${mistakes.length})` },
                { id: 'critical', label: `Critical (${counts.critical})` },
                { id: 'warning', label: `Warnings (${counts.warning})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md font-label text-label-sm transition-colors',
                  filter === item.id
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {mistakes.length === 0 ? (
        <div className="rounded-xl bg-light-secondary-container/30 dark:bg-dark-secondary-container/25 px-4 py-3.5 flex items-center gap-2.5">
          <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
            verified
          </span>
          <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            No critical ATS mistakes detected for this job description.
          </span>
        </div>
      ) : visibleMistakes.length === 0 ? (
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No {filter} issues detected. Switch tabs above to inspect other findings.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleMistakes.map((mistake) => {
            const severityBadge =
              mistake.severity === 'critical'
                ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container'
                : mistake.severity === 'warning'
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
            const isFixed = fixedMistakeIds.includes(mistake.id);

            return (
              <article
                key={mistake.id}
                className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container/40 p-4 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('px-2 py-0.5 rounded-full font-label text-[11px] capitalize', severityBadge)}>
                      {mistake.severity}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {mistake.section}
                    </span>
                  </div>
                  <span className="font-label text-label-sm text-light-error dark:text-dark-error tabular-nums">
                    {mistake.impactEstimate}
                  </span>
                </div>

                <div>
                  <h4 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    {mistake.title}
                  </h4>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    {mistake.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant/45 dark:border-dark-outline-variant/45">
                  <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface flex-1 min-w-[200px]">
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary mr-1">
                      Fix:
                    </span>
                    {mistake.howToFix}
                  </p>

                  {onAiFixMistake ? (
                    isFixed ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm shrink-0">
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          check_circle
                        </span>
                        Fixed
                      </span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        icon="auto_awesome"
                        disabled={isFixingAll || Boolean(fixingMistakeId)}
                        onClick={() => onAiFixMistake(mistake)}
                        className="shrink-0"
                      >
                        {fixingMistakeId === mistake.id ? 'Fixing...' : 'Fix with AI'}
                      </Button>
                    )
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

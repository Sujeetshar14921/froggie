import { useState } from 'react';
import type { AtsKeywordDetail, AtsSkillGapSummary } from '@/features/ats/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

interface AtsKeywordGridProps {
  keywordDetails: AtsKeywordDetail[];
  matchedKeywords: string[];
  missingKeywords: string[];
  partialKeywords: string[];
  listedNotProven: string[];
  skillGapSummary?: AtsSkillGapSummary;
  fixingKeywordTerm?: string | null;
  onAiFixKeywordGap?: (term: string, status: 'missing' | 'partial' | 'unproven') => void;
}

type KeywordFilter = 'all' | 'missing' | 'matched' | 'unproven';

export function AtsKeywordGrid({
  keywordDetails,
  matchedKeywords,
  missingKeywords,
  partialKeywords,
  listedNotProven,
  skillGapSummary,
  fixingKeywordTerm = null,
  onAiFixKeywordGap,
}: AtsKeywordGridProps) {
  const [filter, setFilter] = useState<KeywordFilter>('all');

  const visibleDetails =
    filter === 'all'
      ? keywordDetails
      : keywordDetails.filter((k) => k.status === filter);

  return (
    <section
      aria-label="Keyword and Skill Gap Matrix"
      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Keywords &amp; Skills
          </h3>
          {skillGapSummary ? (
            <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
              {skillGapSummary.coveragePct}% covered • {skillGapSummary.mustHaveMatched}/{skillGapSummary.mustHaveTotal} core
            </span>
          ) : null}
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'missing', label: `Missing (${missingKeywords.length})` },
              { id: 'matched', label: `Matched (${matchedKeywords.length})` },
              { id: 'unproven', label: `Unproven (${listedNotProven.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cn(
                'px-2.5 py-1 rounded-md font-label text-label-sm transition-colors',
                filter === tab.id
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filter === 'all' ? (
        <div className="flex flex-col gap-4">
          {/* Missing first — most actionable */}
          <div>
            <div className="font-label text-label-md text-light-error dark:text-dark-error mb-2">
              Missing ({missingKeywords.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {missingKeywords.length > 0 ? (
                missingKeywords.map((kw) => {
                  const isBusy = fixingKeywordTerm === kw;
                  return (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container font-label text-label-sm"
                    >
                      <span>{kw}</span>
                      {onAiFixKeywordGap ? (
                        <button
                          type="button"
                          disabled={Boolean(fixingKeywordTerm)}
                          onClick={() => onAiFixKeywordGap(kw, 'missing')}
                          title={`Add ${kw} with AI`}
                          className="inline-flex items-center gap-0.5 rounded-full bg-light-surface-container-lowest/90 dark:bg-dark-surface-container/90 px-1.5 py-0.5 text-[10px] text-light-primary dark:text-dark-primary hover:opacity-85 disabled:opacity-50"
                        >
                          {isBusy ? '...' : '+ AI'}
                        </button>
                      ) : null}
                    </span>
                  );
                })
              ) : (
                <span className="font-body text-body-sm text-light-primary dark:text-dark-primary">
                  All core JD keywords covered.
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
            <div>
              <div className="font-label text-label-md text-light-primary dark:text-dark-primary mb-2">
                Matched ({matchedKeywords.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchedKeywords.length > 0 ? (
                  matchedKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm"
                    >
                      {kw}
                    </span>
                  ))
                ) : (
                  <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    None matched yet.
                  </span>
                )}
              </div>
            </div>

            {(listedNotProven.length > 0 || partialKeywords.length > 0) ? (
              <div>
                <div className="font-label text-label-md text-warning mb-2">
                  Unproven / Partial ({listedNotProven.length + partialKeywords.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {listedNotProven.map((kw) => (
                    <span
                      key={`u:${kw}`}
                      className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm"
                    >
                      {kw}
                    </span>
                  ))}
                  {partialKeywords.map((kw) => (
                    <span
                      key={`p:${kw}`}
                      className="px-2.5 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high font-label text-label-sm"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : visibleDetails.length === 0 ? (
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No keywords in this category.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {visibleDetails.map((item) => {
            const gapStatus = item.status !== 'matched' ? item.status : null;
            return (
              <div
                key={`${item.status}:${item.term}`}
                className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container/40 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                    {item.term}
                  </div>
                  <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {item.importance === 'must-have' ? 'Must-have' : 'Nice-to-have'}
                    {item.matchedIn ? ` • ${item.matchedIn}` : ''}
                  </div>
                </div>
                {onAiFixKeywordGap && gapStatus ? (
                  <Button
                    variant="outline"
                    size="sm"
                    icon="auto_awesome"
                    disabled={Boolean(fixingKeywordTerm)}
                    onClick={() => onAiFixKeywordGap(item.term, gapStatus)}
                    className="!h-7 !px-2.5 !text-[11px] shrink-0"
                  >
                    {fixingKeywordTerm === item.term ? '...' : 'Add'}
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

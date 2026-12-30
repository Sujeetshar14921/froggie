import { useRef, useState } from 'react';
import type { AtsSuggestion } from '@/features/ats/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

interface AtsSuggestionsListProps {
  suggestions: AtsSuggestion[];
  acceptedIds: string[];
  rejectedIds: string[];
  optimizingSuggestionId?: string | null;
  isOptimizingAll?: boolean;
  onAccept: (suggestion: AtsSuggestion) => void;
  onReject: (suggestionId: string) => void;
  onAiOptimizeSuggestion?: (suggestion: AtsSuggestion) => void;
}

function HighlightedAfterText({ text, term }: { text: string; term: string }) {
  const index = text.indexOf(term);
  if (index < 0) return <>{text}</>;
  const before = text.slice(0, index);
  const after = text.slice(index + term.length);
  return (
    <>
      {before}
      <strong>{term}</strong>
      {after}
    </>
  );
}

export function AtsSuggestionsList({
  suggestions,
  acceptedIds,
  rejectedIds,
  optimizingSuggestionId = null,
  isOptimizingAll = false,
  onAccept,
  onReject,
  onAiOptimizeSuggestion,
}: AtsSuggestionsListProps) {
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [errorId, setErrorId] = useState<string | null>(null);
  const checkboxRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleAcceptClick = (suggestion: AtsSuggestion) => {
    if (!checkedMap[suggestion.id]) {
      setErrorId(suggestion.id);
      checkboxRefs.current[suggestion.id]?.focus();
      return;
    }
    setErrorId(null);
    onAccept(suggestion);
  };

  return (
    <section
      aria-label="AI Suggestions and Improvements"
      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
          AI Bullet Rewrites ({suggestions.length})
        </h3>
      </div>

      {suggestions.length === 0 ? (
        <p className="font-body text-body-sm text-light-primary dark:text-dark-primary">
          All recommended improvements are already reflected in your resume.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {suggestions.map((suggestion) => {
            const isAccepted = acceptedIds.includes(suggestion.id);
            const isRejected = rejectedIds.includes(suggestion.id);
            const isChecked = Boolean(checkedMap[suggestion.id]);
            const showConfirmError = errorId === suggestion.id && !isChecked;

            return (
              <article
                key={suggestion.id}
                className={cn(
                  'rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant p-4 flex flex-col gap-3 transition-opacity',
                  isRejected && 'opacity-50',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full font-label text-label-sm',
                        suggestion.impactLevel === 'high'
                          ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                          : 'bg-warning-container text-on-warning-container',
                      )}
                    >
                      {suggestion.impactLabel}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant capitalize">
                      {suggestion.targetSection}
                    </span>
                  </div>
                </div>

                {suggestion.rationale ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {suggestion.rationale}
                  </p>
                ) : null}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg bg-light-surface-container-low/80 dark:bg-dark-surface-container p-3">
                    <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mb-1">
                      Before
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface/85 dark:text-dark-on-surface/85">
                      {suggestion.beforeText}
                    </p>
                  </div>

                  <div className="rounded-lg bg-light-secondary-container/35 dark:bg-dark-secondary-container/25 p-3 border border-light-primary/25">
                    <div className="font-label text-label-sm text-light-primary dark:text-dark-primary mb-1">
                      AI Suggested After
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                      <HighlightedAfterText
                        text={suggestion.afterText}
                        term={suggestion.highlightTerm}
                      />
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      ref={(el) => {
                        checkboxRefs.current[suggestion.id] = el;
                      }}
                      type="checkbox"
                      checked={isChecked || isAccepted}
                      disabled={isAccepted || isRejected}
                      onChange={(e) => {
                        setCheckedMap((prev) => ({
                          ...prev,
                          [suggestion.id]: e.target.checked,
                        }));
                        if (e.target.checked && errorId === suggestion.id) {
                          setErrorId(null);
                        }
                      }}
                      className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {suggestion.confirmationLabel}
                    </span>
                  </label>

                  <div className="flex items-center gap-2">
                    {!isAccepted ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isRejected}
                        onClick={() => onReject(suggestion.id)}
                      >
                        {isRejected ? 'Dismissed' : 'Dismiss'}
                      </Button>
                    ) : null}

                    {!isRejected ? (
                      <>
                        {onAiOptimizeSuggestion && !isAccepted ? (
                          <Button
                            variant="outline"
                            size="sm"
                            icon="auto_awesome"
                            disabled={isOptimizingAll || Boolean(optimizingSuggestionId)}
                            onClick={() => onAiOptimizeSuggestion(suggestion)}
                          >
                            {optimizingSuggestionId === suggestion.id ? 'Rewriting...' : 'AI Rewrite'}
                          </Button>
                        ) : null}
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={isAccepted}
                          onClick={() => handleAcceptClick(suggestion)}
                        >
                          {isAccepted ? 'Applied' : 'Apply Fix'}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>

                {showConfirmError ? (
                  <p role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
                    Confirm accuracy using the checkbox above before applying this edit.
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

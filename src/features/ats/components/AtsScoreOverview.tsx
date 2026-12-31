import type {
  AtsBenchmarkSummary,
  AtsCategoryScore,
} from '@/features/ats/types';
import type { ExportFormat } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

interface AtsScoreOverviewProps {
  overallScore: number;
  baselineScore: number | null;
  showScoreDelta: boolean;
  benchmark: AtsBenchmarkSummary;
  categories: AtsCategoryScore[];
  mistakesCount: number;
  hasPendingAiFixes?: boolean;
  isExporting: boolean;
  isOptimizingAll?: boolean;
  isTailoring?: boolean;
  isGeneratingCover?: boolean;
  onSaveVersion: () => void;
  onExport: (format: ExportFormat) => void;
  onAiOptimizeAll?: () => void;
  onTailorCopy?: () => void;
  onGenerateCoverPair?: () => void;
}

export function AtsScoreOverview({
  overallScore,
  baselineScore,
  showScoreDelta,
  benchmark,
  categories,
  mistakesCount,
  hasPendingAiFixes = false,
  isExporting,
  isOptimizingAll = false,
  isTailoring = false,
  isGeneratingCover = false,
  onSaveVersion,
  onExport,
  onAiOptimizeAll,
  onTailorCopy,
  onGenerateCoverPair,
}: AtsScoreOverviewProps) {
  const delta = baselineScore !== null ? overallScore - baselineScore : 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(100, Math.max(0, overallScore)) / 100);

  const ringStrokeClass =
    benchmark.verdict === 'strong'
      ? 'stroke-light-primary dark:stroke-dark-primary'
      : benchmark.verdict === 'moderate'
        ? 'stroke-warning'
        : 'stroke-light-error dark:stroke-dark-error';

  const verdictBadgeClass =
    benchmark.verdict === 'strong'
      ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
      : benchmark.verdict === 'moderate'
        ? 'bg-warning-container text-on-warning-container'
        : 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container';

  return (
    <section
      aria-label="ATS Score Overview and Tailoring Actions"
      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 sm:p-6 flex flex-col gap-5 shadow-sm"
    >
      {/* Top Hero: Clean Score Summary (Left) + Simple Breakdown Bars (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
                <circle
                  cx="46"
                  cy="46"
                  r={radius}
                  fill="none"
                  strokeWidth="7.5"
                  className="stroke-light-surface-container-high dark:stroke-dark-surface-container-high"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={radius}
                  fill="none"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className={cn('transition-all duration-surface-enter', ringStrokeClass)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {overallScore}%
                </span>
                <span className="font-label text-[10px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  ATS Match
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn('px-2.5 py-0.5 rounded-full font-label text-label-sm', verdictBadgeClass)}>
                  {benchmark.verdictLabel}
                </span>
                {showScoreDelta && baselineScore !== null && delta !== 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm tabular-nums">
                    {baselineScore}% → {overallScore}% ({delta > 0 ? `+${delta}%` : `${delta}%`})
                  </span>
                ) : (
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {mistakesCount === 0 ? 'No red flags' : `${mistakesCount} issues found`}
                  </span>
                )}
              </div>

              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface mt-1.5 line-clamp-2 sm:truncate">
                {benchmark.detectedTargetRole}
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                {benchmark.aiExecutiveSummary}
              </p>
            </div>
          </div>

          {benchmark.topStrengths.length > 0 || benchmark.priorityActions.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 px-3.5 py-2.5">
                <div className="font-label text-label-sm text-light-primary dark:text-dark-primary mb-1">
                  Strengths
                </div>
                <ul className="space-y-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {benchmark.topStrengths.slice(0, 2).map((item) => (
                    <li key={item} className="flex items-start gap-1.5">
                      <span className="text-light-primary dark:text-dark-primary">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 px-3.5 py-2.5">
                <div className="font-label text-label-sm text-warning mb-1">
                  Next Steps
                </div>
                <ul className="space-y-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {benchmark.priorityActions.length > 0 ? (
                    benchmark.priorityActions.slice(0, 2).map((item) => (
                      <li key={item} className="flex items-start gap-1.5">
                        <span className="text-warning">→</span>
                        <span>{item}</span>
                      </li>
                    ))
                  ) : (
                    <li>Looks solid — review optional keywords below.</li>
                  )}
                </ul>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right 5 Cols: Clean 5-Bar Breakdown */}
        <div className="lg:col-span-5 rounded-xl bg-light-surface-container-low/65 dark:bg-dark-surface-container/50 p-4 flex flex-col gap-2.5 border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Score Breakdown
          </div>

          <div className="flex flex-col gap-2.5">
            {categories.map((cat) => (
              <div key={cat.id} className="flex flex-col gap-1" title={cat.summary}>
                <div className="flex justify-between items-baseline font-label text-label-sm">
                  <span className="text-light-on-surface dark:text-dark-on-surface truncate pr-2">
                    {cat.label}
                  </span>
                  <span className="tabular-nums font-medium shrink-0 text-light-on-surface dark:text-dark-on-surface">
                    {cat.score}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-surface-enter"
                    style={{ width: `${cat.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Focused Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
        <div className="flex flex-wrap items-center gap-2">
          {onAiOptimizeAll && hasPendingAiFixes ? (
            <Button
              variant="primary"
              size="sm"
              icon="auto_awesome"
              disabled={isOptimizingAll}
              onClick={onAiOptimizeAll}
            >
              {isOptimizingAll ? 'Fixing with AI...' : 'Auto-Fix All (AI)'}
            </Button>
          ) : null}

          {onTailorCopy ? (
            <Button
              variant={hasPendingAiFixes ? 'secondary' : 'primary'}
              size="sm"
              icon="tune"
              disabled={isTailoring}
              onClick={onTailorCopy}
            >
              {isTailoring ? 'Generating...' : 'Tailor Resume (AI)'}
            </Button>
          ) : null}

          {onGenerateCoverPair ? (
            <Button
              variant="outline"
              size="sm"
              icon="mail"
              disabled={isGeneratingCover}
              onClick={onGenerateCoverPair}
            >
              {isGeneratingCover ? 'Writing...' : 'AI Cover Letter'}
            </Button>
          ) : null}
        </div>

        <div className="hidden sm:flex items-center gap-1.5">
          <Button variant="ghost" size="sm" icon="bookmark_add" onClick={onSaveVersion}>
            Save
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon="download"
            disabled={isExporting}
            onClick={() => onExport('PDF')}
          >
            PDF
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isExporting}
            onClick={() => onExport('DOCX')}
          >
            DOCX
          </Button>
        </div>
      </div>
    </section>
  );
}

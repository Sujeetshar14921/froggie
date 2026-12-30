import { Link } from 'react-router-dom';
import { DEFAULT_ENTRY_FILE } from '@/features/studio/utils/latexProject';
import { Button } from '@/shared/ui/Button';

export interface TailoredCopyBannerData {
  docId: string;
  entryFile: string;
  title: string;
  targetRole: string;
  changesSummary: string[];
  estimatedScoreLiftPct: number;
  model: string;
}

export interface GeneratedCoverBannerData {
  docId: string;
  title: string;
  targetRole: string;
  plainText: string;
  referralMessage: string;
  model: string;
}

interface AtsAiOutcomeBannersProps {
  activeDocId: string;
  tailoredCopyBanner: TailoredCopyBannerData | null;
  generatedCoverBanner: GeneratedCoverBannerData | null;
  lastAiSummary: string | null;
  onDismissTailored: () => void;
  onDismissCover: () => void;
  onUndoAiSummary: () => void;
  onCopyText: (text: string, toastMessage: string) => void;
}

/**
 * Contextual outcome cards for AI-tailored resumes, generated cover letters/referrals, and undoable bullet fixes.
 */
export function AtsAiOutcomeBanners({
  activeDocId,
  tailoredCopyBanner,
  generatedCoverBanner,
  lastAiSummary,
  onDismissTailored,
  onDismissCover,
  onUndoAiSummary,
  onCopyText,
}: AtsAiOutcomeBannersProps) {
  return (
    <>
      {tailoredCopyBanner ? (
        <div className="rounded-xl border border-light-primary/40 bg-light-secondary-container/35 dark:bg-dark-secondary-container/25 p-gutter-md flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0"
                aria-hidden="true"
              >
                tune
              </span>
              <div className="min-w-0">
                <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Separate Tailored Resume Ready: {tailoredCopyBanner.title}
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tailored for {tailoredCopyBanner.targetRole} (+{tailoredCopyBanner.estimatedScoreLiftPct}% est. lift via {tailoredCopyBanner.model})
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={`/resume?id=${encodeURIComponent(tailoredCopyBanner.docId)}&file=${encodeURIComponent(tailoredCopyBanner.entryFile || DEFAULT_ENTRY_FILE)}`}
                className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                Open Tailored Resume
              </Link>
              <Button variant="ghost" size="sm" onClick={onDismissTailored}>
                Dismiss
              </Button>
            </div>
          </div>
          {tailoredCopyBanner.changesSummary.length > 0 ? (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface pl-1">
              {tailoredCopyBanner.changesSummary.map((change) => (
                <li key={change} className="flex items-start gap-1.5">
                  <span className="text-light-primary dark:text-dark-primary">•</span>
                  <span>{change}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {generatedCoverBanner ? (
        <div className="rounded-xl border border-light-primary/35 bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="font-label text-label-md text-light-primary dark:text-dark-primary block truncate">
                AI Cover Letter &amp; Referral Outreach ({generatedCoverBanner.title})
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Saved separately for {generatedCoverBanner.targetRole} via {generatedCoverBanner.model}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/resume?id=${encodeURIComponent(generatedCoverBanner.docId)}&file=cover-letter.tex`}
                className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                Edit Cover Letter PDF
              </Link>
              <Button
                variant="outline"
                size="sm"
                icon="content_copy"
                onClick={() =>
                  onCopyText(generatedCoverBanner.plainText, 'Copied AI cover letter')
                }
              >
                Copy Cover Letter
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon="content_copy"
                onClick={() =>
                  onCopyText(generatedCoverBanner.referralMessage, 'Copied AI referral DM')
                }
              >
                Copy Referral DM
              </Button>
              <Button variant="ghost" size="sm" onClick={onDismissCover}>
                Dismiss
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                AI Cover Letter
              </span>
              <pre className="whitespace-pre-wrap font-body text-body-sm text-light-on-surface dark:text-dark-on-surface bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded-lg max-h-60 overflow-y-auto">
                {generatedCoverBanner.plainText}
              </pre>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                AI Referral Outreach DM
              </span>
              <pre className="whitespace-pre-wrap font-body text-body-sm text-light-on-surface dark:text-dark-on-surface bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded-lg">
                {generatedCoverBanner.referralMessage}
              </pre>
            </div>
          </div>
        </div>
      ) : null}

      {lastAiSummary ? (
        <div className="rounded-xl border border-light-primary/35 bg-light-secondary-container/40 dark:bg-dark-secondary-container/25 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              auto_awesome
            </span>
            <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
              {lastAiSummary}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" icon="undo" onClick={onUndoAiSummary}>
              Undo
            </Button>
            <Link
              to={`/resume?id=${encodeURIComponent(activeDocId)}`}
              className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              Edit in Studio
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}

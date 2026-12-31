import type { ResumeDocument } from '@/features/studio/types/resume';
import { calculateAtsAnalysis } from '@/features/ats/utils/atsCalculator';
import {
  DEFAULT_ENTRY_FILE,
  resolveDocumentKindFromEntryFile,
  resolveProjectSource,
} from '@/features/studio/utils/latexProject';

interface DashboardResumeCardProps {
  doc: ResumeDocument;
  canDelete: boolean;
  onOpenEditor: () => void;
  onCheckAts: () => void;
  onDownloadPdf: () => void;
  onDownloadZip: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

function formatRelativeDate(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

const CIRCLE_ICON_BTN_CLASS =
  'w-9 h-9 rounded-full shrink-0 border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary hover:text-light-primary hover:bg-light-primary/5 dark:hover:border-dark-primary dark:hover:text-dark-primary transition-colors';

export function DashboardResumeCard({
  doc,
  canDelete,
  onOpenEditor,
  onCheckAts,
  onDownloadPdf,
  onDownloadZip,
  onDuplicate,
  onDelete,
}: DashboardResumeCardProps) {
  const fileCount = doc.files?.length ?? 1;
  const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
  const docKind = resolveDocumentKindFromEntryFile(entryFile);
  const isCoverLetterDoc = docKind === 'cover-letter';
  const isResumeDoc = docKind === 'resume';
  const ats = calculateAtsAnalysis(doc.data, {
    latexSource: doc.files?.length ? resolveProjectSource(doc.files, entryFile) : undefined,
    templateId: doc.template,
  });

  const cleanPerson = doc.data.personal.fullName?.trim();
  const cleanRole = doc.data.personal.headline?.trim();
  const subtitleText = doc.tailoredForRole
    ? `Tailored for ${doc.tailoredForRole}`
    : [cleanPerson, cleanRole].filter(Boolean).join(' · ') || entryFile;

  return (
    <div className="group px-4 sm:px-5 lg:px-6 py-3.5 sm:py-4 border-b last:border-b-0 border-light-outline-variant/50 dark:border-dark-outline-variant/50 hover:bg-light-surface-container-low/65 dark:hover:bg-dark-surface-container/50 transition-colors grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_88px_auto] lg:grid-cols-[minmax(0,1fr)_140px_96px_auto] items-center gap-3.5 lg:gap-6">
      {/* Column 1: Workspace Project Title + Concise Status */}
      <div className="min-w-0 flex items-center gap-3.5">
        <button
          type="button"
          onClick={onOpenEditor}
          className="w-10 h-10 rounded-full border border-light-outline-variant/75 dark:border-dark-outline-variant/75 bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center shrink-0 hover:border-light-primary transition-colors"
          aria-label={`Open ${doc.title} in LaTeX Studio`}
        >
          <span
            className="material-symbols-outlined text-[19px] text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            {isCoverLetterDoc ? 'mail' : 'description'}
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenEditor}
              className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary truncate text-left"
              title={doc.title}
            >
              {doc.title}
            </button>
            {isCoverLetterDoc ? (
              <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-primary/12 text-light-primary dark:bg-dark-primary/20 dark:text-dark-primary font-label text-[10px]">
                <span>Cover Letter</span>
              </span>
            ) : !isResumeDoc ? (
              <span className="shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-[10px] capitalize">
                <span>{docKind.replace(/[-_]+/g, ' ')}</span>
              </span>
            ) : (
              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-[10px] tabular-nums">
                ATS {ats.score}
              </span>
            )}
          </div>
          <div className="font-body text-body-sm text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/80 truncate">
            {subtitleText}
          </div>
        </div>
      </div>

      {/* Column 2: Clean Subtle Entry File Info */}
      <div className="hidden lg:flex flex-col gap-0.5 min-w-0">
        <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
          {entryFile}
        </span>
        <span className="font-body text-[11px] text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70 tabular-nums">
          {fileCount} {fileCount === 1 ? 'file' : 'files'}
        </span>
      </div>

      {/* Column 3: Last Modified */}
      <div className="flex items-center justify-between md:justify-start font-body text-body-sm text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85 whitespace-nowrap">
        <span className="md:hidden font-label text-label-sm">
          {entryFile} · {fileCount} {fileCount === 1 ? 'file' : 'files'}
        </span>
        <span>{formatRelativeDate(doc.updatedAt)}</span>
      </div>

      {/* Column 4: Spacious Circular Action Controls */}
      <div className="flex flex-wrap md:flex-nowrap items-center justify-start md:justify-end gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenEditor}
          className="flex-1 sm:flex-initial justify-center mr-0.5 px-4 py-2 sm:py-1.5 rounded-full shrink-0 whitespace-nowrap bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity"
        >
          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
            edit_note
          </span>
          <span>Open</span>
        </button>

        <button
          type="button"
          title="Check ATS score"
          aria-label={`Check ATS for ${doc.title}`}
          onClick={onCheckAts}
          className={CIRCLE_ICON_BTN_CLASS}
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            fact_check
          </span>
        </button>

        <button
          type="button"
          title="Download PDF"
          aria-label={`Download PDF for ${doc.title}`}
          onClick={onDownloadPdf}
          className={CIRCLE_ICON_BTN_CLASS}
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            picture_as_pdf
          </span>
        </button>

        <button
          type="button"
          title="Download LaTeX .zip archive"
          aria-label={`Download .zip for ${doc.title}`}
          onClick={onDownloadZip}
          className={CIRCLE_ICON_BTN_CLASS}
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            folder_zip
          </span>
        </button>

        <button
          type="button"
          title="Duplicate project"
          aria-label={`Duplicate ${doc.title}`}
          onClick={onDuplicate}
          className={CIRCLE_ICON_BTN_CLASS}
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            content_copy
          </span>
        </button>

        {canDelete ? (
          <button
            type="button"
            title="Delete project"
            aria-label={`Delete ${doc.title}`}
            onClick={onDelete}
            className="w-9 h-9 rounded-full shrink-0 border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low inline-flex items-center justify-center text-light-error dark:text-dark-error hover:border-light-error/60 hover:bg-light-error-container/35 dark:hover:bg-dark-error-container/30 transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              delete
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

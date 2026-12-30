import { useEffect, useState } from 'react';
import { runLatexCompilation } from '@/features/studio/api/resumeStorageService';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { setAtsPreviewMode } from '@/features/ats/store/atsSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type {
  AtsComparisonResult,
  AtsParsedEntities,
  AtsPdfAuditReport,
} from '@/features/ats/types';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { generateLatexFromResume } from '@/features/studio/utils/latexGenerator';
import { DEFAULT_ENTRY_FILE, resolveProjectSource } from '@/features/studio/utils/latexProject';
import { Button } from '@/shared/ui/Button';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { LatexPdfViewer } from '@/features/studio/components/LatexPdfViewer';

function AtsVisualPdfPreview({ doc }: { doc: ResumeDocument }) {
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const compilePreview = async () => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
        const source =
          doc.files && doc.files.length > 0
            ? resolveProjectSource(doc.files, entryFile)
            : generateLatexFromResume(doc);
        const res = await runLatexCompilation(source, entryFile, doc.files, true);
        if (cancelled) return;
        if (res.success && res.pdfBase64) {
          setPdfBase64(res.pdfBase64);
        } else {
          setErrorMsg(res.diagnostic?.title ?? 'Unable to compile LaTeX preview PDF.');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to compile PDF preview.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void compilePreview();
    return () => {
      cancelled = true;
    };
  }, [doc]);

  if (isLoading) {
    return (
      <div className="w-full py-12 flex flex-col items-center justify-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <span className="material-symbols-outlined text-[24px] animate-spin" aria-hidden="true">
          sync
        </span>
        <span className="font-body text-body-sm">Compiling TeX preview...</span>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="w-full p-4 text-center font-body text-body-sm text-light-error dark:text-dark-error">
        {errorMsg}
      </div>
    );
  }

  return <LatexPdfViewer pdfBase64={pdfBase64} zoom={85} />;
}

interface AtsPreviewPanelProps {
  doc: ResumeDocument;
  parsedEntities: AtsParsedEntities;
  plainTextPreview: string;
  pdfAudit?: AtsPdfAuditReport;
  engineMeta?: AtsComparisonResult['engineMeta'];
  className?: string;
}

export function AtsPreviewPanel({
  doc,
  parsedEntities,
  plainTextPreview,
  pdfAudit,
  className,
}: AtsPreviewPanelProps) {
  const dispatch = useAppDispatch();
  const previewMode = useAppSelector((state) => state.ats.previewMode);
  const [showAllSkills, setShowAllSkills] = useState(false);

  const visibleSkills = showAllSkills
    ? parsedEntities.extractedSkills
    : parsedEntities.extractedSkills.slice(0, 10);
  const hiddenSkillsCount = Math.max(0, parsedEntities.extractedSkills.length - 10);

  const handleCopyPlainText = async () => {
    try {
      await navigator.clipboard.writeText(plainTextPreview);
      dispatch(showToast({ message: 'Copied ATS plain-text stream', variant: 'success' }));
    } catch {
      dispatch(showToast({ message: 'Copy blocked by browser permissions', variant: 'warning' }));
    }
  };

  return (
    <aside
      aria-label="ATS Parser and Resume Inspector"
      className={cn(
        'lg:col-span-4 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex-col overflow-hidden lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto overscroll-contain shadow-sm',
        className,
      )}
    >
      {/* Clean Inspector Tabs */}
      <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="ATS Inspector views"
          className="inline-flex items-center p-0.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant gap-0.5"
        >
          <button
            role="tab"
            aria-selected={previewMode === 'parsed'}
            type="button"
            onClick={() => dispatch(setAtsPreviewMode('parsed'))}
            className={cn(
              'px-2.5 py-1 rounded-md font-label text-label-sm transition-colors',
              previewMode === 'parsed'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
            )}
          >
            Summary
          </button>
          <button
            role="tab"
            aria-selected={previewMode === 'recruiter'}
            type="button"
            onClick={() => dispatch(setAtsPreviewMode('recruiter'))}
            className={cn(
              'px-2.5 py-1 rounded-md font-label text-label-sm transition-colors',
              previewMode === 'recruiter'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
            )}
          >
            Plain Text
          </button>
          <button
            role="tab"
            aria-selected={previewMode === 'visual'}
            type="button"
            onClick={() => dispatch(setAtsPreviewMode('visual'))}
            className={cn(
              'hidden lg:inline-flex px-2.5 py-1 rounded-md font-label text-label-sm transition-colors',
              previewMode === 'visual'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
            )}
          >
            Preview
          </button>
        </div>

        {previewMode === 'recruiter' ? (
          <Button variant="ghost" size="sm" icon="content_copy" onClick={handleCopyPlainText}>
            Copy
          </Button>
        ) : null}
      </div>

      {/* Mode 1: Single Unified Candidate Card */}
      {previewMode === 'parsed' ? (
        <div className="p-4 flex flex-col divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
          <div className="pb-3.5">
            <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
              {parsedEntities.candidateName}
            </div>
            <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {parsedEntities.detectedTitle}
            </div>
            <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 truncate">
              {[parsedEntities.email, parsedEntities.phone, parsedEntities.location]
                .filter(Boolean)
                .join(' • ')}
            </div>
          </div>

          <div className="py-3.5 flex flex-col gap-2">
            <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Sections ({parsedEntities.detectedSections.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {parsedEntities.detectedSections.map((sec) => (
                <span
                  key={sec}
                  className="px-2 py-0.5 rounded-md bg-light-surface-container dark:bg-dark-surface-container font-label text-[11px] capitalize"
                >
                  {sec}
                </span>
              ))}
            </div>
          </div>

          <div className="py-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Skills Detected ({parsedEntities.extractedSkills.length})
              </span>
              {hiddenSkillsCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowAllSkills((v) => !v)}
                  className="font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                >
                  {showAllSkills ? 'Show less' : `+${hiddenSkillsCount} more`}
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visibleSkills.map((sk) => (
                <span
                  key={sk}
                  className="px-2 py-0.5 rounded-full bg-light-secondary-container/70 text-light-on-secondary-container dark:bg-dark-secondary-container/60 dark:text-dark-on-secondary-container font-label text-[11px]"
                >
                  {sk}
                </span>
              ))}
            </div>
          </div>

          {pdfAudit ? (
            <div className="pt-3.5 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Reading Order
                </span>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-full font-label text-[11px]',
                    pdfAudit.readingOrderRisk === 'safe'
                      ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                      : pdfAudit.readingOrderRisk === 'moderate'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container',
                  )}
                >
                  {pdfAudit.estimatedPages} {pdfAudit.estimatedPages === 1 ? 'Page' : 'Pages'} •{' '}
                  {pdfAudit.readingOrderRisk === 'safe' ? 'ATS Safe' : 'Review Layout'}
                </span>
              </div>
              <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {pdfAudit.readingOrderNote}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Mode 2: Plain Text */}
      {previewMode === 'recruiter' ? (
        <div className="p-4 max-h-[600px] overflow-y-auto overscroll-contain">
          <pre className="font-mono text-[11px] text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap leading-relaxed">
            {plainTextPreview}
          </pre>
        </div>
      ) : null}

      {/* Mode 3: Visual PDF Preview (Desktop) */}
      {previewMode === 'visual' ? (
        <div className="hidden lg:flex p-4 justify-center max-h-[620px] overflow-auto overscroll-contain">
          <ErrorBoundary title="ATS preview error" resetKeys={[doc.id, doc.updatedAt]}>
            <AtsVisualPdfPreview doc={doc} />
          </ErrorBoundary>
        </div>
      ) : null}
    </aside>
  );
}

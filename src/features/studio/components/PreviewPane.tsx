import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { toggleInvertPdfPreview, zoomIn, zoomOut } from '@/features/studio/store/editorUiSlice';
import { computeProjectFilesDigest } from '@/features/studio/store/resumeHistorySlice';
import type { ProjectFile } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { scanProjectLatexIssues } from '@/features/studio/utils/latexDiagnostics';
import { DEFAULT_ENTRY_FILE, normalizeProjectPath } from '@/features/studio/utils/latexProject';
import { parseTexCompileLogs } from '@/features/studio/utils/texLogParser';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { LoadingOverlay } from '@/shared/ui/LoadingOverlay';
import { LatexLogsPanel } from './LatexLogsPanel';
import { LatexPdfViewer } from './LatexPdfViewer';

interface PreviewPaneProps {
  onCompile: () => void;
  className?: string;
}

function areProjectFilesEqual(a: ProjectFile[], b: ProjectFile[]): boolean {
  if (a.length !== b.length) return false;
  const mapB = new Map(b.map((f) => [normalizeProjectPath(f.path), f.content]));
  for (const file of a) {
    if (mapB.get(normalizeProjectPath(file.path)) !== file.content) {
      return false;
    }
  }
  return true;
}

export function PreviewPane({ onCompile, className }: PreviewPaneProps) {
  const dispatch = useAppDispatch();
  const { zoom, previewPaneWidthPct, isRefreshingPreview, activeFilePath, invertPdfPreview } =
    useAppSelector((state) => state.editorUi);
  const {
    present,
    latexSource,
    compiledLatexSource,
    compiledFiles,
    compiledPdfBase64,
    compiledPdfDigest,
    compileEngine,
    compileLog,
    latexDiagnostic,
    lastCompileDurationMs,
  } = useAppSelector((state) => state.resumeHistory);
  const [pageCount, setPageCount] = useState(1);
  const [viewOverride, setViewOverride] = useState<'auto' | 'logs' | 'resume'>('auto');
  const prevDocIdRef = useRef(present.id);

  const projectFiles = useMemo(() => present.files ?? [], [present.files]);
  const lastCompiledFiles = useMemo(
    () => (compiledFiles && compiledFiles.length > 0 ? compiledFiles : projectFiles),
    [compiledFiles, projectFiles],
  );
  const entryFile = present.entryFile || DEFAULT_ENTRY_FILE;

  const currentProjectDigest = useMemo(
    () => computeProjectFilesDigest(projectFiles, entryFile),
    [projectFiles, entryFile],
  );

  const projectIssues = useMemo(
    () => scanProjectLatexIssues(lastCompiledFiles, entryFile, activeFilePath),
    [lastCompiledFiles, entryFile, activeFilePath],
  );
  const hasUncompiledChanges = useMemo(
    () =>
      latexSource !== compiledLatexSource ||
      !areProjectFilesEqual(projectFiles, lastCompiledFiles) ||
      (Boolean(compiledPdfDigest) && currentProjectDigest !== compiledPdfDigest),
    [
      latexSource,
      compiledLatexSource,
      projectFiles,
      lastCompiledFiles,
      compiledPdfDigest,
      currentProjectDigest,
    ],
  );

  const parsedLogs = useMemo(
    () =>
      parseTexCompileLogs({
        compileLog,
        issues: projectIssues,
        globalDiagnostic: latexDiagnostic,
        activeFilePath: activeFilePath || entryFile,
        files: projectFiles,
        entryFile,
      }),
    [compileLog, projectIssues, latexDiagnostic, activeFilePath, projectFiles, entryFile],
  );

  const errorCount = parsedLogs.errors.length;
  const warningCount = parsedLogs.warnings.length;
  const totalLogCount = parsedLogs.entries.length;
  const hasBlockingError = errorCount > 0 || Boolean(latexDiagnostic);

  useEffect(() => {
    if (prevDocIdRef.current !== present.id) {
      prevDocIdRef.current = present.id;
      setViewOverride('auto');
    }
  }, [present.id]);

  useEffect(() => {
    setViewOverride('auto');
  }, [hasBlockingError]);

  const showingLogs =
    viewOverride === 'logs' || (viewOverride === 'auto' && hasBlockingError);

  return (
    <section
      style={{ '--preview-width': `${previewPaneWidthPct}%` } as CSSProperties}
      className={cn(
        'w-full lg:w-[var(--preview-width)] h-full min-h-0 overflow-hidden shrink-0 bg-light-surface-container dark:bg-dark-surface-container flex-col flex-1 lg:flex-initial',
        className,
      )}
    >
      <div className="h-11 shrink-0 px-gutter-md lg:px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs min-w-0">
          <div className="flex items-center gap-gutter-xs min-w-0">
            <span
              className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              picture_as_pdf
            </span>
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
              Compiled PDF
            </span>
          </div>

          {compileEngine ? (
            <span
              className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] uppercase tracking-wide shrink-0"
              title={`Compiled using ${compileEngine}`}
            >
              {compileEngine}
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => setViewOverride(showingLogs ? 'resume' : 'logs')}
            aria-pressed={showingLogs}
            className={cn(
              'ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] font-semibold shrink-0 transition-colors',
              showingLogs
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : errorCount > 0
                  ? 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error hover:opacity-85'
                  : warningCount > 0
                    ? 'bg-warning-container text-on-warning-container hover:opacity-85'
                    : 'border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary',
            )}
            title={showingLogs ? 'Back to compiled PDF' : 'View LaTeX compiler logs & diagnostics'}
          >
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              {showingLogs
                ? 'picture_as_pdf'
                : errorCount > 0
                  ? 'error'
                  : warningCount > 0
                    ? 'warning'
                    : 'receipt_long'}
            </span>
            <span>
              {showingLogs
                ? 'Back to PDF'
                : errorCount > 0
                  ? `${errorCount} ${errorCount === 1 ? 'Error' : 'Errors'}`
                  : warningCount > 0
                    ? `${warningCount} ${warningCount === 1 ? 'Warn' : 'Warns'}`
                    : totalLogCount > 0
                      ? `Logs (${totalLogCount})`
                      : 'Logs'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            aria-label="Invert resume preview colors"
            aria-pressed={invertPdfPreview}
            title={invertPdfPreview ? 'Restore light paper preview' : 'Invert resume preview colors'}
            onClick={() => dispatch(toggleInvertPdfPreview())}
            className={cn(
              'w-7 h-7 rounded flex items-center justify-center transition-colors',
              invertPdfPreview
                ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high',
            )}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              invert_colors
            </span>
          </button>

          <span
            className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
            title="Rendered PDF page count"
          >
            {pageCount} {pageCount === 1 ? 'pg' : 'pgs'}
          </span>
          <div className="hidden lg:flex items-center gap-gutter-xs">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => dispatch(zoomOut())}
              className="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                remove
              </span>
            </button>
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface w-11 text-center tabular-nums">
              {zoom}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => dispatch(zoomIn())}
              className="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
            </button>
            <span
              className="h-4 w-px bg-light-outline-variant dark:bg-dark-outline-variant mx-gutter-xs"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={onCompile}
            disabled={isRefreshingPreview}
            title={
              hasUncompiledChanges
                ? 'Source edited — click to Compile (Ctrl+Enter)'
                : `Recompile project (last compiled in ${(lastCompileDurationMs / 1000).toFixed(1)}s • Ctrl+Enter)`
            }
            className={cn(
              'relative inline-flex items-center gap-gutter-xs px-gutter-md py-1 rounded font-label text-label-md font-medium transition-opacity whitespace-nowrap shrink-0',
              'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-95 disabled:opacity-65 shadow-xs',
            )}
          >
            <span
              className={cn(
                'material-symbols-outlined text-[16px]',
                isRefreshingPreview && 'animate-spin',
              )}
              aria-hidden="true"
            >
              sync
            </span>
            <span>{isRefreshingPreview ? 'Compiling...' : 'Compile'}</span>
            {hasUncompiledChanges && !isRefreshingPreview ? (
              <span
                aria-label="Uncompiled changes"
                className="w-2 h-2 rounded-full bg-amber-300 shrink-0"
              />
            ) : null}
          </button>
        </div>
      </div>

      {hasUncompiledChanges && !isRefreshingPreview ? (
        <div className="shrink-0 px-gutter-md lg:px-gutter-lg py-1.5 border-b border-amber-500/25 bg-amber-500/10 dark:bg-amber-950/35 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
              aria-hidden="true"
            />
            <span className="font-body text-[11px] text-light-on-surface dark:text-dark-on-surface truncate">
              Source edited — click Compile (Ctrl+Enter) to update PDF.
            </span>
          </div>
          <button
            type="button"
            onClick={onCompile}
            className="shrink-0 px-2 py-0.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-[11px] font-medium hover:opacity-90"
          >
            Compile now
          </button>
        </div>
      ) : null}

      <div
        data-testid="preview-scroll-region"
        className="relative flex-1 min-w-0 min-h-0 overflow-auto overscroll-contain p-gutter-md lg:p-gutter-xl"
      >
        {isRefreshingPreview && !showingLogs ? (
          <LoadingOverlay message="Compiling LaTeX with TeX engine..." />
        ) : null}

        {showingLogs ? (
          <LatexLogsPanel
            parsedLogs={parsedLogs}
            activeFilePath={activeFilePath || entryFile}
            files={projectFiles}
            compileLog={compileLog}
            isCompiling={isRefreshingPreview}
            onRecompile={onCompile}
            onBackToPdf={() => setViewOverride('resume')}
          />
        ) : (
          <ErrorBoundary
            title="PDF render failed"
            description="Unable to display the compiled PDF. Click Compile to retry."
            resetKeys={[compiledPdfBase64, zoom, invertPdfPreview, entryFile, present.template]}
            onReset={onCompile}
          >
            <LatexPdfViewer
              pdfBase64={compiledPdfBase64}
              zoom={zoom}
              invertColors={invertPdfPreview}
              onPageCountChange={setPageCount}
            />
          </ErrorBoundary>
        )}
      </div>
    </section>
  );
}

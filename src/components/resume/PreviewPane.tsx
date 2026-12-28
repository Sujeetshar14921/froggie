import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { resolveTemplateDocumentKind } from '../../constants/templates';
import { useAppDispatch, useAppSelector } from '../../store';
import { useListServerTemplatesQuery } from '../../store/api/resumeApi';
import { showToast, zoomIn, zoomOut } from '../../store/slices/editorUiSlice';
import {
  applyServerTemplate,
  computeProjectFilesDigest,
} from '../../store/slices/resumeHistorySlice';
import type { ProjectFile, ServerTemplateItem } from '../../types/resume';
import { cn } from '../../utils/cn';
import {
  canApplyTemplateToEntryFile,
  COVER_LETTER_ENTRY_FILE,
  getEntryFileBasename,
  getRequiredEntryFileForKind,
  RESUME_ENTRY_FILE,
} from '../../utils/documentKind';
import {
  mergeLatexDiagnosticWithIssues,
  scanProjectLatexIssues,
} from '../../utils/latexDiagnostics';
import {
  DEFAULT_ENTRY_FILE,
  normalizeProjectPath,
} from '../../utils/latexProject';
import { LatexAiDiagnosticsPanel } from '../ai/LatexAiDiagnosticsPanel';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { LoadingOverlay } from '../common/LoadingOverlay';
import { TemplateThumbnail } from '../templates/TemplateThumbnail';
import { LatexPdfViewer } from './LatexPdfViewer';
import { resolveTemplateMeta } from '../../services/templateMeta';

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
  const { zoom, previewPaneWidthPct, isRefreshingPreview, activeFilePath } = useAppSelector(
    (state) => state.editorUi,
  );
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
  const { data: serverTemplates = [], isLoading: isTemplatesLoading } =
    useListServerTemplatesQuery();
  const [pageCount, setPageCount] = useState(1);
  const [viewOverride, setViewOverride] = useState<'auto' | 'errors' | 'resume'>('auto');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const templatesTriggerRef = useRef<HTMLButtonElement>(null);
  const templatesDrawerRef = useRef<HTMLElement>(null);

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
    [latexSource, compiledLatexSource, projectFiles, lastCompiledFiles, compiledPdfDigest, currentProjectDigest],
  );

  const mergedPreviewIssues = useMemo(
    () =>
      mergeLatexDiagnosticWithIssues(
        projectIssues,
        latexDiagnostic,
        activeFilePath || entryFile,
      ),
    [projectIssues, latexDiagnostic, activeFilePath, entryFile],
  );

  const errorCount = mergedPreviewIssues.filter((it) => it.severity === 'error').length;
  const issueCount = mergedPreviewIssues.length;
  const hasBlockingError = errorCount > 0 || Boolean(latexDiagnostic);

  useEffect(() => {
    setViewOverride('auto');
  }, [hasBlockingError, compiledPdfBase64]);

  const showingErrors =
    issueCount > 0 &&
    (viewOverride === 'errors' || (viewOverride === 'auto' && hasBlockingError));

  const templateMeta = useMemo(
    () =>
      resolveTemplateMeta(
        present.template,
        serverTemplates.find((t) => t.id === present.template),
        lastCompiledFiles.map((f) => f.content).join('\n') || compiledLatexSource,
      ),
    [present.template, serverTemplates, lastCompiledFiles, compiledLatexSource],
  );
  const entryBase = getEntryFileBasename(entryFile);
  const supportsTemplatesForEntry =
    entryBase === RESUME_ENTRY_FILE || entryBase === COVER_LETTER_ENTRY_FILE;

  const visibleTemplates = useMemo(() => {
    if (!supportsTemplatesForEntry) return [];
    const targetKind = entryBase === COVER_LETTER_ENTRY_FILE ? 'cover-letter' : 'resume';
    return serverTemplates.filter((tpl) => resolveTemplateDocumentKind(tpl) === targetKind);
  }, [serverTemplates, entryBase, supportsTemplatesForEntry]);

  useEffect(() => {
    if (!supportsTemplatesForEntry && templatesOpen) {
      setTemplatesOpen(false);
    }
  }, [supportsTemplatesForEntry, templatesOpen]);

  useEffect(() => {
    if (!templatesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTemplatesOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        templatesDrawerRef.current?.contains(target) ||
        templatesTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setTemplatesOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [templatesOpen]);

  const handleSelectTemplate = (tpl: ServerTemplateItem) => {
    const tplKind = resolveTemplateDocumentKind(tpl);
    if (!canApplyTemplateToEntryFile(entryFile, tplKind)) {
      const requiredEntry = getRequiredEntryFileForKind(tplKind);
      dispatch(
        showToast({
          message:
            tplKind === 'cover-letter'
              ? `Main file "${entryBase}" hai — Cover Letter template apply karne ke liye main file ka naam "${requiredEntry}" hona mandatory hai.`
              : `Main file "${entryBase}" hai — Resume template apply karne ke liye main file ka naam "${requiredEntry}" hona mandatory hai.`,
          variant: 'warning',
        }),
      );
      return;
    }
    dispatch(applyServerTemplate(tpl));
    dispatch(showToast({ message: `Applied "${tpl.name}" template`, variant: 'success' }));
  };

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
          {supportsTemplatesForEntry ? (
            <button
              ref={templatesTriggerRef}
              type="button"
              onClick={() => setTemplatesOpen((prev) => !prev)}
              aria-expanded={templatesOpen}
              aria-haspopup="listbox"
              title={`Active template: ${templateMeta.name}`}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-colors shrink-0',
                templatesOpen
                  ? 'border-light-primary dark:border-dark-primary bg-light-primary/12 dark:bg-dark-primary/18 text-light-primary dark:text-dark-primary'
                  : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary text-light-on-surface dark:text-dark-on-surface',
              )}
            >
              <span
                className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary shrink-0"
                aria-hidden="true"
              >
                palette
              </span>
              <span className="font-label text-label-md font-medium">Templates</span>
              <span
                className={cn(
                  'material-symbols-outlined text-[16px] opacity-75 shrink-0 transition-transform',
                  templatesOpen && 'rotate-180',
                )}
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>
          ) : (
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
          )}

          {compileEngine ? (
            <span
              className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] uppercase tracking-wide shrink-0"
              title={`Compiled using ${compileEngine}`}
            >
              {compileEngine}
            </span>
          ) : null}

          {issueCount > 0 ? (
            <button
              type="button"
              onClick={() => setViewOverride(showingErrors ? 'resume' : 'errors')}
              aria-pressed={showingErrors}
              className={cn(
                'ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[11px] font-semibold shrink-0 transition-opacity hover:opacity-85',
                errorCount > 0
                  ? 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error'
                  : 'bg-warning-container text-on-warning-container',
              )}
              title={showingErrors ? 'Switch to compiled PDF' : 'Switch to LaTeX errors'}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                {showingErrors ? 'picture_as_pdf' : errorCount > 0 ? 'error' : 'warning'}
              </span>
              <span>
                {showingErrors
                  ? 'Show PDF'
                  : errorCount > 0
                    ? `${errorCount} ${errorCount === 1 ? 'Error' : 'Errors'}`
                    : `${issueCount} ${issueCount === 1 ? 'Warn' : 'Warns'}`}
              </span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-gutter-xs shrink-0">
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

      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {templatesOpen && supportsTemplatesForEntry ? (
          <aside
            ref={templatesDrawerRef}
            role="listbox"
            aria-label="Template previews"
            className="w-44 sm:w-52 h-full shrink-0 border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low flex flex-col max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:shadow-2xl"
          >
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 flex flex-col gap-2.5">
              {isTemplatesLoading ? (
                [0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="aspect-[210/297] w-full shrink-0 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high animate-pulse"
                  />
                ))
              ) : visibleTemplates.length === 0 ? (
                <div className="py-6 text-center text-[11px] text-light-on-surface-variant">
                  No templates available
                </div>
              ) : (
                visibleTemplates.map((tpl) => {
                  const isActive = present.template === tpl.id;
                  const tplKind = resolveTemplateDocumentKind(tpl);
                  const isEntryAllowed = canApplyTemplateToEntryFile(entryFile, tplKind);

                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      aria-disabled={!isEntryAllowed}
                      title={tpl.name}
                      aria-label={tpl.name}
                      onClick={() => handleSelectTemplate(tpl)}
                      className={cn(
                        'relative aspect-[210/297] w-full shrink-0 rounded-md overflow-hidden bg-white shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary',
                        !isEntryAllowed
                          ? 'opacity-65 cursor-not-allowed border border-light-outline-variant/60'
                          : isActive
                            ? 'ring-2 ring-light-primary dark:ring-dark-primary shadow-md'
                            : 'border border-light-outline-variant/60 dark:border-dark-outline-variant/50 hover:shadow-md hover:border-light-primary/70',
                      )}
                    >
                      <TemplateThumbnail tpl={tpl} />

                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center shadow"
                        >
                          <span className="material-symbols-outlined text-[13px]">check</span>
                        </span>
                      ) : !isEntryAllowed ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center shadow"
                        >
                          <span className="material-symbols-outlined text-[12px]">lock</span>
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        ) : null}

        <div
          data-testid="preview-scroll-region"
          className="relative flex-1 min-w-0 min-h-0 overflow-auto overscroll-contain p-gutter-md lg:p-gutter-xl"
        >
          {isRefreshingPreview ? <LoadingOverlay message="Compiling LaTeX with TeX engine..." /> : null}

          {showingErrors ? (
            <div className="w-full max-w-[820px] mx-auto">
              <LatexAiDiagnosticsPanel
                issues={projectIssues}
                globalDiagnostic={latexDiagnostic}
                activeFilePath={activeFilePath || entryFile}
                files={projectFiles}
                compileLog={compileLog}
                onShowResume={() => setViewOverride('resume')}
              />
            </div>
          ) : (
            <ErrorBoundary
              title="PDF render failed"
              description="Unable to display the compiled PDF. Click Compile to retry."
              resetKeys={[compiledPdfBase64, zoom, entryFile, present.template]}
              onReset={onCompile}
            >
              <LatexPdfViewer
                pdfBase64={compiledPdfBase64}
                zoom={zoom}
                onPageCountChange={setPageCount}
              />
            </ErrorBoundary>
          )}
        </div>
      </div>
    </section>
  );
}

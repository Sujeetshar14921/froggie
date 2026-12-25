import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { getTemplateMeta } from '../../constants/templates';
import { useAppDispatch, useAppSelector } from '../../store';
import { useListServerTemplatesQuery } from '../../store/api/resumeApi';
import { zoomIn, zoomOut } from '../../store/slices/editorUiSlice';
import { setPreviewStyleMode } from '../../store/slices/resumeHistorySlice';
import type { ProjectFile, TemplateMeta } from '../../types/resume';
import { cn } from '../../utils/cn';
import {
  mergeLatexDiagnosticWithIssues,
  scanProjectLatexIssues,
} from '../../utils/latexDiagnostics';
import {
  DEFAULT_ENTRY_FILE,
  normalizeProjectPath,
  resolvePreviewDocumentSource,
} from '../../utils/latexProject';
import { LatexAiDiagnosticsPanel } from '../ai/LatexAiDiagnosticsPanel';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { LoadingOverlay } from '../common/LoadingOverlay';
import { A4PreviewSheet } from './A4PreviewSheet';
import { CoverLetterPreviewSheet } from './CoverLetterPreviewSheet';
import { LatexFaithfulSheet } from './LatexFaithfulSheet';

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
    previewStyleMode,
    latexDiagnostic,
    lastCompileDurationMs,
  } = useAppSelector((state) => state.resumeHistory);
  const { data: serverTemplates = [] } = useListServerTemplatesQuery();
  const [pageCount, setPageCount] = useState(1);
  const [viewOverride, setViewOverride] = useState<'auto' | 'errors' | 'resume'>('auto');

  const projectFiles = useMemo(() => present.files ?? [], [present.files]);
  const lastCompiledFiles = useMemo(
    () => (compiledFiles && compiledFiles.length > 0 ? compiledFiles : projectFiles),
    [compiledFiles, projectFiles],
  );
  const entryFile = present.entryFile || DEFAULT_ENTRY_FILE;
  const resolvedPreview = useMemo(
    () => resolvePreviewDocumentSource(lastCompiledFiles, entryFile),
    [lastCompiledFiles, entryFile],
  );
  const projectIssues = useMemo(
    () => scanProjectLatexIssues(lastCompiledFiles, entryFile, activeFilePath),
    [lastCompiledFiles, entryFile, activeFilePath],
  );
  const hasUncompiledChanges = useMemo(
    () =>
      latexSource !== compiledLatexSource ||
      !areProjectFilesEqual(projectFiles, lastCompiledFiles),
    [latexSource, compiledLatexSource, projectFiles, lastCompiledFiles],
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
  }, [hasBlockingError]);

  const showingErrors =
    issueCount > 0 &&
    (viewOverride === 'errors' || (viewOverride === 'auto' && hasBlockingError));

  const docKind = resolvedPreview.documentKind;
  const templateMeta = useMemo<TemplateMeta>(() => {
    const baseMeta = getTemplateMeta(present.template);
    const serverMatch = serverTemplates.find((t) => t.id === present.template);
    if (!serverMatch) return baseMeta;
    const accentHex = serverMatch.accentHex || baseMeta.accentHex;
    return {
      ...baseMeta,
      id: serverMatch.id,
      name: serverMatch.name || baseMeta.name,
      selectLabel: serverMatch.name || baseMeta.selectLabel,
      description: serverMatch.description || baseMeta.description,
      entryFile: serverMatch.entryFile || baseMeta.entryFile,
      supportsPhoto: Boolean(serverMatch.supportsPhoto ?? baseMeta.supportsPhoto),
      hasColor: Boolean(accentHex && accentHex !== '#171D16'),
      accentHex,
      secondaryHex: serverMatch.secondaryHex ?? baseMeta.secondaryHex,
    };
  }, [present.template, serverTemplates]);
  const showTemplateRenderer = previewStyleMode === 'template';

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
          <span
            className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary shrink-0"
            aria-hidden="true"
          >
            picture_as_pdf
          </span>
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
            {showTemplateRenderer ? templateMeta.name : 'Live PDF Preview'}
          </span>

          <div
            role="tablist"
            aria-label="Preview render mode"
            className="ml-1 inline-flex items-center rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewStyleMode === 'template'}
              onClick={() => dispatch(setPreviewStyleMode('template'))}
              className={cn(
                'px-2 py-0.5 rounded font-label text-[11px] transition-colors',
                previewStyleMode === 'template'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
              )}
            >
              Template
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewStyleMode === 'latex'}
              onClick={() => dispatch(setPreviewStyleMode('latex'))}
              className={cn(
                'px-2 py-0.5 rounded font-label text-[11px] transition-colors',
                previewStyleMode === 'latex'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-sm'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
              )}
            >
              LaTeX
            </button>
          </div>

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
              title={showingErrors ? 'Switch to document preview' : 'Switch to LaTeX errors'}
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                {showingErrors ? 'article' : errorCount > 0 ? 'error' : 'warning'}
              </span>
              <span>
                {showingErrors
                  ? 'Show Document'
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
            title="Rendered A4 page count"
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
              Source edited — click Compile (Ctrl+Enter) to update preview.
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
        className="relative flex-1 min-h-0 overflow-auto overscroll-contain p-gutter-md lg:p-gutter-xl"
      >
        {isRefreshingPreview ? <LoadingOverlay message="Compiling LaTeX preview..." /> : null}

        {showingErrors ? (
          <div className="w-full max-w-[820px] mx-auto">
            <LatexAiDiagnosticsPanel
              issues={projectIssues}
              globalDiagnostic={latexDiagnostic}
              activeFilePath={activeFilePath || entryFile}
              files={projectFiles}
              onShowResume={() => setViewOverride('resume')}
            />
          </div>
        ) : (
          <ErrorBoundary
            title="Preview render failed"
            description="Unable to render the A4 sheet. Try refreshing the preview."
            resetKeys={[
              compiledLatexSource.length,
              zoom,
              entryFile,
              present.template,
              previewStyleMode,
              serverTemplates.length,
            ]}
            onReset={onCompile}
          >
            {showTemplateRenderer ? (
              docKind === 'cover-letter' ? (
                <CoverLetterPreviewSheet
                  latexSource={compiledLatexSource}
                  data={present.data}
                  template={present.template}
                  templateMeta={templateMeta}
                  zoom={zoom}
                  onPageCountChange={setPageCount}
                />
              ) : docKind === 'resume' ? (
                <A4PreviewSheet
                  data={present.data}
                  sectionOrder={present.sectionOrder}
                  sectionLabels={present.sectionLabels}
                  template={present.template}
                  templateMeta={templateMeta}
                  zoom={zoom}
                  onPageCountChange={setPageCount}
                />
              ) : (
                <LatexFaithfulSheet
                  latexSource={compiledLatexSource}
                  zoom={zoom}
                  onPageCountChange={setPageCount}
                />
              )
            ) : (
              <LatexFaithfulSheet
                latexSource={compiledLatexSource}
                zoom={zoom}
                onPageCountChange={setPageCount}
              />
            )}
          </ErrorBoundary>
        )}
      </div>
    </section>
  );
}

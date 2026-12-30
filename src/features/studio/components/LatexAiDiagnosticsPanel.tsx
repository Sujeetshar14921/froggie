import { useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useFixLatexWithAiMutation } from '@/features/studio/api/studioApi';
import { setLastLatexFix } from '@/features/studio/store/aiSlice';
import {
  openGuestModal,
  requestJumpToLine,
  setMobileTab,
  showToast,
} from '@/features/studio/store/editorUiSlice';
import { applyAiLatexReplacement } from '@/features/studio/store/resumeHistorySlice';
import type { LatexIssueItem } from '@/features/studio/types/ai';
import type { LatexDiagnostic, ProjectFile } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { mergeLatexDiagnosticWithIssues } from '@/features/studio/utils/latexDiagnostics';
import { DEFAULT_ENTRY_FILE, normalizeProjectPath } from '@/features/studio/utils/latexProject';
import { Button } from '@/shared/ui/Button';

interface LatexAiDiagnosticsPanelProps {
  issues: LatexIssueItem[];
  globalDiagnostic: LatexDiagnostic | null;
  activeFilePath: string;
  files: ProjectFile[];
  compileLog?: string;
  onShowResume?: () => void;
}

/**
 * Displays real-time LaTeX compilation and syntax diagnostics inside the Preview section
 * with file/line jump navigation and Groq AI repair.
 */
export function LatexAiDiagnosticsPanel({
  issues,
  globalDiagnostic,
  activeFilePath,
  files,
  compileLog,
  onShowResume,
}: LatexAiDiagnosticsPanelProps) {
  const dispatch = useAppDispatch();
  const { selectedModel } = useAppSelector((state) => state.ai);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [fixLatexWithAi, { isLoading: isFixing }] = useFixLatexWithAiMutation();
  const [fixingIssueId, setFixingIssueId] = useState<string | null>(null);
  const [fixError, setFixError] = useState<string | null>(null);
  const [showRawLog, setShowRawLog] = useState(false);

  const mergedIssues = mergeLatexDiagnosticWithIssues(issues, globalDiagnostic, activeFilePath);
  const errorCount = mergedIssues.filter((it) => it.severity === 'error').length;
  const warningCount = mergedIssues.length - errorCount;

  const findFileContent = (filePath: string): string => {
    const norm = normalizeProjectPath(filePath);
    return (
      files.find((f) => normalizeProjectPath(f.path) === norm)?.content ??
      files.find((f) => normalizeProjectPath(f.path) === normalizeProjectPath(activeFilePath))
        ?.content ??
      files[0]?.content ??
      ''
    );
  };

  const handleJumpToIssue = (issue: LatexIssueItem) => {
    dispatch(
      requestJumpToLine({
        filePath: issue.filePath || activeFilePath || DEFAULT_ENTRY_FILE,
        line: issue.line,
      }),
    );
    dispatch(setMobileTab('edit'));
  };

  const handleAiFixIssue = async (issue: LatexIssueItem) => {
    setFixError(null);
    if (!isAuthenticated) {
      dispatch(openGuestModal(null));
      dispatch(
        showToast({
          message: 'Please sign in to fix LaTeX issues with AI.',
          variant: 'warning',
        }),
      );
      return;
    }

    setFixingIssueId(issue.id);

    try {
      const targetContent = findFileContent(issue.filePath);
      const result = await fixLatexWithAi({
        filePath: issue.filePath,
        latexSource: targetContent,
        issueTitle: issue.title,
        issueDescription: issue.description,
        targetLine: issue.line,
        model: selectedModel,
      }).unwrap();

      dispatch(
        applyAiLatexReplacement({
          path: issue.filePath,
          fixedContent: result.fixedSource,
        }),
      );
      dispatch(
        setLastLatexFix({
          id: `${issue.id}-${Date.now()}`,
          title: result.summary,
          explanation: result.explanation,
          model: result.model,
          mode: result.mode,
          latencyMs: result.latencyMs,
        }),
      );
      dispatch(
        showToast({
          message: `Fixed "${issue.title}" via AI (${result.latencyMs}ms)`,
          variant: 'success',
        }),
      );
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to apply AI LaTeX fix.';
      setFixError(message);
      dispatch(showToast({ message, variant: 'error' }));
    } finally {
      setFixingIssueId(null);
    }
  };

  const handleFixAll = async () => {
    if (mergedIssues.length === 0) return;
    await handleAiFixIssue(mergedIssues[0]);
  };

  if (mergedIssues.length === 0 && !fixError) {
    return null;
  }

  return (
    <div className="shrink-0 flex flex-col gap-gutter-sm" aria-live="polite">
      {fixError ? (
        <div
          role="alert"
          className="rounded-lg border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 px-gutter-md py-gutter-sm flex items-center justify-between gap-2 text-body-sm text-light-on-error-container dark:text-dark-on-error-container"
        >
          <span>{fixError}</span>
          <button
            type="button"
            onClick={() => setFixError(null)}
            className="font-label text-label-sm underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {mergedIssues.length > 0 ? (
        <section
          aria-label="LaTeX errors in preview"
          className={cn(
            'rounded-lg border overflow-hidden shadow-sm',
            errorCount > 0
              ? 'border-light-error/60 dark:border-dark-error/60 bg-light-error-container/35 dark:bg-dark-error-container/30'
              : 'border-amber-500/45 bg-amber-500/10 dark:bg-amber-950/30',
          )}
        >
          <div
            className={cn(
              'px-gutter-md py-gutter-xs border-b flex flex-wrap items-center justify-between gap-2',
              errorCount > 0
                ? 'bg-light-error-container/75 dark:bg-dark-error-container/60 border-light-error/25 dark:border-dark-error/25'
                : 'bg-amber-500/15 border-amber-500/25',
            )}
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span
                className={cn(
                  'material-symbols-outlined text-[18px] shrink-0',
                  errorCount > 0
                    ? 'text-light-error dark:text-dark-error'
                    : 'text-amber-600 dark:text-amber-400',
                )}
                aria-hidden="true"
              >
                {errorCount > 0 ? 'error' : 'warning'}
              </span>
              <div className="min-w-0">
                <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  {errorCount > 0
                    ? `${errorCount} LaTeX ${errorCount === 1 ? 'Error' : 'Errors'}`
                    : ''}
                  {errorCount > 0 && warningCount > 0 ? ' • ' : ''}
                  {warningCount > 0
                    ? `${warningCount} ${warningCount === 1 ? 'Warning' : 'Warnings'}`
                    : ''}
                </div>
                <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Fix the LaTeX issues below using Fix with AI to view your document preview.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {compileLog ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon="terminal"
                  onClick={() => setShowRawLog((prev) => !prev)}
                >
                  {showRawLog ? 'Hide Log' : 'TeX Log'}
                </Button>
              ) : null}
              {mergedIssues.length > 1 ? (
                <Button
                  variant="danger"
                  size="sm"
                  icon="auto_awesome"
                  disabled={isFixing}
                  onClick={() => void handleFixAll()}
                >
                  {isFixing ? 'Fixing...' : 'Fix All with AI'}
                </Button>
              ) : null}
              {onShowResume ? (
                <Button
                  variant="outline"
                  size="sm"
                  icon="visibility"
                  onClick={onShowResume}
                >
                  Show PDF
                </Button>
              ) : null}
            </div>
          </div>

          {showRawLog && compileLog ? (
            <pre className="p-gutter-md max-h-56 overflow-auto bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed border-b border-light-outline-variant/40 whitespace-pre-wrap">
              {compileLog}
            </pre>
          ) : null}

          <div className="max-h-[70vh] overflow-y-auto divide-y divide-light-error/20 dark:divide-dark-error/20 bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/90">
            {mergedIssues.map((issue) => {
              const isRowFixing = isFixing && fixingIssueId === issue.id;
              return (
                <div
                  key={`${issue.filePath}:${issue.id}`}
                  className="px-gutter-md py-gutter-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => handleJumpToIssue(issue)}
                      title={`Jump to ${issue.filePath} line ${issue.line}`}
                      className={cn(
                        'shrink-0 mt-0.5 px-2 py-0.5 rounded font-mono text-[11px] font-medium transition-opacity hover:opacity-85 inline-flex items-center gap-1',
                        issue.severity === 'error'
                          ? 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error'
                          : 'bg-warning-container text-on-warning-container',
                      )}
                    >
                      <span>{issue.filePath}</span>
                      <span>•</span>
                      <span>Ln {issue.line}</span>
                    </button>
                    <div className="min-w-0">
                      <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                        {issue.title}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {issue.description}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-1.5 self-end sm:self-center">
                    <Button
                      variant={issue.severity === 'error' ? 'danger' : 'outline'}
                      size="sm"
                      icon="auto_awesome"
                      disabled={isFixing}
                      onClick={() => void handleAiFixIssue(issue)}
                    >
                      {isRowFixing ? 'Fixing...' : 'Fix with AI'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}

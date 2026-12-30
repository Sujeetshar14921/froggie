import { useMemo, useState } from 'react';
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
import type { ProjectFile } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { DEFAULT_ENTRY_FILE, normalizeProjectPath } from '@/features/studio/utils/latexProject';
import type { ParsedTexLogsResult, TexLogEntry } from '@/features/studio/utils/texLogParser';
import { Button } from '@/shared/ui/Button';

type LogFilterTab = 'all' | 'errors' | 'warnings' | 'info';

interface LatexLogsPanelProps {
  parsedLogs: ParsedTexLogsResult;
  activeFilePath: string;
  files: ProjectFile[];
  compileLog?: string;
  isCompiling?: boolean;
  onRecompile: () => void;
  onBackToPdf: () => void;
}

export function LatexLogsPanel({
  parsedLogs,
  activeFilePath,
  files,
  compileLog = '',
  isCompiling = false,
  onRecompile,
  onBackToPdf,
}: LatexLogsPanelProps) {
  const dispatch = useAppDispatch();
  const { selectedModel } = useAppSelector((state) => state.ai);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [fixLatexWithAi, { isLoading: isFixing }] = useFixLatexWithAiMutation();

  const [activeTab, setActiveTab] = useState<LogFilterTab>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [rawLogsOpen, setRawLogsOpen] = useState(false);
  const [fixingTarget, setFixingTarget] = useState<{
    id: string;
    filePath: string;
    line: number;
  } | null>(null);
  const [fixError, setFixError] = useState<string | null>(null);

  const visibleEntries = useMemo(() => {
    if (activeTab === 'errors') return parsedLogs.errors;
    if (activeTab === 'warnings') return parsedLogs.warnings;
    if (activeTab === 'info') return parsedLogs.infos;
    return parsedLogs.entries;
  }, [activeTab, parsedLogs]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleJumpToEntry = (entry: TexLogEntry) => {
    dispatch(
      requestJumpToLine({
        filePath: entry.filePath || activeFilePath || DEFAULT_ENTRY_FILE,
        line: entry.line,
      }),
    );
    dispatch(setMobileTab('edit'));
  };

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

  const handleAiFixEntry = async (entry: TexLogEntry) => {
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

    setFixingTarget({ id: entry.id, filePath: entry.filePath, line: entry.line });
    try {
      const targetContent = findFileContent(entry.filePath);
      const result = await fixLatexWithAi({
        filePath: entry.filePath,
        latexSource: targetContent,
        issueTitle: entry.title,
        issueDescription: entry.description,
        targetLine: entry.line,
        model: selectedModel,
      }).unwrap();

      dispatch(
        applyAiLatexReplacement({
          path: entry.filePath,
          fixedContent: result.fixedSource,
        }),
      );
      dispatch(
        setLastLatexFix({
          id: `${entry.id}-${Date.now()}`,
          title: result.summary,
          explanation: result.explanation,
          model: result.model,
          mode: result.mode,
          latencyMs: result.latencyMs,
        }),
      );
      dispatch(
        showToast({
          message: `Fixed "${entry.title}" via AI (${result.latencyMs}ms)`,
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
      setFixingTarget(null);
    }
  };

  const filterTabs: Array<{ id: LogFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All logs', count: parsedLogs.entries.length },
    { id: 'errors', label: 'Errors', count: parsedLogs.errors.length },
    { id: 'warnings', label: 'Warnings', count: parsedLogs.warnings.length },
    { id: 'info', label: 'Info', count: parsedLogs.infos.length },
  ];

  const firstFixable = parsedLogs.errors[0] ?? parsedLogs.warnings.find((w) => w.canAiFix);

  return (
    <div className="w-full max-w-[900px] mx-auto flex flex-col gap-gutter-sm" aria-live="polite">
      {/* Top Overleaf Logs Action Row: Recompile + Back to PDF */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon="sync"
            disabled={isCompiling}
            onClick={onRecompile}
          >
            {isCompiling ? 'Compiling...' : 'Recompile'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onBackToPdf}
            className="rounded-full"
          >
            Back to PDF
          </Button>
        </div>

        {firstFixable ? (
          <Button
            variant={parsedLogs.errors.length > 0 ? 'danger' : 'outline'}
            size="sm"
            icon="auto_awesome"
            disabled={isFixing}
            title={`Fix "${firstFixable.title}" (${firstFixable.filePath}:${firstFixable.line})`}
            onClick={() => void handleAiFixEntry(firstFixable)}
          >
            {isFixing ? 'Fixing...' : `Fix Line ${firstFixable.line}`}
          </Button>
        ) : null}
      </div>

      {/* Overleaf Filter Tabs: All logs | Errors | Warnings | Info */}
      <div
        role="tablist"
        aria-label="Filter compiler logs"
        className="flex items-center gap-1 border-b border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto no-scrollbar"
      >
        {filterTabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2 font-label text-label-md border-b-2 transition-colors whitespace-nowrap',
                selected
                  ? 'border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface font-semibold'
                  : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'px-1.5 py-0.2 rounded-full text-[11px] tabular-nums leading-tight',
                  tab.id === 'errors' && tab.count > 0
                    ? 'bg-light-error/15 text-light-error dark:bg-dark-error/20 dark:text-dark-error'
                    : tab.id === 'warnings' && tab.count > 0
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-light-surface-container-highest dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant',
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {(isFixing && fixingTarget) || isCompiling ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-light-primary/35 dark:border-dark-primary/35 bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-md py-2 flex flex-col gap-1.5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 text-label-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-3.5 h-3.5 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin shrink-0"
                aria-hidden="true"
              />
              <span className="font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                {isFixing && fixingTarget
                  ? `AI repairing ${fixingTarget.filePath} (line ${fixingTarget.line})...`
                  : 'Recompiling TeX logs to verify status...'}
              </span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-primary dark:text-dark-primary shrink-0">
              {isFixing ? 'AI Patch' : 'Verifying'}
            </span>
          </div>
          <div className="h-1 w-full rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-high overflow-hidden">
            <div className="h-full w-2/5 rounded-full bg-light-primary dark:bg-dark-primary animate-[froggie-progress-slide_1.1s_ease-in-out_infinite]" />
          </div>
        </div>
      ) : null}

      {fixError ? (
        <div
          role="alert"
          className="rounded-md border border-light-error dark:border-dark-error bg-light-error-container/70 dark:bg-dark-error-container/60 px-gutter-md py-gutter-sm flex items-center justify-between gap-2 text-body-sm text-light-on-error-container dark:text-dark-on-error-container"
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

      {/* Structured Expandable Log Cards */}
      <div className="flex flex-col gap-2">
        {visibleEntries.length === 0 ? (
          <div className="rounded-md border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-md py-gutter-md text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No {activeTab === 'all' ? 'compiler messages' : activeTab} found in the latest compilation.
          </div>
        ) : (
          visibleEntries.map((entry) => {
            const isExpanded = Boolean(expandedIds[entry.id]);
            const isRowFixing = isFixing && fixingTarget?.id === entry.id;
            const titleColor =
              entry.level === 'error'
                ? 'text-light-error dark:text-dark-error'
                : entry.level === 'warning'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-sky-700 dark:text-sky-400';

            return (
              <div
                key={entry.id}
                className={cn(
                  'rounded-md border overflow-hidden shadow-xs transition-colors',
                  isRowFixing
                    ? 'border-light-primary dark:border-dark-primary bg-light-secondary-container/20 dark:bg-dark-secondary-container/20'
                    : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low',
                )}
              >
                <div className="flex items-center justify-between gap-2 px-gutter-md py-gutter-sm">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(entry.id)}
                    className="flex-1 min-w-0 flex items-start gap-2.5 text-left focus:outline-none"
                  >
                    <span
                      className="material-symbols-outlined text-[18px] mt-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 transition-transform"
                      aria-hidden="true"
                    >
                      {isExpanded ? 'expand_more' : 'chevron_right'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className={cn('font-label text-label-md font-semibold break-words', titleColor)}>
                        {entry.title}
                      </div>
                      <div className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {entry.displayFilePath}, {entry.line}
                      </div>
                    </div>
                  </button>

                  <div className="shrink-0 flex items-center gap-1.5">
                    {entry.canAiFix ? (
                      <button
                        type="button"
                        disabled={isFixing}
                        onClick={() => void handleAiFixEntry(entry)}
                        title="Fix this issue with AI"
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-1 rounded font-label text-[11px] font-medium transition-opacity disabled:opacity-50',
                          entry.level === 'error'
                            ? 'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error'
                            : 'border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary',
                        )}
                      >
                        <span
                          className={cn(
                            isRowFixing
                              ? 'w-3 h-3 rounded-full border-[1.5px] border-current border-t-transparent animate-spin'
                              : 'material-symbols-outlined text-[13px]',
                          )}
                          aria-hidden="true"
                        >
                          {isRowFixing ? null : 'auto_awesome'}
                        </span>
                        <span className="hidden sm:inline">
                          {isRowFixing ? 'Repairing...' : 'Fix AI'}
                        </span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => handleJumpToEntry(entry)}
                      aria-label={`Jump to ${entry.filePath} line ${entry.line}`}
                      title={`Jump to ${entry.filePath}, line ${entry.line}`}
                      className="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-primary dark:hover:text-dark-primary"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        my_location
                      </span>
                    </button>
                  </div>
                </div>

                {isExpanded ? (
                  <div className="px-gutter-md pb-gutter-sm pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 flex flex-col gap-2">
                    <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {entry.description}
                    </p>
                    {entry.rawExcerpt ? (
                      <pre className="p-2 rounded bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap">
                        {entry.rawExcerpt}
                      </pre>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })
        )}

        {/* Collapsible Raw Logs Card (exact match to Overleaf bottom section) */}
        <div className="rounded-md border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low overflow-hidden shadow-xs">
          <div className="flex items-center justify-between gap-2 px-gutter-md py-gutter-sm">
            <button
              type="button"
              aria-expanded={rawLogsOpen}
              onClick={() => setRawLogsOpen((prev) => !prev)}
              className="flex-1 flex items-center gap-2.5 text-left font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none"
            >
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
                aria-hidden="true"
              >
                {rawLogsOpen ? 'expand_more' : 'chevron_right'}
              </span>
              <span>Raw logs</span>
            </button>

            {compileLog ? (
              <button
                type="button"
                aria-label="Copy raw compiler log"
                title="Copy raw logs"
                onClick={() => {
                  void navigator.clipboard?.writeText(compileLog);
                  dispatch(showToast({ message: 'Copied raw compiler logs' }));
                }}
                className="w-7 h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  content_copy
                </span>
              </button>
            ) : null}
          </div>

          {rawLogsOpen ? (
            <div className="border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
              {compileLog.trim() ? (
                <pre className="p-gutter-md max-h-80 overflow-auto bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                  {compileLog}
                </pre>
              ) : (
                <div className="px-gutter-md py-gutter-sm font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No raw compiler log yet — click Recompile to view full TeX logs.
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

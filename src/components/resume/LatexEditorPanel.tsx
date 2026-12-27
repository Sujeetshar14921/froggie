import { useEffect, useMemo, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  closeFileTab,
  setActiveFilePath,
  showToast,
} from '../../store/slices/editorUiSlice';
import {
  includeFileInEntry,
  splitEntryIntoSectionFiles,
  updateFileContent,
} from '../../store/slices/resumeHistorySlice';
import { cn } from '../../utils/cn';
import { scanLatexFileIssues } from '../../utils/latexDiagnostics';
import { tokenizeLatexLine } from '../../utils/latexGenerator';
import {
  DEFAULT_ENTRY_FILE,
  isAvatarImagePath,
  isFileIncludedInEntry,
  isProjectImageFile,
  isStandaloneProjectFile,
  normalizeProjectPath,
} from '../../utils/latexProject';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';

export function LatexEditorPanel() {
  const dispatch = useAppDispatch();
  const { activeFilePath, openFilePaths, scrollToLineRequest } = useAppSelector(
    (state) => state.editorUi,
  );
  const { latexDiagnostic, present, compiledFiles } = useAppSelector(
    (state) => state.resumeHistory,
  );
  const highlightRef = useRef<HTMLPreElement>(null);
  const lineNumRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastTexFilePathRef = useRef<string>(DEFAULT_ENTRY_FILE);

  const files = useMemo(() => present.files ?? [], [present.files]);
  const entryFile = present.entryFile || DEFAULT_ENTRY_FILE;

  const activeFile = useMemo(
    () =>
      files.find((f) => normalizeProjectPath(f.path) === normalizeProjectPath(activeFilePath)) ??
      files.find((f) => f.path === entryFile) ??
      files[0],
    [files, activeFilePath, entryFile],
  );

  const compiledContentByPath = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of compiledFiles ?? []) {
      map.set(normalizeProjectPath(f.path), f.content);
    }
    return map;
  }, [compiledFiles]);

  const openTabs = useMemo(() => {
    const fileMap = new Map(files.map((f) => [normalizeProjectPath(f.path), f]));
    const resolved = openFilePaths
      .map((p) => fileMap.get(normalizeProjectPath(p)))
      .filter((f): f is NonNullable<typeof f> => Boolean(f));
    if (
      activeFile &&
      !resolved.some((f) => normalizeProjectPath(f.path) === normalizeProjectPath(activeFile.path))
    ) {
      resolved.push(activeFile);
    }
    return resolved;
  }, [files, openFilePaths, activeFile]);

  const duplicateTabNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tab of openTabs) {
      const name = tab.path.split('/').pop() ?? tab.path;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return counts;
  }, [openTabs]);

  const currentContent = activeFile?.content ?? '';
  const currentPath = activeFile?.path ?? entryFile;
  const isEntryFile = currentPath === entryFile;
  const isImageAsset = activeFile ? isProjectImageFile(activeFile) : false;
  const isAvatarAsset = isImageAsset && isAvatarImagePath(currentPath);

  useEffect(() => {
    if (!isImageAsset && currentPath && /\.tex$/i.test(currentPath)) {
      lastTexFilePathRef.current = currentPath;
    }
  }, [isImageAsset, currentPath]);

  const targetTexPath = useMemo(() => {
    const remembered = lastTexFilePathRef.current;
    if (remembered && files.some((f) => normalizeProjectPath(f.path) === normalizeProjectPath(remembered))) {
      return remembered;
    }
    return entryFile;
  }, [files, entryFile]);
  const isStandalone = activeFile ? isStandaloneProjectFile(activeFile) : false;
  const isIncluded = isFileIncludedInEntry(files, currentPath, entryFile);

  const canSplitEntryToFiles = useMemo(() => {
    if (!isEntryFile || isImageAsset) return false;
    const secHits = (currentContent.match(/\\(?:section\*?|cvsection|rSection|begin\{rSection\})\{/g) ?? []).length;
    return secHits >= 2;
  }, [isEntryFile, isImageAsset, currentContent]);

  const lines = useMemo(() => (isImageAsset ? [] : currentContent.split('\n')), [isImageAsset, currentContent]);
  const tokenizedLines = useMemo(() => lines.map((line) => tokenizeLatexLine(line)), [lines]);
  const liveIssues = useMemo(
    () => (isImageAsset ? [] : scanLatexFileIssues(currentContent, currentPath, isEntryFile)),
    [isImageAsset, currentContent, currentPath, isEntryFile],
  );
  const errorLineSet = useMemo(() => {
    const set = new Set<number>();
    for (const iss of liveIssues) {
      set.add(iss.line);
    }
    if (isEntryFile && latexDiagnostic?.line) {
      set.add(latexDiagnostic.line);
    }
    return set;
  }, [liveIssues, isEntryFile, latexDiagnostic]);

  useEffect(() => {
    if (!scrollToLineRequest || scrollToLineRequest.filePath !== currentPath) return;
    const ta = textareaRef.current;
    if (!ta) return;

    const targetLineIdx = Math.max(0, Math.min(lines.length - 1, scrollToLineRequest.line - 1));
    const scrollTop = Math.max(0, targetLineIdx * 20 - 40);
    ta.scrollTop = scrollTop;
    if (highlightRef.current) highlightRef.current.scrollTop = scrollTop;
    if (lineNumRef.current) lineNumRef.current.scrollTop = scrollTop;

    const charPos = lines
      .slice(0, targetLineIdx)
      .reduce((acc, l) => acc + l.length + 1, 0);
    ta.focus();
    ta.setSelectionRange(charPos, charPos);
  }, [scrollToLineRequest, currentPath, lines]);

  const handleScrollSync = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
    if (lineNumRef.current) {
      lineNumRef.current.scrollTop = scrollTop;
    }
  };

  return (
    <div className="flex-1 flex flex-col p-gutter-md lg:p-gutter-lg gap-gutter-md lg:min-h-0 lg:overflow-hidden">
      {/* Top Multi-File Editor Tabs Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant pb-gutter-xs">
        <div
          role="tablist"
          aria-label="Opened project files"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1 py-0.5"
        >
          {openTabs.map((tab) => {
            const normTab = normalizeProjectPath(tab.path);
            const isTabActive = normTab === normalizeProjectPath(currentPath);
            const isTabEntry = normTab === normalizeProjectPath(entryFile);
            const fileName = tab.path.split('/').pop() ?? tab.path;
            const displayLabel =
              (duplicateTabNames.get(fileName) ?? 0) > 1 ? tab.path : fileName;
            const isUncompiled = compiledContentByPath.get(normTab) !== tab.content;
            const canClose = openTabs.length > 1 || !isTabEntry;

            return (
              <div
                key={tab.path}
                role="presentation"
                className={cn(
                  'group shrink-0 inline-flex items-center rounded border transition-colors duration-state-change',
                  isTabActive
                    ? 'border-light-primary/60 dark:border-dark-primary/60 bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container/70 dark:bg-dark-surface-container/60 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
                )}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  title={tab.path}
                  onClick={() => dispatch(setActiveFilePath(tab.path))}
                  className={cn(
                    'inline-flex items-center gap-1.5 py-1 font-mono text-[12px] focus:outline-none',
                    canClose ? 'pl-2.5 pr-1' : 'px-2.5',
                    isTabActive && 'font-medium',
                  )}
                >
                  <span
                    className={cn(
                      'material-symbols-outlined text-[14px] shrink-0',
                      isTabEntry
                        ? 'text-light-primary dark:text-dark-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                    )}
                    aria-hidden="true"
                  >
                    {isTabEntry ? 'article' : isProjectImageFile(tab) ? 'image' : 'description'}
                  </span>
                  <span className="truncate max-w-[160px]">{displayLabel}</span>
                  {isUncompiled ? (
                    <span
                      title="Edited since last Compile"
                      aria-label="Uncompiled changes"
                      className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                    />
                  ) : null}
                </button>

                {canClose ? (
                  <button
                    type="button"
                    aria-label={`Close ${tab.path}`}
                    title={`Close ${tab.path}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      dispatch(closeFileTab({ path: tab.path, entryFile }));
                    }}
                    className={cn(
                      'mr-1 w-4 h-4 rounded-sm inline-flex items-center justify-center transition-colors hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest',
                      isTabActive
                        ? 'opacity-80 hover:opacity-100'
                        : 'opacity-60 group-hover:opacity-100',
                    )}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {canSplitEntryToFiles ? (
          <div className="shrink-0 flex flex-wrap items-center gap-gutter-xs">
            <Button
              variant="outline"
              size="sm"
              icon="account_tree"
              onClick={() => {
                dispatch(splitEntryIntoSectionFiles());
                dispatch(setActiveFilePath(entryFile));
                dispatch(showToast({ message: 'Split sections into modular sections/ files' }));
              }}
            >
              Split into sections/
            </Button>
          </div>
        ) : null}
      </div>

      {!isImageAsset && !isIncluded && !isEntryFile && !isStandalone ? (
        <AlertBanner
          variant="warning"
          icon="link_off"
          description={`${currentPath} is not yet included in ${entryFile} via \\input{...}, so it won't appear in the compiled PDF until linked.`}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                dispatch(includeFileInEntry(currentPath));
                dispatch(showToast({ message: `Added \\input for ${currentPath} in ${entryFile}` }));
              }}
            >
              Link in {entryFile}
            </Button>
          }
        />
      ) : null}

      {/* Editable Syntax-Highlighted Code Editor or Image Asset Preview */}
      {isImageAsset ? (
        <div className="flex-1 min-h-[240px] lg:min-h-0 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col items-center justify-center gap-gutter-md p-gutter-lg overflow-auto text-center">
          {currentContent.startsWith('data:image/') ? (
            <img
              src={currentContent}
              alt={currentPath}
              className="max-w-full max-h-[320px] rounded border border-light-outline-variant/60 dark:border-dark-outline-variant/60 object-contain shadow-sm"
            />
          ) : null}
          <div className="flex flex-col items-center gap-2 max-w-md">
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                {currentPath}
              </span>
              {isAvatarAsset ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[11px]">
                  Template Profile Pic
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-[11px]">
                  Manual Reference Asset
                </span>
              )}
            </div>
            <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isAvatarAsset
                ? 'Templates that include a profile photo automatically display avatar.jpg / avatar.png. You can also place it manually anywhere with \\includegraphics:'
                : 'Use this image manually anywhere in your resume or cover letter via \\includegraphics:'}
            </p>
            <code className="px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container font-mono text-[12px] break-all">
              {`\\includegraphics[width=0.25\\textwidth]{${currentPath}}`}
            </code>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                icon="content_copy"
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    `\\includegraphics[width=0.25\\textwidth]{${currentPath}}`,
                  );
                  dispatch(showToast({ message: `Copied \\includegraphics snippet for ${currentPath}` }));
                }}
              >
                Copy \includegraphics
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon="add_photo_alternate"
                onClick={() => {
                  const targetFile =
                    files.find(
                      (f) => normalizeProjectPath(f.path) === normalizeProjectPath(targetTexPath),
                    ) ?? files.find((f) => f.path === entryFile);
                  if (!targetFile) return;
                  const snippet = `\\includegraphics[width=0.25\\textwidth]{${currentPath}}`;
                  const raw = targetFile.content;
                  const endDocIdx = raw.lastIndexOf('\\end{document}');
                  const nextContent =
                    endDocIdx >= 0
                      ? `${raw.slice(0, endDocIdx).trimEnd()}\n\n${snippet}\n\n${raw.slice(endDocIdx)}`
                      : `${raw.trimEnd()}\n\n${snippet}\n`;
                  dispatch(updateFileContent({ path: targetFile.path, content: nextContent }));
                  dispatch(setActiveFilePath(targetFile.path));
                  dispatch(
                    showToast({
                      message: `Inserted ${currentPath.split('/').pop()} into ${targetFile.path} — press Compile to preview`,
                    }),
                  );
                }}
              >
                Insert in {targetTexPath.split('/').pop() ?? targetTexPath}
              </Button>
            </div>
          </div>
        </div>
      ) : (
      <div className="flex-1 min-h-[240px] lg:min-h-0 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex overflow-hidden font-mono text-mono-sm">
        <div
          ref={lineNumRef}
          aria-hidden="true"
          className="py-gutter-md px-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant select-none text-right tabular-nums border-r border-light-outline-variant dark:border-dark-outline-variant leading-5 overflow-hidden"
        >
          {lines.map((_, idx) => {
            const isErr = errorLineSet.has(idx + 1);
            return (
              <div
                key={idx}
                className={cn(isErr && 'text-light-error dark:text-dark-error font-bold')}
              >
                {idx + 1}
              </div>
            );
          })}
        </div>

        <div className="relative flex-1 overflow-hidden">
          <pre
            ref={highlightRef}
            aria-hidden="true"
            className="absolute inset-0 m-0 p-gutter-md overflow-hidden whitespace-pre font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface leading-5 pointer-events-none"
          >
            {tokenizedLines.map((tokens, lineIdx) => {
              const isErrLine = errorLineSet.has(lineIdx + 1);
              return (
                <div
                  key={lineIdx}
                  className={cn(
                    isErrLine && 'bg-light-error-container/50 dark:bg-dark-error-container/40 rounded',
                  )}
                >
                  {tokens.map((tok, tIdx) => (
                    <span
                      key={tIdx}
                      className={
                        tok.type === 'command'
                          ? 'text-light-primary dark:text-dark-primary font-medium'
                          : tok.type === 'brace'
                            ? 'text-warning'
                            : tok.type === 'comment'
                              ? 'text-light-outline dark:text-dark-outline italic'
                              : undefined
                      }
                    >
                      {tok.value}
                    </span>
                  ))}
                </div>
              );
            })}
          </pre>

          <textarea
            ref={textareaRef}
            aria-label={`LaTeX source editor (${currentPath})`}
            value={currentContent}
            spellCheck={false}
            onScroll={handleScrollSync}
            onChange={(e) =>
              dispatch(updateFileContent({ path: currentPath, content: e.target.value }))
            }
            className="relative z-10 w-full h-full resize-none border-0 bg-transparent p-gutter-md font-mono text-mono-sm leading-5 text-transparent caret-light-on-surface dark:caret-dark-on-surface focus:outline-none focus:ring-0 whitespace-pre overflow-auto overscroll-contain selection:bg-light-secondary-container/40"
          />
        </div>
      </div>
      )}
    </div>
  );
}

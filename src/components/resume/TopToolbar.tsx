import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClickOutside } from '../../hooks/useClickOutside';
import { useAppDispatch, useAppSelector } from '../../store';
import { useListServerTemplatesQuery } from '../../store/api/resumeApi';
import { resetFileTabs, showToast, toggleTheme } from '../../store/slices/editorUiSlice';
import {
  redo,
  resetProjectToStarter,
  undo,
  updateResumeTitle,
} from '../../store/slices/resumeHistorySlice';
import type { ExportFormat } from '../../types/resume';
import { getTemplateMeta, resolveResumeDocumentKind } from '../../constants/templates';
import { calculateAtsAnalysis } from '../../utils/atsCalculator';
import { DEFAULT_ENTRY_FILE } from '../../utils/latexProject';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { UserAvatar } from '../common/UserAvatar';
import { DownloadMenu } from './DownloadMenu';
import { FroggieLogo } from './FroggieLogo';

const LazyAtsScorePopover = lazy(() =>
  import('./AtsScorePopover').then((m) => ({ default: m.AtsScorePopover })),
);

interface TopToolbarProps {
  onExport: (format: ExportFormat) => void;
  isExporting: boolean;
  onImportZip?: (file: File) => void;
  isImportingZip?: boolean;
}

export function TopToolbar({
  onExport,
  isExporting,
  onImportZip,
  isImportingZip = false,
}: TopToolbarProps) {
  const dispatch = useAppDispatch();
  const { autosaveState, lastSavedAt, theme } = useAppSelector((state) => state.editorUi);
  const user = useAppSelector((state) => state.auth.user);
  const { present, past, future, latexSource, latexDiagnostic } = useAppSelector(
    (state) => state.resumeHistory,
  );
  const { data: serverTemplates = [] } = useListServerTemplatesQuery();

  const [atsOpen, setAtsOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [relativeSavedText, setRelativeSavedText] = useState('Saved 2s ago');

  const atsRef = useRef<HTMLDivElement>(null);
  const downloadRef = useRef<HTMLDivElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  useClickOutside(atsRef, atsOpen, () => setAtsOpen(false));
  useClickOutside(downloadRef, downloadOpen, () => setDownloadOpen(false));

  const isResumeDoc = resolveResumeDocumentKind(present) === 'resume';
  const activeTemplateSupportsPhoto = useMemo(() => {
    const serverMatch = serverTemplates.find((t) => t.id === present.template);
    if (serverMatch?.supportsPhoto !== undefined) return serverMatch.supportsPhoto;
    return getTemplateMeta(present.template).supportsPhoto;
  }, [present.template, serverTemplates]);

  const atsAnalysis = useMemo(
    () =>
      calculateAtsAnalysis(present.data, {
        latexSource,
        templateId: present.template,
        supportsPhoto: activeTemplateSupportsPhoto,
        hasSyntaxError: Boolean(latexDiagnostic),
      }),
    [present.data, latexSource, present.template, activeTemplateSupportsPhoto, latexDiagnostic],
  );
  const fileCount = present.files?.length ?? 1;
  const entryFile = present.entryFile || DEFAULT_ENTRY_FILE;

  const handleResetProject = () => {
    dispatch(resetProjectToStarter());
    dispatch(resetFileTabs(entryFile));
    dispatch(
      showToast({
        message: 'Reset project files to starter template (Undo available)',
      }),
    );
  };

  useEffect(() => {
    const computeLabel = () => {
      if (autosaveState === 'saving') return 'Saving...';
      if (autosaveState === 'error') return 'Save failed';
      if (!lastSavedAt) return 'Saved';
      const diffSec = Math.max(
        0,
        Math.floor((Date.now() - new Date(lastSavedAt).getTime()) / 1000),
      );
      if (diffSec < 3) return 'Saved just now';
      if (diffSec < 60) return `Saved ${diffSec}s ago`;
      const mins = Math.floor(diffSec / 60);
      return `Saved ${mins}m ago`;
    };

    setRelativeSavedText(computeLabel());
    const interval = window.setInterval(() => {
      setRelativeSavedText(computeLabel());
    }, 5000);
    return () => window.clearInterval(interval);
  }, [autosaveState, lastSavedAt]);

  const badgeVariant =
    autosaveState === 'error' ? 'error' : autosaveState === 'saving' ? 'warning' : 'success';
  const badgeIcon =
    autosaveState === 'error' ? 'cloud_off' : autosaveState === 'saving' ? 'sync' : 'cloud_done';

  return (
    <>
      <div
        role="toolbar"
        aria-label="Resume editor controls"
        className="shrink-0 px-gutter-md lg:px-gutter-lg py-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-wrap xl:flex-nowrap items-center justify-between gap-gutter-sm"
      >
        {/* Left: Project Title + Autosave Status */}
        <div className="flex items-center gap-gutter-sm min-w-0">
          <div className="lg:hidden flex items-center gap-1.5 min-w-0 flex-1">
            <FroggieLogo compact className="mr-1.5" />
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={present.title}
                onChange={(e) => dispatch(updateResumeTitle(e.target.value))}
                aria-label="Resume project name"
                className="w-full rounded px-1.5 py-0.5 border border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant focus:border-light-primary dark:focus:border-dark-primary bg-transparent font-title text-title-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none truncate"
              />
              <div className="font-label text-label-sm text-light-primary dark:text-dark-primary tabular-nums px-1.5 truncate">
                {fileCount} files • {relativeSavedText}
                {isResumeDoc ? ` • ATS ${atsAnalysis.score}` : ''}
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                variant="icon"
                icon="undo"
                aria-label="Undo"
                title="Undo (Ctrl+Z)"
                disabled={past.length === 0}
                onClick={() => dispatch(undo())}
              />
              <Button
                variant="icon"
                icon="redo"
                aria-label="Redo"
                title="Redo (Ctrl+Y)"
                disabled={future.length === 0}
                onClick={() => dispatch(redo())}
              />
              <Button
                variant="icon"
                icon="restart_alt"
                aria-label="Reset Project"
                title="Reset project files to starter template"
                onClick={handleResetProject}
              />
              <Button
                variant="icon"
                icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
                aria-label="Toggle light and dark mode"
                onClick={() => dispatch(toggleTheme())}
              />
              {user ? (
                <Link
                  to="/settings"
                  title={`${user.name} (${user.email})`}
                  aria-label={`${user.name} account`}
                  className="ml-0.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                >
                  <UserAvatar user={user} size="sm" />
                </Link>
              ) : null}
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-gutter-xs min-w-0">
            <FroggieLogo compact className="mr-3" />
            <input
              type="text"
              value={present.title}
              onChange={(e) => dispatch(updateResumeTitle(e.target.value))}
              aria-label="Resume project name"
              className="w-44 xl:w-48 rounded px-gutter-sm py-gutter-xs border border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary bg-transparent font-title text-title-md text-light-on-surface dark:text-dark-on-surface focus:outline-none truncate"
            />
            <Badge variant={badgeVariant} icon={badgeIcon} role="status">
              <span className="tabular-nums whitespace-nowrap">{relativeSavedText}</span>
            </Badge>
          </div>
        </div>

        {/* Center (Desktop): Undo/Redo + 10-Template Gallery */}
        <div className="hidden lg:flex items-center gap-gutter-sm shrink-0">
          <div className="flex items-center gap-gutter-xs">
            <Button
              variant="icon"
              icon="undo"
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              disabled={past.length === 0}
              onClick={() => dispatch(undo())}
            />
            <Button
              variant="icon"
              icon="redo"
              aria-label="Redo"
              title="Redo (Ctrl+Y)"
              disabled={future.length === 0}
              onClick={() => dispatch(redo())}
            />
          </div>

          {onImportZip ? (
            <>
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                className="sr-only"
                aria-label="Import LaTeX .zip archive"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  e.target.value = '';
                  if (selected) onImportZip(selected);
                }}
              />
              <Button
                variant="outline"
                size="sm"
                icon="folder_zip"
                disabled={isImportingZip}
                onClick={() => zipInputRef.current?.click()}
                title="Import a LaTeX .zip archive (auto-detects resume.tex or cover-letter.tex)"
              >
                {isImportingZip ? 'Importing...' : 'Import .zip'}
              </Button>
            </>
          ) : null}

          <Button
            variant="outline"
            size="sm"
            icon="restart_alt"
            onClick={handleResetProject}
            title="Reset project files to starter template"
          >
            Reset Project
          </Button>
        </div>

        {/* Right (Desktop): Theme + ATS Score + Download */}
        <div className="hidden lg:flex items-center gap-gutter-sm shrink-0 ml-auto">
          <Button
            variant="icon"
            icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
            aria-label="Toggle light and dark mode"
            onClick={() => dispatch(toggleTheme())}
          />
          {isResumeDoc ? (
            <div ref={atsRef} className="relative">
              <button
                type="button"
                aria-expanded={atsOpen}
                title="Resume ATS parameters score (no JD required)"
                onClick={() => {
                  setAtsOpen((prev) => !prev);
                  setDownloadOpen(false);
                }}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change whitespace-nowrap"
              >
                <span
                  className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary"
                  aria-hidden="true"
                >
                  verified
                </span>
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  ATS {atsAnalysis.score}
                </span>
              </button>

              {atsOpen ? (
                <Suspense
                  fallback={
                    <div className="absolute right-0 mt-gutter-sm w-80 h-44 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg shadow-xl z-40 animate-pulse" />
                  }
                >
                  <LazyAtsScorePopover analysis={atsAnalysis} />
                </Suspense>
              ) : null}
            </div>
          ) : null}

          <div ref={downloadRef} className="relative">
            <Button
              variant="primary"
              icon="download"
              iconRight="expand_more"
              aria-expanded={downloadOpen}
              onClick={() => {
                setDownloadOpen((prev) => !prev);
                setAtsOpen(false);
              }}
            >
              Download
            </Button>

            {downloadOpen ? (
              <div className="absolute right-0 mt-gutter-sm z-40">
                <DownloadMenu
                  isExporting={isExporting}
                  onSelectFormat={(fmt) => {
                    setDownloadOpen(false);
                    onExport(fmt);
                  }}
                />
              </div>
            ) : null}
          </div>

          {user ? (
            <Link
              to="/settings"
              title={`${user.name} (${user.email})`}
              aria-label={`${user.name} account settings`}
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <UserAvatar user={user} size="sm" />
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );
}

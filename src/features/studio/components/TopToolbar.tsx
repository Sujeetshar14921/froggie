import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useListServerTemplatesQuery } from '@/features/templates/api/templatesApi';
import { resetFileTabs, showToast, toggleTheme } from '@/features/studio/store/editorUiSlice';
import {
  resetProjectToStarter,
  updateResumeTitle,
} from '@/features/studio/store/resumeHistorySlice';
import type { ExportFormat } from '@/features/studio/types/resume';
import { getTemplateMeta, resolveResumeDocumentKind } from '@/features/templates/constants/templates';
import { calculateAtsAnalysis } from '@/features/ats/utils/atsCalculator';
import { DEFAULT_ENTRY_FILE } from '@/features/studio/utils/latexProject';
import { Badge } from '@/shared/ui/Badge';
import { Button } from '@/shared/ui/Button';
import { UserAvatar } from '@/shared/ui/UserAvatar';
import { DownloadMenu } from './DownloadMenu';
import { FroggieLogo } from '@/shared/ui/FroggieLogo';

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
  const { present, latexSource, latexDiagnostic } = useAppSelector(
    (state) => state.resumeHistory,
  );
  const { data: serverTemplates = [] } = useListServerTemplatesQuery();

  const [atsOpen, setAtsOpen] = useState(false);
  const [mobileAtsOpen, setMobileAtsOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [relativeSavedText, setRelativeSavedText] = useState('Saved 2s ago');

  const atsRef = useRef<HTMLDivElement>(null);
  const mobileAtsRef = useRef<HTMLDivElement>(null);
  const downloadRef = useRef<HTMLDivElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  useClickOutside(atsRef, atsOpen, () => setAtsOpen(false));
  useClickOutside(mobileAtsRef, mobileAtsOpen, () => setMobileAtsOpen(false));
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
        className="shrink-0 px-gutter-md lg:px-gutter-lg py-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low"
      >
        {/* Mobile Header Bar */}
        <div className="flex lg:hidden w-full items-center gap-1.5 min-w-0">
          <FroggieLogo compact className="mr-1.5 shrink-0" />
          <div className="min-w-0 flex-1 text-center">
            <input
              type="text"
              value={present.title}
              onChange={(e) => dispatch(updateResumeTitle(e.target.value))}
              aria-label="Resume project name"
              className="w-full rounded px-1.5 py-0.5 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 hover:border-light-outline dark:hover:border-dark-outline focus:border-light-primary dark:focus:border-dark-primary bg-light-surface-container-lowest/70 dark:bg-dark-surface-container/70 font-title text-title-sm text-center text-light-on-surface dark:text-dark-on-surface focus:outline-none truncate"
            />
            <div className="flex items-center justify-center gap-1.5 font-label text-label-sm text-light-primary dark:text-dark-primary tabular-nums px-1.5 truncate">
              <span className="truncate">
                {fileCount} files • {relativeSavedText}
              </span>
              {isResumeDoc ? (
                <div ref={mobileAtsRef} className="relative inline-flex shrink-0">
                  <button
                    type="button"
                    aria-expanded={mobileAtsOpen}
                    onClick={() => setMobileAtsOpen((prev) => !prev)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border border-light-primary/35 dark:border-dark-primary/35 bg-light-primary/10 dark:bg-dark-primary/15 text-[11px] font-semibold"
                  >
                    <span>ATS {atsAnalysis.score}</span>
                  </button>
                  {mobileAtsOpen ? (
                    <Suspense
                      fallback={
                        <div className="fixed left-3 right-3 top-[68px] h-44 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg shadow-xl z-40 animate-pulse" />
                      }
                    >
                      <LazyAtsScorePopover analysis={atsAnalysis} />
                    </Suspense>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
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

        {/* Desktop Header Bar */}
        <div className="hidden lg:flex w-full items-center gap-gutter-sm">
          {/* Left: Logo + Autosave + Import/Reset */}
          <div className="flex-1 min-w-0 flex items-center gap-gutter-sm">
            <FroggieLogo compact className="mr-1 shrink-0" />
            <Badge variant={badgeVariant} icon={badgeIcon} role="status">
              <span className="tabular-nums whitespace-nowrap">{relativeSavedText}</span>
            </Badge>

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
                  title="Import a LaTeX .zip archive (prefers main.tex or auto-detects entry .tex)"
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

          {/* Center: Centered Project Title Input */}
          <div className="shrink-0 flex items-center justify-center">
            <input
              type="text"
              value={present.title}
              onChange={(e) => dispatch(updateResumeTitle(e.target.value))}
              aria-label="Resume project name"
              className="w-48 xl:w-60 rounded px-gutter-sm py-gutter-xs border border-light-outline-variant/60 dark:border-dark-outline-variant/60 hover:border-light-outline dark:hover:border-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary bg-light-surface-container-lowest/70 dark:bg-dark-surface-container/70 font-title text-title-md text-center text-light-on-surface dark:text-dark-on-surface focus:outline-none truncate"
            />
          </div>

          {/* Right: Theme + ATS Score + Download + Avatar */}
          <div className="flex-1 min-w-0 flex items-center justify-end gap-gutter-sm">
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
      </div>
    </>
  );
}

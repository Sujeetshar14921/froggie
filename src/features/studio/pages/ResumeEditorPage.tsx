import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { subscribePageCommands, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import { useKeyboardShortcuts } from '@/shared/hooks/useKeyboardShortcuts';
import { consumePendingExportRedirect } from '@/shared/api/apiClient';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useExportResumeMutation, useGetResumeQuery, useImportLatexZipMutation, useLazyCompileLatexQuery, useSaveResumeMutation } from '@/features/studio/api/studioApi';
import { useListServerTemplatesQuery } from '@/features/templates/api/templatesApi';
import {
  openGuestModal,
  resetFileTabs,
  setActiveFilePath,
  setAutosaveState,
  setFolderExpanded,
  setMobileTab,
  setOpenFilePaths,
  setRefreshingPreview,
  showToast,
  syncOpenTabsWithProject,
} from '@/features/studio/store/editorUiSlice';
import {
  createProjectFile,
  createProjectFolder,
  hydrateResume,
  loadImportedZipProject,
  redo,
  setCompileResult,
  undo,
  upsertProjectImages,
} from '@/features/studio/store/resumeHistorySlice';
import type { ExportFormat } from '@/features/studio/types/resume';
import { getTemplateMeta, resolveResumeDocumentKind } from '@/features/templates/constants/templates';
import { calculateAtsAnalysis } from '@/features/ats/utils/atsCalculator';
import { cn } from '@/shared/utils/cn';
import { encodeUploadedImageFile, sanitizeImageAssetFileName } from '@/features/studio/utils/imageUpload';
import { parseLatexToResumeDocument } from '@/features/studio/utils/latexGenerator';
import {
  DEFAULT_ENTRY_FILE,
  isAvatarImagePath,
  normalizeProjectPath,
} from '@/features/studio/utils/latexProject';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Button } from '@/shared/ui/Button';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import {
  MIN_LOADING_DURATION_MS,
  useMinimumLoading,
  WorkspaceSkeleton,
} from '@/shared/ui/LoadingOverlay';
import { DownloadMenu } from '@/features/studio/components/DownloadMenu';
import { LatexEditorPanel } from '@/features/studio/components/LatexEditorPanel';
import { PreviewPane } from '@/features/studio/components/PreviewPane';
import { ProjectSidebar } from '@/features/studio/components/ProjectSidebar';
import { SplitDivider } from '@/features/studio/components/SplitDivider';
import { TopToolbar } from '@/features/studio/components/TopToolbar';

const LazyGuestAuthModal = lazy(() =>
  import('@/features/studio/components/GuestAuthModal').then((m) => ({
    default: m.GuestAuthModal,
  })),
);

function computeDocSyncDigest(doc: {
  id: string;
  title: string;
  template: string;
  entryFile?: string;
  folders?: string[];
  files?: Array<{ path: string; content: string }>;
  sectionOrder: string[];
  sectionLabels: Record<string, string>;
  data: unknown;
}): string {
  return JSON.stringify({
    id: doc.id,
    title: doc.title,
    template: doc.template,
    entryFile: doc.entryFile ?? DEFAULT_ENTRY_FILE,
    folders: doc.folders ?? [],
    files: doc.files ?? [],
    sectionOrder: doc.sectionOrder,
    sectionLabels: doc.sectionLabels,
    data: doc.data,
  });
}

export function ResumeEditorPage() {
  const dispatch = useAppDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const { id: routeResumeId } = useParams<{ id?: string }>();

  const { activeFilePath, openFilePaths, mobileTab, guestModalOpen, isRefreshingPreview } =
    useAppSelector((state) => state.editorUi);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { present, latexSource, compiledLatexSource, needsAutoCompile, latexDiagnostic } =
    useAppSelector((state) => state.resumeHistory);

  const explicitRequestedId = searchParams.get('id') || routeResumeId || '';
  const requestedResumeId =
    explicitRequestedId || present.id || DEFAULT_RESUME_ID;
  const { data: cachedResume, isLoading, isError, refetch } = useGetResumeQuery(requestedResumeId);
  const { data: serverTemplates = [] } = useListServerTemplatesQuery();
  const [saveResume] = useSaveResumeMutation();
  const [importLatexZip, { isLoading: isImportingZip }] = useImportLatexZipMutation();
  const [exportResume, { isLoading: isExporting }] = useExportResumeMutation();
  const [triggerCompile] = useLazyCompileLatexQuery();
  const mobileZipInputRef = useRef<HTMLInputElement>(null);
  const mobileImagesInputRef = useRef<HTMLInputElement>(null);

  const [mobileDownloadOpen, setMobileDownloadOpen] = useState(false);
  const [mobileFilesOpen, setMobileFilesOpen] = useState(false);
  const [mobileAddKind, setMobileAddKind] = useState<'file' | 'folder' | null>(null);
  const [mobileAddName, setMobileAddName] = useState('');
  const hasUncompiledChanges = latexSource !== compiledLatexSource;

  const workspaceRef = useRef<HTMLDivElement>(null);
  const mobileDownloadRef = useRef<HTMLDivElement>(null);
  const hydratedIdRef = useRef<string | null>(null);
  const lastSyncedDigestRef = useRef<string>(computeDocSyncDigest(present));
  const pendingFileParamRef = useRef<string | null>(searchParams.get('file'));
  const handledPendingExportRef = useRef<boolean>(false);
  const saveDebounceRef = useRef<number | undefined>(undefined);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      dispatch(setRefreshingPreview(false));
    };
  }, [dispatch]);

  useClickOutside(mobileDownloadRef, mobileDownloadOpen, () => setMobileDownloadOpen(false));

  const projectFiles = useMemo(() => present.files ?? [], [present.files]);
  const entryFile = present.entryFile || DEFAULT_ENTRY_FILE;
  const isResumeDoc = resolveResumeDocumentKind(present) === 'resume';

  const atsAnalysis = useMemo(
    () =>
      calculateAtsAnalysis(present.data, {
        latexSource,
        templateId: present.template,
        supportsPhoto:
          serverTemplates.find((t) => t.id === present.template)?.supportsPhoto ??
          getTemplateMeta(present.template).supportsPhoto,
        hasSyntaxError: Boolean(latexDiagnostic),
      }),
    [present.data, latexSource, present.template, serverTemplates, latexDiagnostic],
  );

  useEffect(() => {
    const matchesRequested =
      cachedResume?.id === requestedResumeId ||
      (!explicitRequestedId && requestedResumeId === DEFAULT_RESUME_ID);
    if (
      cachedResume &&
      matchesRequested &&
      hydratedIdRef.current !== cachedResume.id
    ) {
      hydratedIdRef.current = cachedResume.id;
      lastSyncedDigestRef.current = computeDocSyncDigest(cachedResume);
      dispatch(hydrateResume(cachedResume));

      const urlFile = pendingFileParamRef.current || searchParams.get('file');
      pendingFileParamRef.current = null;
      const filesList = cachedResume.files ?? [];
      const matchingUrlFile = urlFile
        ? filesList.find((f) => normalizeProjectPath(f.path) === normalizeProjectPath(urlFile))
        : undefined;
      const initialEntry = cachedResume.entryFile || DEFAULT_ENTRY_FILE;
      const initialActive = matchingUrlFile?.path || initialEntry;
      dispatch(resetFileTabs(initialEntry));
      for (const folder of cachedResume.folders ?? []) {
        dispatch(setFolderExpanded({ folder, expanded: true }));
      }
      if (normalizeProjectPath(initialActive) !== normalizeProjectPath(initialEntry)) {
        dispatch(setOpenFilePaths([initialEntry, initialActive]));
        dispatch(setActiveFilePath(initialActive));
      }
    }
  }, [cachedResume, requestedResumeId, dispatch, searchParams]);

  useEffect(() => {
    const urlId = searchParams.get('id');
    if (
      hydratedIdRef.current === null ||
      present.id !== hydratedIdRef.current ||
      (urlId && urlId !== hydratedIdRef.current)
    ) {
      return;
    }
    setSearchParams(
      (prev) => {
        if (
          prev.get('id') === present.id &&
          prev.get('file') === activeFilePath &&
          !prev.has('preview')
        ) {
          return prev;
        }
        const next = new URLSearchParams(prev);
        next.set('id', present.id);
        next.set('file', activeFilePath);
        next.delete('preview');
        return next;
      },
      { replace: true },
    );
  }, [present.id, activeFilePath, searchParams, setSearchParams]);

  // Ensure open tabs and activeFilePath stay synced cleanly after deletes/resets/splits
  useEffect(() => {
    if (projectFiles.length === 0) return;
    const validSet = new Set(projectFiles.map((f) => normalizeProjectPath(f.path)));
    const activeValid = validSet.has(normalizeProjectPath(activeFilePath));
    const tabsValid =
      openFilePaths.length > 0 &&
      openFilePaths.every((p) => validSet.has(normalizeProjectPath(p)));
    if (!activeValid || !tabsValid) {
      dispatch(
        syncOpenTabsWithProject({
          filePaths: projectFiles.map((f) => f.path),
          entryFile,
        }),
      );
    }
  }, [projectFiles, openFilePaths, activeFilePath, entryFile, dispatch]);

  // Persist project files + compiled state via RTK Query mutation
  useEffect(() => {
    if (present.id !== (cachedResume?.id ?? requestedResumeId)) return;
    const nextDigest = computeDocSyncDigest(present);
    if (nextDigest === lastSyncedDigestRef.current) {
      return;
    }

    dispatch(setAutosaveState('saving'));
    window.clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = window.setTimeout(async () => {
      try {
        const saved = await saveResume(present).unwrap();
        lastSyncedDigestRef.current = computeDocSyncDigest(saved);
        dispatch(setAutosaveState('saved'));
      } catch (err) {
        dispatch(setAutosaveState('error'));
        dispatch(
          showToast({
            message: err instanceof Error ? err.message : 'Autosave failed.',
            variant: 'error',
          }),
        );
      }
    }, 380);

    return () => window.clearTimeout(saveDebounceRef.current);
  }, [present, cachedResume?.id, requestedResumeId, saveResume, dispatch]);

  useEffect(() => {
    document.title = 'Resume Builder — Froggie AI Smart Studio';
  }, []);

  const handleCompileLatex = useCallback(
    async (options?: { silent?: boolean }) => {
      if (isRefreshingPreview) return;
      const filesSnapshot = JSON.parse(JSON.stringify(projectFiles)) as typeof projectFiles;
      const sourceSnapshot = latexSource;
      const entrySnapshot = entryFile;
      const docIdSnapshot = present.id;
      dispatch(setRefreshingPreview(true));
      const startedAt = Date.now();
      let toastPayload: { message: string; variant: 'success' | 'error' } | null = null;
      try {
        const result = await triggerCompile({
          source: sourceSnapshot,
          files: filesSnapshot,
          template: present.template,
          entryFile: entrySnapshot,
          returnPdf: true,
        }).unwrap();
        dispatch(
          setCompileResult({
            diagnostic: result.diagnostic,
            durationMs: result.durationMs,
            compiledAt: result.compiledAt,
            pdfBase64: result.pdfBase64 ?? null,
            engine: result.engine,
            log: result.log,
            filesSnapshot,
            docId: docIdSnapshot,
          }),
        );
        if (!options?.silent || !result.success) {
          toastPayload = {
            message: result.success
              ? `Compiled ${entrySnapshot} in ${(result.durationMs / 1000).toFixed(1)}s`
              : result.diagnostic?.title ?? 'Compile error',
            variant: result.success ? 'success' : 'error',
          };
        }
      } catch (err) {
        toastPayload = {
          message: err instanceof Error ? err.message : 'LaTeX compile failed.',
          variant: 'error',
        };
      } finally {
        const remaining = options?.silent ? 0 : MIN_LOADING_DURATION_MS - (Date.now() - startedAt);
        if (remaining > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remaining));
        }
        dispatch(setRefreshingPreview(false));
        if (isMountedRef.current && toastPayload) {
          dispatch(showToast(toastPayload));
        }
      }
    },
    [
      dispatch,
      entryFile,
      isRefreshingPreview,
      latexSource,
      present.id,
      present.template,
      projectFiles,
      triggerCompile,
    ],
  );

  useEffect(() => {
    if (!needsAutoCompile || isRefreshingPreview) return;
    const preHydratedMatch = Boolean(explicitRequestedId && present.id === explicitRequestedId);
    if (isLoading && !preHydratedMatch) return;
    if (explicitRequestedId && present.id !== explicitRequestedId) return;
    if (
      cachedResume &&
      (cachedResume.id === requestedResumeId || (!explicitRequestedId && requestedResumeId === DEFAULT_RESUME_ID)) &&
      hydratedIdRef.current !== cachedResume.id
    ) {
      return;
    }
    void handleCompileLatex({ silent: true });
  }, [
    needsAutoCompile,
    isLoading,
    isRefreshingPreview,
    explicitRequestedId,
    present.id,
    cachedResume,
    requestedResumeId,
    handleCompileLatex,
  ]);

  useEffect(() => {
    const onCompileRequest = () => {
      void handleCompileLatex();
    };
    window.addEventListener('froggie:compile-latex', onCompileRequest);
    return () => window.removeEventListener('froggie:compile-latex', onCompileRequest);
  }, [handleCompileLatex]);

  const studioCmdRef = useRef<(cmd: Extract<FroggiePageCommand, { scope: 'studio' }>) => void>(() => { });
  studioCmdRef.current = (cmd) => {
    if (cmd.action === 'compile') {
      void handleCompileLatex();
    } else if (cmd.action === 'open_file') {
      const q = normalizeProjectPath(cmd.query).toLowerCase();
      const qStem = q.replace(/\.[^.]+$/, '').replace(/[\s_-]+/g, '');
      const target =
        projectFiles.find((f) => f.path.toLowerCase() === q) ??
        projectFiles.find((f) => f.path.toLowerCase().endsWith(`/${q}`)) ??
        projectFiles.find((f) => f.path.toLowerCase().includes(q)) ??
        projectFiles.find((f) => {
          const base = f.path.split('/').pop()?.toLowerCase() ?? '';
          return base.replace(/\.[^.]+$/, '').replace(/[\s_-]+/g, '') === qStem;
        });
      if (target) {
        const slash = target.path.lastIndexOf('/');
        if (slash > 0) {
          dispatch(setFolderExpanded({ folder: target.path.slice(0, slash), expanded: true }));
        }
        dispatch(setActiveFilePath(target.path));
        dispatch(setMobileTab('edit'));
        dispatch(showToast({ message: `Opened ${target.path}`, variant: 'success' }));
      }
    } else if (cmd.action === 'open_folder') {
      const q = normalizeProjectPath(cmd.query).toLowerCase();
      const knownFolders = new Set<string>(present.folders ?? []);
      for (const f of projectFiles) {
        const slash = f.path.lastIndexOf('/');
        if (slash > 0) knownFolders.add(f.path.slice(0, slash));
      }
      const folderMatch =
        Array.from(knownFolders).find((fd) => fd.toLowerCase() === q) ??
        Array.from(knownFolders).find((fd) => fd.toLowerCase().endsWith(`/${q}`)) ??
        Array.from(knownFolders).find((fd) => fd.toLowerCase().includes(q));
      if (folderMatch) {
        dispatch(setFolderExpanded({ folder: folderMatch, expanded: true }));
        dispatch(setMobileTab('edit'));
        dispatch(showToast({ message: `Opened folder ${folderMatch}/`, variant: 'success' }));
      }
    }
  };

  const studioExportCmdRef = useRef<(cmd: Extract<FroggiePageCommand, { scope: 'studio' }>) => void>(() => { });
  studioExportCmdRef.current = (cmd) => {
    if (cmd.action === 'export') {
      handleExportRequest(cmd.format);
    }
  };

  useEffect(() => {
    return subscribePageCommands('studio', (cmd) => {
      studioCmdRef.current(cmd);
      studioExportCmdRef.current(cmd);
    });
  }, []);

  const compileParamRef = useRef(false);
  useEffect(() => {
    if (searchParams.get('compile') === '1' && !isLoading && !compileParamRef.current) {
      compileParamRef.current = true;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('compile');
          return next;
        },
        { replace: true },
      );
      void handleCompileLatex();
    }
  }, [searchParams, setSearchParams, isLoading, handleCompileLatex]);

  useKeyboardShortcuts({
    isLatexMode: true,
    onUndo: () => dispatch(undo()),
    onRedo: () => dispatch(redo()),
    onCompileLatex: () => void handleCompileLatex(),
  });

  const executeExport = useCallback(
    async (format: ExportFormat) => {
      try {
        const baseDoc = parseLatexToResumeDocument(compiledLatexSource, present);
        const result = await exportResume({
          format,
          doc: baseDoc,
          latexSource,
        }).unwrap();
        dispatch(showToast({ message: `Downloaded ${result.filename}`, variant: 'success' }));
      } catch (err) {
        const message =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : `Unable to export ${format}.`;
        dispatch(showToast({ message, variant: 'error' }));
      }
    },
    [
      compiledLatexSource,
      dispatch,
      exportResume,
      latexSource,
      present,
    ],
  );

  const handleExportRequest = useCallback(
    (format: ExportFormat) => {
      if (!isAuthenticated) {
        dispatch(openGuestModal(format));
        return;
      }
      void executeExport(format);
    },
    [dispatch, executeExport, isAuthenticated],
  );

  const handleImportZip = useCallback(
    async (file: File) => {
      try {
        const importedDoc = await importLatexZip(file).unwrap();
        const entryPath = importedDoc.entryFile || DEFAULT_ENTRY_FILE;
        const kind = resolveResumeDocumentKind(importedDoc);
        const kindLabel =
          kind === 'cover-letter'
            ? 'Cover Letter'
            : kind === 'certificate'
              ? 'Certificate'
              : 'Resume';

        hydratedIdRef.current = importedDoc.id;
        lastSyncedDigestRef.current = computeDocSyncDigest(importedDoc);
        dispatch(loadImportedZipProject(importedDoc));
        dispatch(resetFileTabs(entryPath));
        for (const folder of importedDoc.folders ?? []) {
          dispatch(setFolderExpanded({ folder, expanded: true }));
        }
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set('id', importedDoc.id);
            next.set('file', entryPath);
            next.delete('preview');
            return next;
          },
          { replace: true },
        );
        dispatch(
          showToast({
            message: `Imported ${kindLabel} project (${entryPath})`,
            variant: 'success',
          }),
        );
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Unable to import LaTeX .zip archive.';
        dispatch(showToast({ message: msg, variant: 'error' }));
      }
    },
    [dispatch, importLatexZip, setSearchParams],
  );

  const handleMobileImagesUpload = useCallback(
    async (fileList: File[]) => {
      if (fileList.length === 0) return;
      const uploadedItems: Array<{ path: string; content: string }> = [];
      for (const file of fileList) {
        if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
          continue;
        }
        try {
          const destPath = `assets/${sanitizeImageAssetFileName(file.name)}`;
          const content = await encodeUploadedImageFile(file, {
            isAvatar: isAvatarImagePath(destPath),
          });
          uploadedItems.push({ path: destPath, content });
        } catch {
          // Skip invalid files cleanly
        }
      }
      if (uploadedItems.length === 0) {
        dispatch(
          showToast({
            message: 'Please select valid PNG, JPG, WebP, or GIF images.',
            variant: 'error',
          }),
        );
        return;
      }
      dispatch(upsertProjectImages(uploadedItems));
      dispatch(setFolderExpanded({ folder: 'assets', expanded: true }));
      const firstManual = uploadedItems.find((it) => !isAvatarImagePath(it.path)) ?? uploadedItems[0];
      dispatch(setActiveFilePath(firstManual.path));
      dispatch(
        showToast({
          message: `Uploaded ${uploadedItems.length} image${uploadedItems.length === 1 ? '' : 's'} into assets/`,
          variant: 'success',
        }),
      );
    },
    [dispatch],
  );

  useEffect(() => {
    if (!isAuthenticated || handledPendingExportRef.current || isLoading) {
      return;
    }
    const urlPending = searchParams.get('pendingExport');
    const storedPending = consumePendingExportRedirect();
    const rawFormat = urlPending || storedPending?.format;
    if (
      rawFormat === 'PDF' ||
      rawFormat === 'DOCX' ||
      rawFormat === 'TEX' ||
      rawFormat === 'ZIP'
    ) {
      handledPendingExportRef.current = true;
      if (urlPending) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('pendingExport');
            return next;
          },
          { replace: true },
        );
      }
      void executeExport(rawFormat);
    }
  }, [executeExport, isAuthenticated, isLoading, searchParams, setSearchParams]);

  const submitMobileAdd = () => {
    const clean = normalizeProjectPath(mobileAddName);
    if (!clean) {
      setMobileAddKind(null);
      return;
    }
    if (mobileAddKind === 'file') {
      const finalPath = /\.(tex|cls|sty|bib)$/i.test(clean)
        ? clean
        : `${clean}.tex`;
      dispatch(createProjectFile({ path: finalPath, includeInMain: true }));
      dispatch(setActiveFilePath(finalPath));
      dispatch(showToast({ message: `Created ${finalPath}` }));
    } else if (mobileAddKind === 'folder') {
      dispatch(createProjectFolder(clean));
      dispatch(showToast({ message: `Created folder ${clean}/` }));
    }
    setMobileAddKind(null);
    setMobileAddName('');
  };

  const showWorkspaceLoader = useMinimumLoading(
    isLoading && hydratedIdRef.current !== requestedResumeId,
    MIN_LOADING_DURATION_MS,
  );

  if (showWorkspaceLoader) {
    return (
      <WorkspaceShell
        activeResumeId={requestedResumeId}
        fullBleed
        hideNavbar
      >
        <WorkspaceSkeleton />
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      activeResumeId={present.id || requestedResumeId}
      fullBleed
      hideNavbar
    >
      {isError ? (
        <div className="p-gutter-md bg-light-surface dark:bg-dark-surface">
          <AlertBanner
            variant="error"
            icon="error"
            title="Failed to load cached project"
            description="Using starter LaTeX project. Retry loading your saved draft."
            action={
              <Button variant="danger" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
            }
          />
        </div>
      ) : null}

      <ErrorBoundary variant="page" title="LaTeX workspace error">
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden pb-20 lg:pb-0">
          <TopToolbar
            onExport={handleExportRequest}
            isExporting={isExporting}
            onImportZip={(file) => void handleImportZip(file)}
            isImportingZip={isImportingZip}
          />

          {/* Mobile Code / Preview Segmented Tabs */}
          <div className="lg:hidden shrink-0 px-gutter-md py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div
              role="tablist"
              aria-label="Mobile LaTeX view"
              className="grid grid-cols-2 p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
            >
              <button
                role="tab"
                aria-selected={mobileTab === 'edit'}
                type="button"
                onClick={() => dispatch(setMobileTab('edit'))}
                className={cn(
                  'inline-flex items-center justify-center gap-gutter-xs py-gutter-xs rounded transition-colors duration-state-change',
                  mobileTab === 'edit'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                )}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  code
                </span>
                <span className="font-label text-label-lg">LaTeX Files</span>
              </button>
              <button
                role="tab"
                aria-selected={mobileTab === 'preview'}
                type="button"
                onClick={() => dispatch(setMobileTab('preview'))}
                className={cn(
                  'inline-flex items-center justify-center gap-gutter-xs py-gutter-xs rounded transition-colors duration-state-change',
                  mobileTab === 'preview'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                )}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  visibility
                </span>
                <span className="font-label text-label-lg">A4 Preview</span>
              </button>
            </div>
          </div>

          <main
            ref={workspaceRef}
            className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-light-surface dark:bg-dark-surface"
          >
            {/* Project File & Folder Tree Sidebar (Desktop + Mobile Slide Drawer) */}
            <ProjectSidebar
              mobileOpen={mobileFilesOpen}
              onCloseMobile={() => setMobileFilesOpen(false)}
            />

            {/* LaTeX Source Editor Pane */}
            <section
              className={cn(
                'flex-1 min-w-0 min-h-0 flex-col bg-light-surface dark:bg-dark-surface relative overscroll-contain',
                mobileTab === 'edit' ? 'flex overflow-y-auto lg:overflow-hidden' : 'hidden lg:flex lg:overflow-hidden',
              )}
            >
              {/* Mobile Quick File Switcher + Drawer Trigger + Add File/Folder + Image/ZIP */}
              <div className="lg:hidden px-gutter-md pt-gutter-sm flex flex-col gap-gutter-xs">
                <div className="flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setMobileFilesOpen(true)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-light-primary/60 dark:border-dark-primary/60 bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-label text-label-sm font-medium"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      folder_open
                    </span>
                    <span>Files ({projectFiles.length})</span>
                  </button>

                  {projectFiles.map((file) => {
                    const isSelected =
                      normalizeProjectPath(file.path) === normalizeProjectPath(activeFilePath);
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => dispatch(setActiveFilePath(file.path))}
                        className={cn(
                          'shrink-0 px-gutter-md py-gutter-xs rounded-full font-mono text-[11px] transition-colors duration-state-change',
                          isSelected
                            ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-semibold'
                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface',
                        )}
                      >
                        {file.path}
                      </button>
                    );
                  })}

                  {mobileAddKind ? (
                    <div className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-light-primary bg-light-surface-container-lowest dark:bg-dark-surface-container">
                      <span
                        className="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary"
                        aria-hidden="true"
                      >
                        {mobileAddKind === 'folder' ? 'folder' : 'description'}
                      </span>
                      <input
                        type="text"
                        autoFocus
                        aria-label={mobileAddKind === 'file' ? 'New file name' : 'New folder name'}
                        placeholder={mobileAddKind === 'file' ? 'sections/awards.tex' : 'chapters'}
                        value={mobileAddName}
                        onChange={(e) => setMobileAddName(e.target.value)}
                        onBlur={submitMobileAdd}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            submitMobileAdd();
                          } else if (e.key === 'Escape') {
                            setMobileAddKind(null);
                            setMobileAddName('');
                          }
                        }}
                        className="w-32 bg-transparent font-mono text-[11px] focus:outline-none"
                      />
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setMobileAddKind('file')}
                    className="shrink-0 inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full border border-dashed border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                      note_add
                    </span>
                    <span>File</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileAddKind('folder')}
                    className="shrink-0 inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full border border-dashed border-light-outline text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                      create_new_folder
                    </span>
                    <span>Folder</span>
                  </button>
                </div>

                <div className="flex items-center justify-end gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => mobileImagesInputRef.current?.click()}
                    className="shrink-0 inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full border border-dashed border-light-outline text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span>Images</span>
                  </button>

                  <input
                    ref={mobileImagesInputRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    aria-label="Upload images"
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      e.target.value = '';
                      void handleMobileImagesUpload(files);
                    }}
                  />

                  <input
                    ref={mobileZipInputRef}
                    type="file"
                    accept=".zip,application/zip,application/x-zip-compressed"
                    className="sr-only"
                    aria-label="Import LaTeX .zip archive"
                    onChange={(e) => {
                      const selected = e.target.files?.[0];
                      e.target.value = '';
                      if (selected) void handleImportZip(selected);
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    icon="folder_zip"
                    disabled={isImportingZip}
                    onClick={() => mobileZipInputRef.current?.click()}
                  >
                    {isImportingZip ? 'Importing...' : 'Import .zip'}
                  </Button>
                </div>
              </div>

              <ErrorBoundary
                title="LaTeX editor error"
                description="Unable to render the code editor for this file."
                resetKeys={[activeFilePath]}
                onReset={() => dispatch(setActiveFilePath(entryFile))}
              >
                <LatexEditorPanel />
              </ErrorBoundary>

              {/* Mobile ATS Quick Tip Card */}
              {isResumeDoc ? (
                <section className="lg:hidden mx-gutter-md mb-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex items-start gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary shrink-0"
                    aria-hidden="true"
                  >
                    verified
                  </span>
                  <div>
                    <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      ATS Readiness: {atsAnalysis.score} / 100
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {atsAnalysis.topTip}
                    </p>
                  </div>
                </section>
              ) : null}
            </section>

            {/* Desktop Split Divider */}
            <SplitDivider workspaceRef={workspaceRef} />

            {/* Live Multi-Page A4 Preview Pane */}
            <PreviewPane
              onCompile={() => void handleCompileLatex()}
              className={mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'}
            />
          </main>

          {/* Mobile Sticky Bottom Download Bar */}
          <div
            ref={mobileDownloadRef}
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 p-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-sm"
          >
            {mobileDownloadOpen ? (
              <div className="mb-gutter-xs flex justify-center">
                <DownloadMenu
                  isExporting={isExporting}
                  className="w-full"
                  onSelectFormat={(format) => {
                    setMobileDownloadOpen(false);
                    handleExportRequest(format);
                  }}
                />
              </div>
            ) : null}

            <div className="flex items-center gap-2 w-full">
              <Button
                variant="outline"
                icon="sync"
                disabled={isRefreshingPreview}
                onClick={() => void handleCompileLatex()}
                className="flex-1 py-2.5 relative"
              >
                <span>{isRefreshingPreview ? 'Compiling...' : 'Compile'}</span>
                {hasUncompiledChanges && !isRefreshingPreview ? (
                  <span
                    aria-label="Uncompiled changes"
                    className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                  />
                ) : null}
              </Button>

              <Button
                variant="primary"
                icon="download"
                aria-expanded={mobileDownloadOpen}
                onClick={() => setMobileDownloadOpen((prev) => !prev)}
                className="flex-[1.35] py-2.5"
              >
                Download
              </Button>
            </div>
          </div>
        </div>
      </ErrorBoundary>

      {guestModalOpen ? (
        <Suspense fallback={null}>
          <LazyGuestAuthModal
            onCompletePendingExport={(format) => void executeExport(format)}
          />
        </Suspense>
      ) : null}
    </WorkspaceShell>
  );
}

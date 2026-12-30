import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { subscribePageCommands, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { DashboardGrowthPanel } from '@/features/dashboard/components/DashboardGrowthPanel';
import { DashboardHeader } from '@/features/dashboard/components/DashboardHeader';
import { DashboardProjectsTable } from '@/features/dashboard/components/DashboardProjectsTable';
import {
  DashboardProjectsToolbar,
  type DashboardFilterTab,
} from '@/features/dashboard/components/DashboardProjectsToolbar';
import { DeleteProjectModal } from '@/features/dashboard/components/DeleteProjectModal';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useCreateResumeMutation, useDeleteResumeMutation, useDuplicateResumeMutation, useExportResumeMutation, useImportLatexZipMutation, useListResumesQuery } from '@/features/studio/api/studioApi';
import { useGetGrowthAnalyticsQuery } from '@/features/dashboard/api/analyticsApi';
import { useListJobsQuery } from '@/features/jobs/api/jobsApi';
import { setIsEditingInputs, setSelectedResumeId } from '@/features/ats/store/atsSlice';
import { resetFileTabs, setFolderExpanded, showToast } from '@/features/studio/store/editorUiSlice';
import { loadImportedZipProject } from '@/features/studio/store/resumeHistorySlice';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { generateLatexFromResume } from '@/features/studio/utils/latexGenerator';
import {
  DEFAULT_ENTRY_FILE,
  resolveProjectSource,
} from '@/features/studio/utils/latexProject';

export function DashboardPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { user } = useAppSelector((state) => state.auth);
  const { present } = useAppSelector((state) => state.resumeHistory);

  const { data: savedResumes = [], isLoading } = useListResumesQuery();
  const { data: growthAnalytics, isLoading: isLoadingAnalytics } = useGetGrowthAnalyticsQuery();
  const { data: jobsData, isLoading: isLoadingJobs } = useListJobsQuery();
  const [createResume, { isLoading: isCreating }] = useCreateResumeMutation();
  const [importLatexZip, { isLoading: isImportingZip }] = useImportLatexZipMutation();
  const [duplicateResume] = useDuplicateResumeMutation();
  const [deleteResume] = useDeleteResumeMutation();
  const [exportResume] = useExportResumeMutation();

  const tabFromUrl = searchParams.get('tab');
  const initialTab: DashboardFilterTab =
    tabFromUrl === 'recent' || tabFromUrl === 'latex' ? tabFromUrl : 'all';

  const [sidebarTab, setSidebarTabState] = useState<DashboardFilterTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteTargetDoc, setDeleteTargetDoc] = useState<ResumeDocument | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  useEffect(() => {
    document.title = 'Workspace — Froggie AI Smart Studio';
  }, []);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'all' || param === 'recent' || param === 'latex') {
      setSidebarTabState(param);
    }
  }, [searchParams]);

  const setSidebarTab = (tab: DashboardFilterTab) => {
    setSidebarTabState(tab);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'all') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        return next;
      },
      { replace: true },
    );
  };

  const allResumes = savedResumes;

  const activeDoc = allResumes[0] ?? present;
  const latexResumesCount = useMemo(
    () => allResumes.filter((r) => (r.files?.length ?? 0) > 0).length,
    [allResumes],
  );

  const visibleResumes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...allResumes];
    if (sidebarTab === 'latex') {
      list = list.filter((r) => (r.files?.length ?? 0) > 0);
    } else if (sidebarTab === 'recent') {
      list = list
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 6);
    }
    if (q) {
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.data.personal.fullName.toLowerCase().includes(q) ||
          r.data.personal.headline.toLowerCase().includes(q),
      );
    }
    return list;
  }, [allResumes, sidebarTab, searchQuery]);

  const handleOpenEditor = (doc: ResumeDocument) => {
    const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
    navigate(`/resume?id=${encodeURIComponent(doc.id)}&file=${encodeURIComponent(entryFile)}`);
  };

  const handleCheckAts = (docId: string) => {
    dispatch(setSelectedResumeId(docId));
    dispatch(setIsEditingInputs(true));
    navigate('/ats');
  };

  const handleCreateNewBlank = async () => {
    const firstName = (user?.name ?? 'Froggie').split(' ')[0] || 'Froggie';
    try {
      const created = await createResume({
        title: `${firstName}_Document_${allResumes.length + 1}`,
        template: 'blank',
        documentKind: 'document',
      }).unwrap();
      dispatch(showToast({ message: `Created blank main.tex project "${created.title}"`, variant: 'success' }));
      navigate(
        `/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || DEFAULT_ENTRY_FILE)}`,
      );
    } catch {
      dispatch(showToast({ message: 'Unable to create blank LaTeX document.', variant: 'error' }));
    }
  };

  const handleImportZip = async (file: File) => {
    try {
      const imported = await importLatexZip(file).unwrap();
      const entryFile = imported.entryFile || DEFAULT_ENTRY_FILE;
      const kindLabel =
        imported.documentKind === 'cover-letter'
          ? 'Cover Letter'
          : imported.documentKind === 'certificate'
            ? 'Certificate'
            : 'Resume';
      dispatch(loadImportedZipProject(imported));
      dispatch(resetFileTabs(entryFile));
      for (const folder of imported.folders ?? []) {
        dispatch(setFolderExpanded({ folder, expanded: true }));
      }
      dispatch(
        showToast({
          message: `Imported ${kindLabel} project (${entryFile})`,
          variant: 'success',
        }),
      );
      navigate(
        `/resume?id=${encodeURIComponent(imported.id)}&file=${encodeURIComponent(entryFile)}`,
      );
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to import LaTeX .zip archive.';
      dispatch(showToast({ message: msg, variant: 'error' }));
    }
  };

  const handleDuplicate = async (doc: ResumeDocument) => {
    try {
      const copy = await duplicateResume(doc.id).unwrap();
      dispatch(showToast({ message: `Duplicated as "${copy.title}"`, variant: 'success' }));
    } catch {
      dispatch(showToast({ message: 'Unable to duplicate resume.', variant: 'error' }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetDoc) return;
    setIsDeletingDoc(true);
    try {
      await deleteResume(deleteTargetDoc.id).unwrap();
      dispatch(showToast({ message: `Deleted "${deleteTargetDoc.title}"` }));
      setDeleteTargetDoc(null);
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to delete project.';
      dispatch(showToast({ message: msg, variant: 'warning' }));
    } finally {
      setIsDeletingDoc(false);
    }
  };

  const handleDownloadPdf = async (doc: ResumeDocument) => {
    try {
      const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
      const latex = doc.files?.length
        ? resolveProjectSource(doc.files, entryFile)
        : generateLatexFromResume(doc);
      const res = await exportResume({
        format: 'PDF',
        doc,
        latexSource: latex,
      }).unwrap();
      dispatch(showToast({ message: `Downloaded ${res.filename}`, variant: 'success' }));
    } catch {
      dispatch(showToast({ message: 'Unable to export PDF.', variant: 'error' }));
    }
  };

  const handleDownloadZip = async (doc: ResumeDocument) => {
    try {
      const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
      const latex = doc.files?.length
        ? resolveProjectSource(doc.files, entryFile)
        : generateLatexFromResume(doc);
      const res = await exportResume({
        format: 'ZIP',
        doc,
        latexSource: latex,
      }).unwrap();
      dispatch(showToast({ message: `Downloaded ${res.filename}`, variant: 'success' }));
    } catch {
      dispatch(showToast({ message: 'Unable to download LaTeX .zip archive.', variant: 'error' }));
    }
  };

  const dashboardCmdRef = useRef<(cmd: Extract<FroggiePageCommand, { scope: 'dashboard' }>) => void>(() => {});
  dashboardCmdRef.current = (cmd) => {
    const findDocByQuery = (query: string): ResumeDocument | undefined => {
      const q = query.trim().toLowerCase();
      if (!q) return allResumes[0];
      return (
        allResumes.find((r) => r.title.toLowerCase() === q) ??
        allResumes.find((r) => r.title.toLowerCase().includes(q)) ??
        allResumes[0]
      );
    };

    if (cmd.action === 'set_filter_tab') {
      setSidebarTab(cmd.tab);
    } else if (cmd.action === 'search') {
      setSearchQuery(cmd.query);
    } else if (cmd.action === 'create_blank') {
      void handleCreateNewBlank();
    } else if (cmd.action === 'open_resume') {
      const target = findDocByQuery(cmd.query);
      if (!target) return;
      if (cmd.target === 'ats') handleCheckAts(target.id);
      else handleOpenEditor(target);
    } else if (cmd.action === 'duplicate_resume') {
      const target = findDocByQuery(cmd.query);
      if (target) void handleDuplicate(target);
    } else if (cmd.action === 'download_pdf') {
      const target = findDocByQuery(cmd.query);
      if (target) void handleDownloadPdf(target);
    }
  };

  useEffect(() => {
    return subscribePageCommands('dashboard', (cmd) => dashboardCmdRef.current(cmd));
  }, []);

  return (
    <ErrorBoundary variant="page" title="Dashboard error">
      <WorkspaceShell activeResumeId={activeDoc.id || DEFAULT_RESUME_ID}>
        <main className="flex-1 min-w-0 w-full flex flex-col gap-gutter-md">
          <DashboardHeader
            user={user}
            totalResumes={allResumes.length}
            isCreating={isCreating}
            isImportingZip={isImportingZip}
            onCreateNew={() => void handleCreateNewBlank()}
            onImportZip={(file) => void handleImportZip(file)}
          />

          <DashboardGrowthPanel
            analytics={growthAnalytics}
            isLoading={isLoadingAnalytics}
            jobSummary={jobsData?.summary}
            isLoadingJobs={isLoadingJobs}
          />

          <DashboardProjectsToolbar
            activeTab={sidebarTab}
            onChangeTab={setSidebarTab}
            totalCount={allResumes.length}
            latexCount={latexResumesCount}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />

          <DashboardProjectsTable
            resumes={visibleResumes}
            isLoading={isLoading}
            hasAnySavedResumes={savedResumes.length > 0}
            searchQuery={searchQuery}
            isCreating={isCreating}
            isImportingZip={isImportingZip}
            onCreateNew={() => void handleCreateNewBlank()}
            onImportZip={(file) => void handleImportZip(file)}
            onOpenEditor={handleOpenEditor}
            onCheckAts={handleCheckAts}
            onDownloadPdf={(doc) => void handleDownloadPdf(doc)}
            onDownloadZip={(doc) => void handleDownloadZip(doc)}
            onDuplicate={(doc) => void handleDuplicate(doc)}
            onDelete={setDeleteTargetDoc}
          />
        </main>
      </WorkspaceShell>

      <DeleteProjectModal
        open={Boolean(deleteTargetDoc)}
        title={deleteTargetDoc?.title ?? ''}
        entryFile={deleteTargetDoc?.entryFile || DEFAULT_ENTRY_FILE}
        isDeleting={isDeletingDoc}
        onCancel={() => setDeleteTargetDoc(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </ErrorBoundary>
  );
}

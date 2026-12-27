import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { UserAvatar } from '../components/common/UserAvatar';
import { DashboardGrowthPanel } from '../components/dashboard/DashboardGrowthPanel';
import { DashboardResumeCard } from '../components/dashboard/DashboardResumeCard';
import { DeleteProjectModal } from '../components/dashboard/DeleteProjectModal';
import {
  type DashboardFilterTab,
  DashboardSidebar,
} from '../components/dashboard/DashboardSidebar';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useCreateCoverLetterDocMutation,
  useCreateResumeMutation,
  useDeleteResumeMutation,
  useDuplicateResumeMutation,
  useExportResumeMutation,
  useGetGrowthAnalyticsQuery,
  useImportLatexZipMutation,
  useListResumesQuery,
} from '../store/api/resumeApi';
import { setIsEditingInputs, setSelectedResumeId } from '../store/slices/atsSlice';
import { resetFileTabs, setFolderExpanded, showToast } from '../store/slices/editorUiSlice';
import {
  loadImportedZipProject,
  shouldDefaultToLatexMode,
} from '../store/slices/resumeHistorySlice';
import type { ResumeDocument } from '../types/resume';
import { generateLatexFromResume } from '../utils/latexGenerator';
import {
  buildBlankCustomCoverLetterLatex,
  DEFAULT_ENTRY_FILE,
  resolveProjectSource,
} from '../utils/latexProject';

export function DashboardPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { user } = useAppSelector((state) => state.auth);
  const { present } = useAppSelector((state) => state.resumeHistory);

  const { data: savedResumes = [], isLoading } = useListResumesQuery();
  const { data: growthAnalytics, isLoading: isLoadingAnalytics } = useGetGrowthAnalyticsQuery();
  const [createResume, { isLoading: isCreating }] = useCreateResumeMutation();
  const [createCoverLetterDoc] = useCreateCoverLetterDocMutation();
  const [importLatexZip, { isLoading: isImportingZip }] = useImportLatexZipMutation();
  const [duplicateResume] = useDuplicateResumeMutation();
  const [deleteResume] = useDeleteResumeMutation();
  const [exportResume] = useExportResumeMutation();
  const emptyStateZipRef = useRef<HTMLInputElement>(null);

  const tabFromUrl = searchParams.get('tab');
  const initialTab: DashboardFilterTab =
    tabFromUrl === 'recent' || tabFromUrl === 'latex' ? tabFromUrl : 'all';

  const [sidebarTab, setSidebarTabState] = useState<DashboardFilterTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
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

  const handleOpenEditor = (docId: string, entryFile = DEFAULT_ENTRY_FILE) => {
    navigate(`/resume?id=${encodeURIComponent(docId)}&file=${encodeURIComponent(entryFile)}`);
  };

  const handleCheckAts = (docId: string) => {
    dispatch(setSelectedResumeId(docId));
    dispatch(setIsEditingInputs(true));
    navigate('/ats');
  };

  const handleCreateNewBlank = async () => {
    const firstName = (user?.name ?? 'User').split(' ')[0] || 'Resume';
    try {
      const created = await createResume({
        title: `${firstName}_Resume_${allResumes.length + 1}`,
        template: 'classic',
      }).unwrap();
      dispatch(showToast({ message: `Created "${created.title}"`, variant: 'success' }));
      navigate(
        `/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || DEFAULT_ENTRY_FILE)}`,
      );
    } catch {
      dispatch(showToast({ message: 'Unable to create resume project.', variant: 'error' }));
    }
  };

  const handleCreateCustomResume = async () => {
    const firstName = (user?.name ?? 'Custom').split(' ')[0] || 'Custom';
    try {
      const created = await createResume({
        title: `${firstName}_Custom_LaTeX_${allResumes.length + 1}`,
        template: 'custom-latex',
      }).unwrap();
      dispatch(showToast({ message: `Created custom LaTeX project "${created.title}"`, variant: 'success' }));
      navigate(
        `/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || DEFAULT_ENTRY_FILE)}&preview=latex`,
      );
    } catch {
      dispatch(showToast({ message: 'Unable to create custom LaTeX resume.', variant: 'error' }));
    }
  };

  const handleCreateCustomCoverLetter = async () => {
    const firstName = (user?.name ?? 'Cover').split(' ')[0] || 'Cover';
    try {
      const created = await createCoverLetterDoc({
        title: `${firstName}_Cover_Letter_${allResumes.length + 1}`,
        template: 'custom-cover-letter',
        latexSource: buildBlankCustomCoverLetterLatex({
          fullName: user?.name,
          email: user?.email,
        }),
      }).unwrap();
      dispatch(showToast({ message: `Created custom cover letter "${created.title}"`, variant: 'success' }));
      navigate(
        `/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || 'cover-letter.tex')}&preview=latex`,
      );
    } catch {
      dispatch(showToast({ message: 'Unable to create custom cover letter.', variant: 'error' }));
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
        `/resume?id=${encodeURIComponent(imported.id)}&file=${encodeURIComponent(entryFile)}&preview=latex`,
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
        previewStyleMode:
          shouldDefaultToLatexMode(doc) || !doc.template || doc.template === 'classic'
            ? 'latex'
            : 'template',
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

  return (
    <ErrorBoundary variant="page" title="Dashboard error">
      <div className="flex-1 flex min-h-0 bg-light-surface dark:bg-dark-surface">
        {/* Left Froggie Workspace Sidebar */}
        <DashboardSidebar
          activeTab={sidebarTab}
          onSelectTab={setSidebarTab}
          totalResumes={allResumes.length}
          latexResumesCount={latexResumesCount}
          activeResumeId={activeDoc.id || DEFAULT_RESUME_ID}
          onCreateNew={() => void handleCreateNewBlank()}
          onCreateCustomResume={() => void handleCreateCustomResume()}
          onCreateCustomCoverLetter={() => void handleCreateCustomCoverLetter()}
          onImportZip={(file) => void handleImportZip(file)}
          isCreating={isCreating}
          isImportingZip={isImportingZip}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Main Project Dashboard Workspace */}
        <main className="flex-1 min-w-0 max-w-6xl w-full mx-auto px-gutter-md lg:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-3">
              <button
                type="button"
                aria-label="Open workspace sidebar"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden mt-1 px-2.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container inline-flex items-center gap-1.5 font-label text-label-md shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  dock_to_right
                </span>
                <span>Menu</span>
              </button>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                    {sidebarTab === 'recent'
                      ? 'Recent Resumes'
                      : sidebarTab === 'latex'
                        ? 'LaTeX Projects'
                        : 'All Resumes'}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
                    {visibleResumes.length}
                  </span>
                </div>
                <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-2 mt-0.5">
                  {user ? <UserAvatar user={user} size="xs" /> : null}
                  <span>
                    Welcome back, {user?.name ?? 'there'} — select any resume row below to open it in LaTeX Studio.
                  </span>
                </div>
              </div>
            </div>

            <div className="relative w-full sm:w-72">
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="text"
                aria-label="Search resumes"
                placeholder="Search resumes by title or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container pl-9 pr-3 py-2 font-body text-body-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </div>
          </header>

          {/* Resume ATS Growth, AI Interview Progress & 7-Day Streak */}
          <DashboardGrowthPanel
            analytics={growthAnalytics}
            isLoading={isLoadingAnalytics}
          />

          {/* Horizontal Project Rows Table */}
          <section
            aria-label="Your resume projects"
            className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low overflow-hidden shadow-sm"
          >
            <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_88px_auto] lg:grid-cols-[minmax(0,1fr)_140px_96px_auto] items-center gap-4 lg:gap-6 px-5 lg:px-6 py-3 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
              <div>Project</div>
              <div className="hidden lg:block">Files</div>
              <div>Modified</div>
              <div className="text-right">Actions</div>
            </div>

            {isLoading && savedResumes.length === 0 ? (
              <div className="p-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant">
                Loading your resume projects...
              </div>
            ) : visibleResumes.length === 0 ? (
              <div className="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <p>
                  {searchQuery.trim()
                    ? `No resumes match "${searchQuery}". Clear search or create a new resume.`
                    : 'No resumes in your cloud workspace yet. Create your first LaTeX resume to begin.'}
                </p>
                {!searchQuery.trim() && (
                  <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
                    <Button
                      variant="primary"
                      size="sm"
                      icon="add"
                      disabled={isCreating}
                      onClick={() => void handleCreateNewBlank()}
                    >
                      Create Your First Resume
                    </Button>
                    <input
                      ref={emptyStateZipRef}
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
                      onClick={() => emptyStateZipRef.current?.click()}
                    >
                      {isImportingZip ? 'Importing .zip...' : 'Import LaTeX .zip'}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div>
                {visibleResumes.map((doc) => (
                  <DashboardResumeCard
                    key={doc.id}
                    doc={doc}
                    canDelete={true}
                    onOpenEditor={() => handleOpenEditor(doc.id, doc.entryFile || DEFAULT_ENTRY_FILE)}
                    onCheckAts={() => handleCheckAts(doc.id)}
                    onDownloadPdf={() => void handleDownloadPdf(doc)}
                    onDownloadZip={() => void handleDownloadZip(doc)}
                    onDuplicate={() => void handleDuplicate(doc)}
                    onDelete={() => setDeleteTargetDoc(doc)}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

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

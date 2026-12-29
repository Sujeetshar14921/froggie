import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { TemplatesGallery } from '../components/templates/TemplatesGallery';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import { resolveTemplateDocumentKind } from '../constants/templates';
import { createDocumentFromServerTemplate } from '../services/templateService';
import {
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
} from '../utils/latexProject';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useCreateResumeFromServerTemplateMutation,
  useCreateResumeMutation,
  useListResumesQuery,
  useListServerTemplatesQuery,
  useSaveResumeMutation,
} from '../store/api/resumeApi';
import { resetFileTabs, setFolderExpanded, showToast } from '../store/slices/editorUiSlice';
import { loadFreshTemplateProject } from '../store/slices/resumeHistorySlice';
import type { DocumentKind, ServerTemplateItem } from '../types/resume';

export function TemplatesPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const requestedKindParam = searchParams.get('kind');
  const initialKind: DocumentKind =
    requestedKindParam === 'cover-letter' ? 'cover-letter' : 'resume';

  const user = useAppSelector((state) => state.auth.user);
  const present = useAppSelector((state) => state.resumeHistory.present);

  const { data: savedResumes = [] } = useListResumesQuery();
  const { data: serverTemplates = [], isLoading: isTemplatesLoading } =
    useListServerTemplatesQuery();
  const [createResume, { isLoading: isCreating }] = useCreateResumeMutation();
  const [createFromServerTemplate, { isLoading: isCreatingFromTemplate }] =
    useCreateResumeFromServerTemplateMutation();
  const [saveResume, { isLoading: isSaving }] = useSaveResumeMutation();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');

  useEffect(() => {
    document.title = 'Templates — Froggie AI Smart Studio';
  }, []);

  const allResumes = useMemo(
    () => (savedResumes.length > 0 ? savedResumes : [present]),
    [savedResumes, present],
  );
  const activeDoc = allResumes[0] ?? present;
  const latexResumesCount = useMemo(
    () => allResumes.filter((r) => (r.files?.length ?? 0) > 0).length,
    [allResumes],
  );

  const handleQuickNewBlank = async () => {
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

  const handleSelectTemplate = async (tpl: ServerTemplateItem) => {
    const tplKind = resolveTemplateDocumentKind(tpl);
    const defaultEntryForKind =
      tplKind === 'cover-letter' ? COVER_LETTER_ENTRY_FILE : DEFAULT_ENTRY_FILE;

    if (!user) {
      const guestId = DEFAULT_RESUME_ID;
      const guestTitle =
        customTitle.trim() ||
        tpl.name.replace(/\s+/g, '_');
      const guestDoc = createDocumentFromServerTemplate(tpl, {
        id: guestId,
        title: guestTitle,
      });
      dispatch(loadFreshTemplateProject({ template: tpl, title: guestTitle, id: guestId }));
      dispatch(resetFileTabs(guestDoc.entryFile || defaultEntryForKind));
      for (const folder of guestDoc.folders ?? []) {
        dispatch(setFolderExpanded({ folder, expanded: true }));
      }
      try {
        await saveResume(guestDoc).unwrap();
      } catch {
        // Fallback to in-memory Redux draft if storage write fails
      }
      const targetEntry = guestDoc.entryFile || tpl.entryFile?.trim() || defaultEntryForKind;
      dispatch(
        showToast({
          message: `Opened "${tpl.name}" (${tplKind === 'cover-letter' ? 'Cover Letter' : 'Resume'})`,
          variant: 'success',
        }),
      );
      navigate(
        `/resume?id=${encodeURIComponent(guestId)}&file=${encodeURIComponent(targetEntry)}`,
      );
      return;
    }

    const firstName = user.name.split(' ')[0] || 'User';
    const cleanTpl =
      tpl.name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Template';
    const title = customTitle.trim() || `${firstName}_${cleanTpl}_2026`;

    try {
      const created = await createFromServerTemplate({ template: tpl, title }).unwrap();
      dispatch(
        showToast({
          message: `Created ${tplKind === 'cover-letter' ? 'Cover Letter' : 'Resume'} "${created.title}"`,
          variant: 'success',
        }),
      );
      navigate(
        `/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || defaultEntryForKind)}`,
      );
    } catch {
      dispatch(showToast({ message: 'Unable to create project from template.', variant: 'error' }));
    }
  };

  return (
    <ErrorBoundary variant="page" title="Templates page error">
      <div className="flex-1 flex min-h-0 bg-light-surface dark:bg-dark-surface">
        <DashboardSidebar
          activeTab="all"
          totalResumes={allResumes.length}
          latexResumesCount={latexResumesCount}
          activeResumeId={activeDoc.id || DEFAULT_RESUME_ID}
          onCreateNew={() => void handleQuickNewBlank()}
          isCreating={isCreating}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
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
                <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                  Templates Gallery{serverTemplates.length > 0 ? ` (${serverTemplates.length})` : ''}
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pehle yahan se Resume ya Cover Letter template choose karein — select karte hi naya project Editor me open ho jayega.
                </p>
              </div>
            </div>

            {serverTemplates.length > 0 ? (
              <div className="flex items-center gap-gutter-sm">
                <input
                  type="text"
                  aria-label="Optional project title"
                  placeholder="Optional project name..."
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-52 sm:w-64 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-1.5 font-body text-body-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </div>
            ) : null}
          </header>

          <TemplatesGallery
            templates={serverTemplates}
            initialKind={initialKind}
            isLoading={isTemplatesLoading}
            isSubmitting={isCreating || isCreatingFromTemplate || isSaving}
            onSelectTemplate={(tpl) => void handleSelectTemplate(tpl)}
            onBackToWorkspace={() => navigate('/dashboard')}
          />
        </main>
      </div>
    </ErrorBoundary>
  );
}

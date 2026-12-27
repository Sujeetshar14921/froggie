import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { TemplatesGallery } from '../components/templates/TemplatesGallery';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import {
  resolveResumeDocumentKind,
  resolveTemplateDocumentKind,
} from '../constants/templates';
import { applyServerTemplateToDocument } from '../services/templateService';
import {
  canApplyTemplateToEntryFile,
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  getEntryFileBasename,
  getRequiredEntryFileForKind,
} from '../utils/latexProject';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useCreateResumeFromServerTemplateMutation,
  useCreateResumeMutation,
  useGetResumeQuery,
  useListResumesQuery,
  useListServerTemplatesQuery,
  useSaveResumeMutation,
} from '../store/api/resumeApi';
import { showToast, toggleTheme } from '../store/slices/editorUiSlice';
import {
  applyServerTemplate,
  loadFreshTemplateProject,
} from '../store/slices/resumeHistorySlice';
import type { DocumentKind, ServerTemplateItem } from '../types/resume';

export function TemplatesPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const targetResumeId = searchParams.get('resumeId');
  const requestedKindParam = searchParams.get('kind');
  const initialKind: DocumentKind =
    requestedKindParam === 'cover-letter' ? 'cover-letter' : 'resume';
  const isFromEditor = Boolean(targetResumeId);

  const user = useAppSelector((state) => state.auth.user);
  const theme = useAppSelector((state) => state.editorUi.theme);
  const present = useAppSelector((state) => state.resumeHistory.present);

  const { data: savedResumes = [] } = useListResumesQuery();
  const { data: serverTemplates = [], isLoading: isTemplatesLoading } =
    useListServerTemplatesQuery();
  const { data: targetResumeDoc } = useGetResumeQuery(targetResumeId ?? DEFAULT_RESUME_ID, {
    skip: !isFromEditor,
  });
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

  const editorDoc = useMemo(() => {
    if (!targetResumeId) return present;
    if (present.id === targetResumeId) return present;
    return targetResumeDoc ?? allResumes.find((r) => r.id === targetResumeId) ?? present;
  }, [targetResumeId, present, targetResumeDoc, allResumes]);

  const rawEditorKind = isFromEditor ? resolveResumeDocumentKind(editorDoc) : null;
  const editorDocKind: DocumentKind | null =
    rawEditorKind === 'resume' || rawEditorKind === 'cover-letter' ? rawEditorKind : null;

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

    if (isFromEditor && targetResumeId) {
      const sourceDoc = present.id === targetResumeId ? present : editorDoc;
      const sourceEntry = sourceDoc.entryFile || DEFAULT_ENTRY_FILE;
      const entryBase = getEntryFileBasename(sourceEntry);
      if (!canApplyTemplateToEntryFile(sourceEntry, tplKind)) {
        const requiredEntry = getRequiredEntryFileForKind(tplKind);
        dispatch(
          showToast({
            message:
              tplKind === 'cover-letter'
                ? `Main file "${entryBase}" hai — Cover Letter template apply karne ke liye main file ka naam "${requiredEntry}" hona mandatory hai.`
                : `Main file "${entryBase}" hai — Resume template apply karne ke liye main file ka naam "${requiredEntry}" hona mandatory hai.`,
            variant: 'warning',
          }),
        );
        return;
      }

      if (editorDocKind && tplKind !== editorDocKind) {
        dispatch(
          showToast({
            message:
              editorDocKind === 'resume'
                ? 'Resume project par sirf Resume template apply ho sakta hai, Cover Letter template nahi.'
                : 'Cover Letter project par sirf Cover Letter template apply ho sakta hai, Resume template nahi.',
            variant: 'warning',
          }),
        );
        return;
      }

      const updatedDoc = applyServerTemplateToDocument(sourceDoc, tpl);
      const targetEntry = updatedDoc.entryFile || tpl.entryFile?.trim() || defaultEntryForKind;

      if (present.id === targetResumeId) {
        dispatch(applyServerTemplate(tpl));
      }
      try {
        await saveResume(updatedDoc).unwrap();
      } catch {
        if (present.id !== targetResumeId) {
          dispatch(showToast({ message: 'Unable to update template.', variant: 'error' }));
          return;
        }
      }
      dispatch(showToast({ message: `Applied "${tpl.name}" template`, variant: 'success' }));
      navigate(
        `/resume?id=${encodeURIComponent(targetResumeId)}&file=${encodeURIComponent(targetEntry)}`,
      );
      return;
    }

    // Standalone /templates page -> create/open Resume OR Cover Letter editor according to template kind
    const isGuest = !user;
    if (isGuest) {
      const guestId = present.id || DEFAULT_RESUME_ID;
      const guestDoc = applyServerTemplateToDocument(
        present,
        tpl,
        guestId,
        tpl.name.replace(/\s+/g, '_'),
        { preserveExistingContent: false, enforceSameKind: false },
      );
      dispatch(loadFreshTemplateProject(tpl));
      try {
        await saveResume(guestDoc).unwrap();
      } catch {
        // Fallback to in-memory Redux state if storage write fails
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
        {/* Shared Sidebar when accessed from Dashboard Studio Tools */}
        {!isFromEditor ? (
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
        ) : null}

        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-3">
              {isFromEditor && targetResumeId ? (
                <Link
                  to={`/resume?id=${encodeURIComponent(targetResumeId)}&file=${encodeURIComponent(editorDoc.entryFile || DEFAULT_ENTRY_FILE)}`}
                  className="mt-0.5 px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary inline-flex items-center gap-1.5 font-label text-label-md shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_back
                  </span>
                  <span>Back to Editor</span>
                </Link>
              ) : (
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
              )}

              <div>
                <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                  Templates Gallery{serverTemplates.length > 0 ? ` (${serverTemplates.length})` : ''}
                </h1>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {isFromEditor
                    ? `Select a ${editorDocKind === 'cover-letter' ? 'Cover Letter' : 'Resume'} template to apply directly to "${editorDoc.title}".`
                    : 'Choose a Resume Template or Cover Letter Template to launch the LaTeX Studio.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-gutter-sm">
              {!isFromEditor && serverTemplates.length > 0 ? (
                <input
                  type="text"
                  aria-label="Optional project title"
                  placeholder="Optional project name..."
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-52 sm:w-64 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-1.5 font-body text-body-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              ) : (
                <Button
                  variant="icon"
                  icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
                  aria-label="Toggle light and dark mode"
                  onClick={() => dispatch(toggleTheme())}
                />
              )}
            </div>
          </header>

          <TemplatesGallery
            templates={serverTemplates}
            activeTemplate={isFromEditor ? editorDoc.template : null}
            initialKind={editorDocKind ?? initialKind}
            restrictedToKind={editorDocKind}
            strictEntryFile={isFromEditor ? (editorDoc.entryFile || DEFAULT_ENTRY_FILE) : null}
            isLoading={isTemplatesLoading}
            isSubmitting={isCreating || isCreatingFromTemplate || isSaving}
            onSelectTemplate={(tpl) => void handleSelectTemplate(tpl)}
            onBackToWorkspace={
              isFromEditor && targetResumeId
                ? () =>
                    navigate(
                      `/resume?id=${encodeURIComponent(targetResumeId)}&file=${encodeURIComponent(editorDoc.entryFile || DEFAULT_ENTRY_FILE)}`,
                    )
                : () => navigate('/dashboard')
            }
          />
        </main>
      </div>
    </ErrorBoundary>
  );
}

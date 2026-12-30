import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { subscribePageCommands, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import { Button } from '@/shared/ui/Button';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import { TemplatesGallery } from '@/features/templates/components/TemplatesGallery';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { resolveTemplateDocumentKind } from '@/features/templates/constants/templates';
import { createDocumentFromServerTemplate } from '@/features/templates/api/templateService';
import {
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
} from '@/features/studio/utils/latexProject';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useCreateResumeFromServerTemplateMutation, useCreateResumeMutation, useListResumesQuery, useSaveResumeMutation } from '@/features/studio/api/studioApi';
import { useListServerTemplatesQuery } from '@/features/templates/api/templatesApi';
import { resetFileTabs, setFolderExpanded, showToast } from '@/features/studio/store/editorUiSlice';
import { loadFreshTemplateProject } from '@/features/studio/store/resumeHistorySlice';
import type { DocumentKind, ServerTemplateItem } from '@/features/studio/types/resume';

export function TemplatesPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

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

  const [customTitle, setCustomTitle] = useState('');

  useEffect(() => {
    document.title = 'Templates — Froggie AI Smart Studio';
  }, []);

  const allResumes = useMemo(
    () => (savedResumes.length > 0 ? savedResumes : [present]),
    [savedResumes, present],
  );
  const activeDoc = allResumes[0] ?? present;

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

  const templatesCmdRef = useRef<(cmd: Extract<FroggiePageCommand, { scope: 'templates' }>) => void>(() => {});
  templatesCmdRef.current = (cmd) => {
    if (cmd.action === 'set_kind') {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (cmd.kind === 'cover-letter') next.set('kind', 'cover-letter');
          else next.delete('kind');
          return next;
        },
        { replace: true },
      );
    } else if (cmd.action === 'create_blank') {
      void handleQuickNewBlank();
    } else if (cmd.action === 'use_template') {
      const q = cmd.query.trim().toLowerCase();
      const ordinalIdx =
        q === 'first' || q === '1st' || q === '1'
          ? 0
          : q === 'second' || q === '2nd' || q === '2'
            ? 1
            : q === 'third' || q === '3rd' || q === '3'
              ? 2
              : -1;
      const match =
        ordinalIdx >= 0
          ? serverTemplates[ordinalIdx]
          : serverTemplates.find((t) => t.name.toLowerCase() === q || t.id.toLowerCase() === q) ??
            serverTemplates.find((t) => t.name.toLowerCase().includes(q) || t.id.toLowerCase().includes(q));
      if (match) {
        void handleSelectTemplate(match);
      } else {
        dispatch(
          showToast({
            message: `No template matching "${cmd.query}" found — tap any preview to launch.`,
            variant: 'warning',
          }),
        );
      }
    }
  };

  useEffect(() => {
    return subscribePageCommands('templates', (cmd) => templatesCmdRef.current(cmd));
  }, []);

  return (
    <ErrorBoundary variant="page" title="Templates page error">
      <WorkspaceShell activeResumeId={activeDoc.id || DEFAULT_RESUME_ID}>
        <main className="flex-1 min-w-0 w-full flex flex-col gap-gutter-lg">
          <header className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div>
              <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Templates Gallery{serverTemplates.length > 0 ? ` (${serverTemplates.length})` : ''}
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Pehle yahan se Resume ya Cover Letter template choose karein — select karte hi naya project Editor me open ho jayega.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {serverTemplates.length > 0 ? (
                <input
                  type="text"
                  aria-label="Optional project title"
                  placeholder="Optional project name..."
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-48 sm:w-60 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-3 py-1.5 font-body text-body-sm focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              ) : null}
              <Button
                variant="outline"
                size="sm"
                icon="add"
                disabled={isCreating}
                onClick={() => void handleQuickNewBlank()}
              >
                {isCreating ? 'Creating...' : 'Blank Resume'}
              </Button>
            </div>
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
      </WorkspaceShell>
    </ErrorBoundary>
  );
}

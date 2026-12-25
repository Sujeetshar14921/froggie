import { useEffect } from 'react';
import {
  resolveResumeDocumentKind,
  resolveTemplateDocumentKind,
} from '../../constants/templates';
import { useAppDispatch, useAppSelector } from '../../store';
import { useListServerTemplatesQuery } from '../../store/api/resumeApi';
import { showToast } from '../../store/slices/editorUiSlice';
import { applyServerTemplate } from '../../store/slices/resumeHistorySlice';
import type { ServerTemplateItem } from '../../types/resume';
import { TemplatesGallery } from './TemplatesGallery';

interface TemplatesModalProps {
  open: boolean;
  onClose: () => void;
}

export function TemplatesModal({ open, onClose }: TemplatesModalProps) {
  const dispatch = useAppDispatch();
  const present = useAppSelector((state) => state.resumeHistory.present);
  const { data: serverTemplates = [], isLoading } = useListServerTemplatesQuery();
  const activeDocKind = resolveResumeDocumentKind(present);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelect = (tpl: ServerTemplateItem) => {
    const tplKind = resolveTemplateDocumentKind(tpl);
    if (tplKind !== activeDocKind) {
      dispatch(
        showToast({
          message:
            activeDocKind === 'resume'
              ? 'Resume editor me sirf Resume template apply ho sakta hai, Cover Letter template nahi.'
              : 'Cover Letter editor me sirf Cover Letter template apply ho sakta hai, Resume template nahi.',
          variant: 'warning',
        }),
      );
      return;
    }

    dispatch(applyServerTemplate(tpl));
    dispatch(showToast({ message: `Applied "${tpl.name}" template`, variant: 'success' }));
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="editor-templates-dialog-title"
      className="fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-gutter-md lg:p-gutter-xl"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md shrink-0">
          <div>
            <h2
              id="editor-templates-dialog-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Templates{serverTemplates.length > 0 ? ` (${serverTemplates.length})` : ''}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {activeDocKind === 'cover-letter'
                ? 'Choose a Cover Letter template to style your current cover letter and PDF export.'
                : 'Choose a Resume template to style your current resume and PDF export.'}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close templates popup"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-gutter-lg">
          <TemplatesGallery
            templates={serverTemplates}
            activeTemplate={present.template}
            initialKind={activeDocKind}
            restrictedToKind={activeDocKind}
            isLoading={isLoading}
            onSelectTemplate={handleSelect}
            onBackToWorkspace={onClose}
          />
        </div>
      </div>
    </div>
  );
}

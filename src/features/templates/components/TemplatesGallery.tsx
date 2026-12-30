import { useEffect, useMemo, useState } from 'react';
import {
  getTemplateMeta,
  resolveTemplateDocumentKind,
} from '@/features/templates/constants/templates';
import type { DocumentKind, ServerTemplateItem } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { TemplateThumbnail } from './TemplateThumbnail';

export interface TemplatesGalleryProps {
  templates: ServerTemplateItem[];
  initialKind?: DocumentKind;
  isLoading?: boolean;
  isSubmitting?: boolean;
  onSelectTemplate: (template: ServerTemplateItem) => void;
  onBackToWorkspace?: () => void;
}

function classifyTemplateLayout(tpl: ServerTemplateItem) {
  const meta = getTemplateMeta(tpl.id);
  const accent = tpl.accentHex || meta.accentHex || '#171D16';
  const isMonochrome = ['#171D16', '#1F2937', '#111827', '#334155', '#1E293B'].includes(
    accent.toUpperCase(),
  );
  const kind = resolveTemplateDocumentKind(tpl);

  return {
    kind,
    accent,
    isColored: !isMonochrome && !tpl.supportsPhoto,
  };
}

/**
 * Displays Resume Templates and Cover Letter Templates for starting a fresh project.
 */
export function TemplatesGallery({
  templates,
  initialKind = 'resume',
  isLoading = false,
  isSubmitting = false,
  onSelectTemplate,
  onBackToWorkspace,
}: TemplatesGalleryProps) {
  const [selectedKind, setSelectedKind] = useState<DocumentKind>(initialKind);

  useEffect(() => {
    setSelectedKind(initialKind);
  }, [initialKind]);

  const [resumeTemplates, coverLetterTemplates] = useMemo(() => {
    const resume: ServerTemplateItem[] = [];
    const cover: ServerTemplateItem[] = [];
    for (const tpl of templates) {
      (resolveTemplateDocumentKind(tpl) === 'cover-letter' ? cover : resume).push(tpl);
    }
    return [resume, cover];
  }, [templates]);
  const visibleTemplates = selectedKind === 'cover-letter' ? coverLetterTemplates : resumeTemplates;

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true" aria-label="Loading templates">
        {[0, 1, 2, 3, 4, 5].map((idx) => (
          <div key={idx} className="space-y-2.5 animate-pulse">
            <div className="aspect-[210/297] w-full rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant/40 dark:border-dark-outline-variant/40" />
            <div className="h-4 w-2/3 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
          </div>
        ))}
      </div>
    );
  }

  if (templates.length === 0) {
    return (
      <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
        <div className="w-14 h-14 rounded-2xl bg-light-primary/10 dark:bg-dark-primary/15 flex items-center justify-center mb-4">
          <span
            className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            cloud_upload
          </span>
        </div>
        <h2 className="font-display text-title-lg font-semibold text-light-on-surface dark:text-dark-on-surface">
          No templates uploaded on server yet
        </h2>
        <p className="mt-2 max-w-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Templates appear here automatically once `.tex` bundles and preview thumbnails are uploaded to the backend server.
        </p>
        {onBackToWorkspace ? (
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md font-medium hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Workspace</span>
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div
          role="tablist"
          aria-label="Template document type"
          className="inline-flex items-center gap-1.5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container p-1 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedKind === 'resume'}
            onClick={() => setSelectedKind('resume')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-label text-label-md font-medium transition-colors',
              selectedKind === 'resume'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
            )}
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              description
            </span>
            <span>Resume Templates ({resumeTemplates.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedKind === 'cover-letter'}
            onClick={() => setSelectedKind('cover-letter')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-label text-label-md font-medium transition-colors',
              selectedKind === 'cover-letter'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
            )}
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              mail
            </span>
            <span>Cover Letter Templates ({coverLetterTemplates.length})</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
        {visibleTemplates.map((tpl) => {
          const fileCount = tpl.files?.length ? tpl.files.length : 1;
          const layout = classifyTemplateLayout(tpl);

          return (
            <div key={tpl.id} className="group flex flex-col">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onSelectTemplate(tpl)}
                className="relative aspect-[210/297] w-full overflow-hidden rounded-lg bg-white text-left shadow-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60 border border-light-outline-variant/60 dark:border-dark-outline-variant/50 hover:shadow-lg hover:-translate-y-0.5"
                aria-label={`Use ${tpl.name} template`}
              >
                <TemplateThumbnail tpl={tpl} />

                <div className="pointer-events-none absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/55 via-black/10 to-transparent p-4 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 font-label text-label-md font-medium text-slate-900 shadow-md">
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      auto_awesome
                    </span>
                    {isSubmitting ? 'Creating...' : 'Use Template'}
                  </span>
                </div>
              </button>

              <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
                <span className="truncate font-label text-label-lg font-medium text-light-on-surface dark:text-dark-on-surface">
                  {tpl.name}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {tpl.supportsPhoto ? (
                    <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 bg-light-secondary-container/70 dark:bg-dark-secondary-container/60 font-label text-[10px] text-light-on-secondary-container dark:text-dark-on-secondary-container">
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        photo_camera
                      </span>
                      Photo
                    </span>
                  ) : layout.isColored ? (
                    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[10px]">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: layout.accent }}
                        aria-hidden="true"
                      />
                      Color
                    </span>
                  ) : (
                    <span className="rounded px-1.5 py-0.5 bg-light-surface-container dark:bg-dark-surface-container font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Simple
                    </span>
                  )}
                  <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {fileCount === 1 ? '.tex' : `${fileCount} files`}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

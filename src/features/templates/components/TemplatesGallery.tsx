import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  getTemplateAspectClass,
  getTemplateMeta,
  resolveTemplateDocumentKind,
  TEMPLATE_CATEGORIES,
} from '@/features/templates/constants/templates';
import type { DocumentKind, ServerTemplateItem } from '@/features/studio/types/resume';
import { GoogleAdSlot } from '@/shared/ui/GoogleAdSlot';
import { cn } from '@/shared/utils/cn';
import { TemplateThumbnail } from './TemplateThumbnail';

export type TemplateFilterTab = 'all' | DocumentKind;

export interface TemplatesGalleryProps {
  templates: ServerTemplateItem[];
  initialKind?: TemplateFilterTab;
  onKindChange?: (kind: TemplateFilterTab) => void;
  refreshNonce?: number;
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
 * Displays Resume, Cover Letter, Research Paper, Presentation, and Certificate
 * LaTeX templates with full-page Tectonic PDF previews and structured Google AdSense regions.
 */
export function TemplatesGallery({
  templates,
  initialKind = 'all',
  onKindChange,
  refreshNonce = 0,
  isLoading = false,
  isSubmitting = false,
  onSelectTemplate,
  onBackToWorkspace,
}: TemplatesGalleryProps) {
  const [selectedKind, setSelectedKind] = useState<TemplateFilterTab>(initialKind);

  useEffect(() => {
    setSelectedKind(initialKind);
  }, [initialKind]);

  const templatesByKind = useMemo(() => {
    const grouped = new Map<DocumentKind, ServerTemplateItem[]>();
    for (const cat of TEMPLATE_CATEGORIES) {
      grouped.set(cat.kind, []);
    }
    for (const tpl of templates) {
      const k = resolveTemplateDocumentKind(tpl);
      const bucket = grouped.get(k);
      if (bucket) {
        bucket.push(tpl);
      } else {
        grouped.get('resume')?.push(tpl);
      }
    }
    return grouped;
  }, [templates]);

  const activeCategory =
    selectedKind === 'all'
      ? {
          kind: 'all' as const,
          label: 'All Templates',
          badge: 'Document',
          icon: 'apps',
          aspect: 'portrait' as const,
          description: 'Every published real LaTeX template loaded directly from your database.',
        }
      : TEMPLATE_CATEGORIES.find((c) => c.kind === selectedKind) ?? TEMPLATE_CATEGORIES[0];

  const visibleTemplates =
    selectedKind === 'all'
      ? templates
      : templatesByKind.get(activeCategory.kind) ?? [];

  const templateChunks = useMemo(() => {
    const chunkSize = 6; // Two complete 3-card desktop rows per section so in-feed ads stay aligned
    const chunks: ServerTemplateItem[][] = [];
    for (let idx = 0; idx < visibleTemplates.length; idx += chunkSize) {
      chunks.push(visibleTemplates.slice(idx, idx + chunkSize));
    }
    return chunks;
  }, [visibleTemplates]);

  const handleSelectTab = (kind: TemplateFilterTab) => {
    setSelectedKind(kind);
    onKindChange?.(kind);
  };

  if (isLoading) {
    return (
      <div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
        aria-busy="true"
        aria-label="Loading templates"
      >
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
          Templates appear here automatically once `.tex` bundles and preview thumbnails are loaded from the backend server.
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
    <div className="templates-ad-layout space-y-5">
      <div className="space-y-2.5 pb-3 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div
          role="tablist"
          aria-label="Template document categories"
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar rounded-xl bg-light-surface-container dark:bg-dark-surface-container p-1.5 border border-light-outline-variant/60 dark:border-dark-outline-variant/60"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedKind === 'all'}
            onClick={() => handleSelectTab('all')}
            className={cn(
              'shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-md font-medium transition-colors',
              selectedKind === 'all'
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container-low/70',
            )}
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              apps
            </span>
            <span>All ({templates.length})</span>
          </button>
          {TEMPLATE_CATEGORIES.map((cat) => {
            const count = templatesByKind.get(cat.kind)?.length ?? 0;
            const active = selectedKind === cat.kind;
            return (
              <button
                key={cat.kind}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTab(cat.kind)}
                className={cn(
                  'shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-md font-medium transition-colors',
                  active
                    ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low/70 dark:hover:bg-dark-surface-container-low/70',
                )}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {cat.icon}
                </span>
                <span>
                  {cat.label} ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              {activeCategory.icon}
            </span>
            <p className="truncate">{activeCategory.description}</p>
          </div>
          <span className="font-label text-label-sm shrink-0">
            Showing {visibleTemplates.length} {activeCategory.label.toLowerCase()}
          </span>
        </div>
      </div>

      <GoogleAdSlot placement="templates-top" format="horizontal" />

      {visibleTemplates.length === 0 ? (
        <div className="py-12 px-6 text-center rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No {activeCategory.label.toLowerCase()} templates found yet. Click Blank Document (main.tex) above to craft one inside Studio, or switch category tabs.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {templateChunks.map((chunk, chunkIdx) => (
            <Fragment key={`${selectedKind}-chunk-${chunkIdx}`}>
              <section
                aria-label={`${activeCategory.label} section ${chunkIdx + 1}`}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-start gap-x-6 gap-y-8"
              >
                {chunk.map((tpl) => {
                  const fileCount = tpl.files?.length ? tpl.files.length : 1;
                  const layout = classifyTemplateLayout(tpl);
                  const tplCategory = TEMPLATE_CATEGORIES.find((c) => c.kind === layout.kind);
                  const badgeText = tplCategory?.badge ?? activeCategory.badge;
                  const cardAspectClass = getTemplateAspectClass(tpl);

                  return (
                    <div key={tpl.id} className="group flex flex-col">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onSelectTemplate(tpl)}
                        className={cn(
                          'relative w-full overflow-hidden rounded-lg bg-white text-left shadow-sm transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60 border border-light-outline-variant/60 dark:border-dark-outline-variant/50 hover:shadow-lg hover:-translate-y-0.5',
                          cardAspectClass,
                        )}
                        aria-label={`Use ${tpl.name} template`}
                      >
                        <TemplateThumbnail tpl={tpl} refreshNonce={refreshNonce} />

                        <div className="pointer-events-none absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/55 via-black/10 to-transparent p-3 sm:p-4 opacity-100 sm:opacity-0 transition-opacity duration-200 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 font-label text-label-md font-medium text-slate-900 shadow-md">
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              auto_awesome
                            </span>
                            {isSubmitting ? 'Creating...' : 'Use Template'}
                          </span>
                        </div>
                      </button>

                      <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
                        <div className="min-w-0">
                          <div className="truncate font-label text-label-lg font-medium text-light-on-surface dark:text-dark-on-surface">
                            {tpl.name}
                          </div>
                          {tpl.description ? (
                            <p className="truncate font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {tpl.description}
                            </p>
                          ) : null}
                        </div>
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
                              {badgeText === 'Resume' || badgeText === 'Cover Letter'
                                ? 'Color'
                                : badgeText}
                            </span>
                          ) : (
                            <span className="rounded px-1.5 py-0.5 bg-light-surface-container dark:bg-dark-surface-container font-label text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {badgeText === 'Resume' || badgeText === 'Cover Letter'
                                ? 'Simple'
                                : badgeText}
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
              </section>

              {chunkIdx < templateChunks.length - 1 ? (
                <GoogleAdSlot placement={`templates-infeed-${chunkIdx + 1}`} format="fluid" />
              ) : null}
            </Fragment>
          ))}
        </div>
      )}

      <GoogleAdSlot placement="templates-bottom" format="autorelaxed" />
    </div>
  );
}

import { useRef } from 'react';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { Button } from '@/shared/ui/Button';
import { DashboardResumeCard } from './DashboardResumeCard';

interface DashboardProjectsTableProps {
  resumes: ResumeDocument[];
  isLoading: boolean;
  hasAnySavedResumes: boolean;
  searchQuery: string;
  isCreating: boolean;
  isImportingZip: boolean;
  onCreateNew: () => void;
  onImportZip: (file: File) => void;
  onOpenEditor: (doc: ResumeDocument) => void;
  onCheckAts: (docId: string) => void;
  onDownloadPdf: (doc: ResumeDocument) => void;
  onDownloadZip: (doc: ResumeDocument) => void;
  onDuplicate: (doc: ResumeDocument) => void;
  onDelete: (doc: ResumeDocument) => void;
}

/**
 * Horizontal project list container with column headers, loading/empty states, and row actions.
 */
export function DashboardProjectsTable({
  resumes,
  isLoading,
  hasAnySavedResumes,
  searchQuery,
  isCreating,
  isImportingZip,
  onCreateNew,
  onImportZip,
  onOpenEditor,
  onCheckAts,
  onDownloadPdf,
  onDownloadZip,
  onDuplicate,
  onDelete,
}: DashboardProjectsTableProps) {
  const emptyStateZipRef = useRef<HTMLInputElement>(null);

  return (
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

      {isLoading && !hasAnySavedResumes ? (
        <div className="p-gutter-xl text-center font-body text-body-sm text-light-on-surface-variant">
          Loading your LaTeX projects...
        </div>
      ) : resumes.length === 0 ? (
        <div className="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <p>
            {searchQuery.trim()
              ? `No projects match "${searchQuery}". Clear search or create a new blank document.`
              : 'No documents in your cloud workspace yet. Create a blank main.tex project or pick a template.'}
          </p>
          {!searchQuery.trim() && (
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
              <Button
                variant="primary"
                size="sm"
                icon="add"
                disabled={isCreating}
                onClick={onCreateNew}
              >
                New Document (main.tex)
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
                  if (selected) onImportZip(selected);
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
          {resumes.map((doc) => (
            <DashboardResumeCard
              key={doc.id}
              doc={doc}
              canDelete={true}
              onOpenEditor={() => onOpenEditor(doc)}
              onCheckAts={() => onCheckAts(doc.id)}
              onDownloadPdf={() => onDownloadPdf(doc)}
              onDownloadZip={() => onDownloadZip(doc)}
              onDuplicate={() => onDuplicate(doc)}
              onDelete={() => onDelete(doc)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

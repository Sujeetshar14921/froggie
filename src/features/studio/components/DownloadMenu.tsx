import type { ExportFormat } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';

interface DownloadMenuProps {
  isExporting: boolean;
  onSelectFormat: (format: ExportFormat) => void;
  className?: string;
}

export function DownloadMenu({
  isExporting,
  onSelectFormat,
  className,
}: DownloadMenuProps) {
  return (
    <div
      role="menu"
      aria-label="Download resume formats"
      className={cn(
        'w-72 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-sm shadow-xl z-40 flex flex-col gap-gutter-xs',
        className,
      )}
    >
      <button
        type="button"
        role="menuitem"
        disabled={isExporting}
        onClick={() => onSelectFormat('PDF')}
        className="w-full text-left flex items-center justify-between px-gutter-md py-gutter-sm rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change disabled:opacity-50"
      >
        <div className="flex items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            picture_as_pdf
          </span>
          <div>
            <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Download PDF
            </div>
            <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Multi-page template-matched A4 PDF
            </div>
          </div>
        </div>
        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          .pdf
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={isExporting}
        onClick={() => onSelectFormat('DOCX')}
        className="w-full text-left flex items-center justify-between px-gutter-md py-gutter-sm rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change disabled:opacity-50"
      >
        <div className="flex items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            description
          </span>
          <div>
            <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Download DOCX
            </div>
            <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Word document from compiled LaTeX
            </div>
          </div>
        </div>
        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          .docx
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={isExporting}
        onClick={() => onSelectFormat('TEX')}
        className="w-full text-left flex items-center justify-between px-gutter-md py-gutter-sm rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change disabled:opacity-50"
      >
        <div className="flex items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            code
          </span>
          <div>
            <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Download Bundled LaTeX
            </div>
            <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Resolved standalone .tex source
            </div>
          </div>
        </div>
        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          .tex
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={isExporting}
        onClick={() => onSelectFormat('ZIP')}
        className="w-full text-left flex items-center justify-between px-gutter-md py-gutter-sm rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change disabled:opacity-50"
      >
        <div className="flex items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary"
            aria-hidden="true"
          >
            folder_zip
          </span>
          <div>
            <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Download Project (.zip)
            </div>
            <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Complete multi-file LaTeX archive
            </div>
          </div>
        </div>
        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          .zip
        </span>
      </button>
    </div>
  );
}

import { useState, type DragEvent } from 'react';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

export type ResumeSourceTab = 'saved' | 'upload';

export interface UploadedResumeState {
  fileName: string;
  fileSizeBytes: number;
  extractedText: string;
}

interface InterviewSetupLobbyProps {
  resumes: ResumeDocument[];
  sourceTab: ResumeSourceTab;
  selectedResumeId: string;
  onSelectSavedResume: (id: string) => void;
  uploadedFile: UploadedResumeState | null;
  onUploadResumeFile: (file: File) => void;
  onClearUploadedFile: () => void;
  isUploadingResume: boolean;
  hasResumeContent: boolean;
  activeResumeTitle: string;
  isStarting: boolean;
  onStartInterview: () => void;
}

export function InterviewSetupLobby({
  resumes,
  sourceTab,
  selectedResumeId,
  onSelectSavedResume,
  uploadedFile,
  onUploadResumeFile,
  onClearUploadedFile,
  isUploadingResume,
  hasResumeContent,
  activeResumeTitle,
  isStarting,
  onStartInterview,
}: InterviewSetupLobbyProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploadingResume) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onUploadResumeFile(dropped);
  };

  const usingUpload = sourceTab === 'upload' && Boolean(uploadedFile);

  return (
    <section
      aria-label="Pre-interview setup lobby"
      className="w-full rounded-2xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 p-5 sm:p-6 shadow-xl flex flex-col gap-5"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {/* Left: Saved Resume Dropdown */}
        <div
          className={cn(
            'rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors',
            !usingUpload && hasResumeContent
              ? 'border-light-primary/70 dark:border-dark-primary/70 bg-light-primary-container/10 dark:bg-dark-primary-container/10'
              : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low/40 dark:bg-dark-surface-container/35',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-light-primary/12 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  description
                </span>
              </span>
              <label
                htmlFor="interviewer-resume-select"
                className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate"
              >
                Choose Saved Resume
              </label>
            </div>
            {!usingUpload && hasResumeContent ? (
              <span className="px-2 py-0.5 rounded-full bg-light-primary/15 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary font-label text-[10px] font-semibold shrink-0">
                Active
              </span>
            ) : null}
          </div>

          <div className="relative">
            <select
              id="interviewer-resume-select"
              aria-label="Choose saved resume"
              value={usingUpload ? '' : selectedResumeId}
              disabled={resumes.length === 0 || isStarting}
              onChange={(e) => {
                if (e.target.value) onSelectSavedResume(e.target.value);
              }}
              className="w-full appearance-none rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface pl-3.5 pr-9 py-2.5 font-body text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none cursor-pointer"
            >
              {usingUpload ? (
                <option value="" disabled>
                  Switch to a saved resume...
                </option>
              ) : null}
              {resumes.length > 0 ? (
                resumes.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title} ({doc.entryFile || 'resume.tex'})
                  </option>
                ))
              ) : (
                <option value="">No saved resumes available</option>
              )}
            </select>
            <span
              className="pointer-events-none material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              expand_more
            </span>
          </div>

          <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Pick any resume saved in your Froggie workspace.
          </p>
        </div>

        {/* Right: Direct Upload Resume Section */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'rounded-xl border border-dashed p-4 flex flex-col justify-between gap-3 transition-colors',
            isDragging || usingUpload
              ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/15 dark:bg-dark-primary-container/15'
              : 'border-light-outline/80 dark:border-dark-outline/80 bg-light-surface-container-low/40 dark:bg-dark-surface-container/35',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-light-primary/12 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  upload_file
                </span>
              </span>
              <span className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                Upload Resume
              </span>
            </div>
            {usingUpload ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-label text-[10px] font-semibold shrink-0">
                Active
              </span>
            ) : null}
          </div>

          {uploadedFile ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface dark:bg-dark-surface px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true">
                  task
                </span>
                <div className="min-w-0">
                  <div className="font-label text-label-sm font-medium truncate text-light-on-surface dark:text-dark-on-surface">
                    {uploadedFile.fileName}
                  </div>
                  <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {uploadedFile.extractedText.split(/\s+/).filter(Boolean).length} words extracted
                  </div>
                </div>
              </div>
              <Button variant="ghost" size="sm" icon="close" onClick={onClearUploadedFile}>
                Remove
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="font-label text-label-sm font-medium truncate text-light-on-surface dark:text-dark-on-surface">
                  Drop file here or browse
                </div>
                <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  PDF, DOCX, .tex, or .txt (max 5 MB)
                </div>
              </div>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-medium hover:opacity-95 shrink-0 transition-opacity">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  cloud_upload
                </span>
                <span>{isUploadingResume ? 'Reading...' : 'Upload'}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.tex,.txt"
                  disabled={isUploadingResume}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) onUploadResumeFile(f);
                  }}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Or upload an external resume for this session.
          </p>
        </div>
      </div>

      {/* Primary Action Row */}
      <div className="pt-4 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
        <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1.5 min-w-0">
          <span className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
            check_circle
          </span>
          <span className="truncate">
            Ready with: <strong className="text-light-on-surface dark:text-dark-on-surface">{activeResumeTitle}</strong>
          </span>
        </div>

        <Button
          variant="primary"
          icon={isStarting ? 'progress_activity' : 'play_arrow'}
          disabled={!hasResumeContent || isStarting || isUploadingResume}
          onClick={onStartInterview}
          className={cn(
            'w-full sm:w-auto px-7 py-2.5 rounded-xl font-semibold text-label-md shadow-sm transition-all',
            isStarting && '[&>.material-symbols-outlined]:animate-spin',
            hasResumeContent && !isStarting && 'hover:shadow-md',
          )}
        >
          {isStarting ? 'Starting...' : 'Start Interview'}
        </Button>
      </div>
    </section>
  );
}

import { useState, type DragEvent } from 'react';
import {
  INTERVIEW_LANGUAGES,
  type InterviewerLangCode,
  getInterviewLanguageMeta,
} from '../../constants/interviewLanguages';
import type { ResumeDocument } from '../../types/resume';
import { cn } from '../../utils/cn';
import { Button } from '../common/Button';

export type ResumeSourceTab = 'saved' | 'upload';

export interface UploadedResumeState {
  fileName: string;
  fileSizeBytes: number;
  extractedText: string;
}

interface InterviewSetupLobbyProps {
  resumes: ResumeDocument[];
  sourceTab: ResumeSourceTab;
  onChangeSourceTab: (tab: ResumeSourceTab) => void;
  selectedResumeId: string;
  onSelectSavedResume: (id: string) => void;
  uploadedFile: UploadedResumeState | null;
  onUploadResumeFile: (file: File) => void;
  onClearUploadedFile: () => void;
  isUploadingResume: boolean;
  languageCode: InterviewerLangCode;
  onChangeLanguage: (code: InterviewerLangCode) => void;
  hasResumeContent: boolean;
  isStarting: boolean;
  onStartInterview: () => void;
}

export function InterviewSetupLobby({
  resumes,
  sourceTab,
  onChangeSourceTab,
  selectedResumeId,
  onSelectSavedResume,
  uploadedFile,
  onUploadResumeFile,
  onClearUploadedFile,
  isUploadingResume,
  languageCode,
  onChangeLanguage,
  hasResumeContent,
  isStarting,
  onStartInterview,
}: InterviewSetupLobbyProps) {
  const [isDragging, setIsDragging] = useState(false);
  const langMeta = getInterviewLanguageMeta(languageCode);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploadingResume) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onUploadResumeFile(dropped);
  };

  return (
    <section
      aria-label="Pre-interview setup lobby"
      className="w-full rounded-2xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 p-4 sm:p-5 shadow-md"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 items-stretch">
        {/* Left: Resume Select or Upload */}
        <div className="md:col-span-7 flex flex-col justify-between gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-light-primary/12 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  description
                </span>
              </span>
              <div className="min-w-0">
                <h3 className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface leading-tight">
                  Select or Upload Resume
                </h3>
                <p className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Saved resume or PDF, DOCX, .tex, .txt
                </p>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Resume source"
              className="inline-flex rounded-lg border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container dark:bg-dark-surface-container p-0.5 shrink-0"
            >
              {(
                [
                  { id: 'saved', label: 'Saved', icon: 'folder_copy' },
                  { id: 'upload', label: 'Upload', icon: 'upload_file' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={sourceTab === tab.id}
                  onClick={() => onChangeSourceTab(tab.id)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-[11px] transition-all',
                    sourceTab === tab.id
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface',
                  )}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {sourceTab === 'saved' ? (
            resumes.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[108px] overflow-y-auto pr-0.5">
                {resumes.map((doc) => {
                  const active = selectedResumeId === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onSelectSavedResume(doc.id)}
                      className={cn(
                        'group text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-all',
                        active
                          ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/30 dark:bg-dark-primary-container/25 ring-1 ring-light-primary/30 shadow-xs'
                          : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low/40 dark:bg-dark-surface-container/35 hover:border-light-primary/60',
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            'w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors',
                            active
                              ? 'bg-light-primary/15 text-light-primary dark:text-dark-primary'
                              : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant',
                          )}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            article
                          </span>
                        </span>
                        <div className="min-w-0">
                          <div className="font-label text-label-sm font-medium truncate text-light-on-surface dark:text-dark-on-surface">
                            {doc.title}
                          </div>
                          <div className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {doc.entryFile || 'resume.tex'}
                          </div>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'material-symbols-outlined text-[16px] shrink-0 transition-opacity',
                          active
                            ? 'text-light-primary dark:text-dark-primary opacity-100'
                            : 'text-light-on-surface-variant/30 opacity-0 group-hover:opacity-60',
                        )}
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="min-h-[82px] rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant px-4 py-3 flex items-center justify-center text-center text-body-xs text-light-on-surface-variant">
                No saved resumes yet — switch to <strong className="mx-1">Upload</strong> to add a file.
              </div>
            )
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'min-h-[82px] rounded-xl border border-dashed px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors',
                isDragging
                  ? 'border-light-primary bg-light-primary-container/25 dark:border-dark-primary dark:bg-dark-primary-container/20'
                  : 'border-light-outline/80 dark:border-dark-outline/80 bg-light-surface-container-low/50 dark:bg-dark-surface-container/35',
              )}
            >
              {uploadedFile ? (
                <div className="flex items-center justify-between w-full gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        task
                      </span>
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
                  <Button variant="outline" size="sm" icon="close" onClick={onClearUploadedFile}>
                    Replace
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 min-w-0 text-left">
                    <span className="w-8 h-8 rounded-lg bg-light-primary/12 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        cloud_upload
                      </span>
                    </span>
                    <div className="min-w-0">
                      <div className="font-label text-label-sm font-medium truncate text-light-on-surface dark:text-dark-on-surface">
                        Drop resume here or browse
                      </div>
                      <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        PDF, DOCX, .tex, or .txt (max 5 MB)
                      </div>
                    </div>
                  </div>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm font-medium hover:opacity-95 shrink-0 transition-opacity">
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      folder_open
                    </span>
                    <span>{isUploadingResume ? 'Reading...' : 'Browse'}</span>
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
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Language Selector + Start Button */}
        <div className="md:col-span-5 md:border-l md:border-light-outline-variant/60 md:dark:border-dark-outline-variant/60 md:pl-5 pt-3 md:pt-0 border-t md:border-t-0 border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="interview-language-select"
              className="flex items-center gap-1.5 font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              <span
                className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                translate
              </span>
              <span>Interview Language</span>
            </label>

            <div className="relative">
              <select
                id="interview-language-select"
                value={languageCode}
                onChange={(e) => onChangeLanguage(e.target.value as InterviewerLangCode)}
                className="w-full appearance-none rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-light-surface dark:bg-dark-surface pl-3 pr-9 py-2 text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/15 focus:outline-none transition-all cursor-pointer"
              >
                {INTERVIEW_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <span
                className="pointer-events-none material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute right-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              >
                expand_more
              </span>
            </div>

            <span className="text-[11px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {langMeta.sampleGreetingHint}
            </span>
          </div>

          <Button
            variant="primary"
            icon={isStarting ? 'progress_activity' : 'play_arrow'}
            disabled={!hasResumeContent || isStarting || isUploadingResume}
            onClick={onStartInterview}
            className={cn(
              'w-full py-2.5 rounded-xl font-semibold text-label-md shadow-sm transition-all',
              isStarting && '[&>.material-symbols-outlined]:animate-spin',
              hasResumeContent && !isStarting && 'hover:shadow-md',
            )}
          >
            {isStarting ? 'Analyzing Resume & Starting...' : 'Start Interview'}
          </Button>
        </div>
      </div>
    </section>
  );
}

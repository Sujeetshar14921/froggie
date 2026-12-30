import { useState, type DragEvent } from 'react';
import { useFormContext } from 'react-hook-form';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useParseResumeUploadMutation } from '@/features/ats/api/atsApi';
import { useListResumesQuery } from '@/features/studio/api/studioApi';
import {
  setIsEditingInputs,
  setJobDescription,
  setResumeSourceMode,
  setSelectedResumeId,
  setUploadedResume,
} from '@/features/ats/store/atsSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type { AtsFormValues } from '@/features/ats/types';
import {
  DEFAULT_JOB_DESCRIPTION,
  detectTargetRoleFromJd,
} from '@/features/ats/utils/atsMatcher';
import { cn } from '@/shared/utils/cn';
import { DEFAULT_ENTRY_FILE } from '@/features/studio/utils/latexProject';
import { Button } from '@/shared/ui/Button';

interface AtsInputsPanelProps {
  onCheckMatch: () => void;
  isChecking: boolean;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return 'Uploaded';
  if (bytes < 1024) return `${bytes} B`;
  const kb = Math.round(bytes / 1024);
  return kb < 1024 ? `${kb} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

export function AtsInputsPanel({ onCheckMatch, isChecking }: AtsInputsPanelProps) {
  const dispatch = useAppDispatch();
  const {
    resumeSourceMode,
    selectedResumeId,
    uploadedFileName,
    uploadedFileSizeBytes,
    uploadErrorMessage,
    hasActiveAnalysis,
  } = useAppSelector((state) => state.ats);
  const { data: listedResumes = [] } = useListResumesQuery();

  const {
    register,
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<AtsFormValues>();

  const [parseUpload, { isLoading: isUploading }] = useParseResumeUploadMutation();
  const [isDragging, setIsDragging] = useState(false);

  const jdValue = watch('jobDescription') ?? '';
  const jdLength = jdValue.trim().length;
  const isShortJd = jdLength > 0 && jdLength < 80;
  const detectedRole = jdLength >= 15 ? detectTargetRoleFromJd(jdValue) : null;
  const isUnreadable = Boolean(uploadErrorMessage);

  const processUploadFile = async (file: File) => {
    try {
      const parsed = await parseUpload(file).unwrap();
      dispatch(
        setUploadedResume({
          fileName: parsed.fileName,
          fileSizeBytes: parsed.fileSizeBytes,
          extractedText: parsed.extractedText,
          errorMessage: null,
        }),
      );
      dispatch(showToast({ message: `Loaded ${parsed.fileName}`, variant: 'success' }));
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to parse uploaded resume.';
      dispatch(
        setUploadedResume({
          fileName: file.name,
          fileSizeBytes: file.size,
          extractedText: '',
          errorMessage: msg,
        }),
      );
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await processUploadFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processUploadFile(file);
    }
  };

  const handleLoadSampleJd = () => {
    setValue('jobDescription', DEFAULT_JOB_DESCRIPTION, { shouldValidate: true, shouldDirty: true });
    dispatch(setJobDescription(DEFAULT_JOB_DESCRIPTION));
  };

  const handleClearJd = () => {
    setValue('jobDescription', '', { shouldValidate: true, shouldDirty: true });
    dispatch(setJobDescription(''));
  };

  const activeDocSummary =
    listedResumes.find((r) => r.id === selectedResumeId) ?? listedResumes[0];
  const activeResumeSummary =
    resumeSourceMode === 'upload'
      ? uploadedFileName || 'No file selected'
      : activeDocSummary?.title || 'No resume selected';

  const canRunTest =
    !isChecking &&
    !isUploading &&
    !isUnreadable &&
    jdLength >= 80 &&
    (resumeSourceMode === 'existing'
      ? listedResumes.length > 0 && Boolean(activeDocSummary)
      : Boolean(uploadedFileName));

  return (
    <section
      aria-label="Resume and Job Description Inputs"
      className="flex flex-col gap-5"
    >
      {hasActiveAnalysis ? (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            icon="arrow_back"
            onClick={() => dispatch(setIsEditingInputs(false))}
          >
            Back to ATS Report
          </Button>
        </div>
      ) : null}

      {/* Clean 2-Column Workspace Setup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Card 1: Resume Selection */}
        <div className="lg:col-span-5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 sm:p-6 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              1. Resume
            </h2>

            <div
              role="tablist"
              aria-label="Resume source method"
              className="inline-flex p-0.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant gap-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={resumeSourceMode === 'existing'}
                onClick={() => dispatch(setResumeSourceMode('existing'))}
                className={cn(
                  'px-3 py-1 rounded-md font-label text-label-sm transition-colors',
                  resumeSourceMode === 'existing'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
                )}
              >
                Workspace
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={resumeSourceMode === 'upload'}
                onClick={() => dispatch(setResumeSourceMode('upload'))}
                className={cn(
                  'px-3 py-1 rounded-md font-label text-label-sm transition-colors',
                  resumeSourceMode === 'upload'
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
                )}
              >
                Upload
              </button>
            </div>
          </div>

          {resumeSourceMode === 'existing' ? (
            <div className="flex flex-col flex-1">
              <div
                className="flex flex-col gap-2 max-h-[275px] overflow-y-auto overscroll-contain pr-0.5"
                role="radiogroup"
                aria-label="Saved Froggie resumes"
              >
                {listedResumes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant p-6 text-center flex flex-col items-center gap-3">
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      No saved projects yet. Upload a resume file or create one in Studio.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      icon="upload_file"
                      onClick={() => dispatch(setResumeSourceMode('upload'))}
                    >
                      Upload Resume
                    </Button>
                  </div>
                ) : (
                  listedResumes.map((doc) => {
                    const isSelected = selectedResumeId === doc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setValue('resumeId', doc.id, { shouldDirty: true });
                          dispatch(setSelectedResumeId(doc.id));
                        }}
                        className={cn(
                          'w-full text-left rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-3 transition-colors',
                          isSelected
                            ? 'border-light-primary dark:border-dark-primary bg-light-secondary-container/35 dark:bg-dark-secondary-container/25'
                            : 'border-light-outline-variant/80 dark:border-dark-outline-variant bg-light-surface-container-low/40 dark:bg-dark-surface-container/40 hover:border-light-primary/60',
                        )}
                      >
                        <div className="min-w-0">
                          <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                            {doc.title}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {doc.entryFile || DEFAULT_ENTRY_FILE}
                            {doc.data.personal.headline ? ` • ${doc.data.personal.headline}` : ''}
                          </div>
                        </div>

                        <span
                          className={cn(
                            'material-symbols-outlined text-[20px] shrink-0',
                            isSelected
                              ? 'text-light-primary dark:text-dark-primary'
                              : 'text-light-outline/60 dark:text-dark-outline/60',
                          )}
                          aria-hidden="true"
                        >
                          {isSelected ? 'check_circle' : 'radio_button_unchecked'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              <input type="hidden" {...register('resumeId')} />
            </div>
          ) : (
            <div className="flex flex-col gap-3 flex-1">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={cn(
                  'cursor-pointer flex-1 min-h-[210px] rounded-xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center gap-2.5 transition-colors',
                  isDragging
                    ? 'border-light-primary bg-light-secondary-container/35 dark:border-dark-primary dark:bg-dark-secondary-container/30'
                    : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/50 dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary',
                )}
              >
                <div className="w-11 h-11 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    {isUploading ? 'hourglass_top' : 'cloud_upload'}
                  </span>
                </div>
                <div>
                  <div className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    {isUploading ? 'Reading resume file...' : 'Drop resume here or click to upload'}
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    PDF, DOCX, LaTeX (.tex), or TXT (max 5 MB)
                  </p>
                </div>
                <input
                  type="file"
                  accept=".pdf,.docx,.tex,.txt"
                  aria-label="Upload resume file"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {uploadedFileName && !isUnreadable ? (
                <div className="rounded-lg border border-light-primary/35 bg-light-secondary-container/30 dark:bg-dark-secondary-container/25 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                      description
                    </span>
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {uploadedFileName}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                      ({formatBytes(uploadedFileSizeBytes)})
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove uploaded resume"
                    onClick={() => dispatch(setUploadedResume(null))}
                    className="text-light-on-surface-variant hover:text-light-error dark:text-dark-on-surface-variant"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              ) : null}

              {isUnreadable ? (
                <div
                  role="alert"
                  className="rounded-lg border border-warning bg-warning-container text-on-warning-container px-3 py-2 text-body-sm flex items-start gap-2"
                >
                  <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                    warning
                  </span>
                  <span>{uploadErrorMessage}</span>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Card 2: Job Description */}
        <div className="lg:col-span-7 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 sm:p-6 flex flex-col gap-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              2. Job Description
            </h2>

            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" icon="bolt" onClick={handleLoadSampleJd}>
                Try Sample JD
              </Button>
              {jdLength > 0 ? (
                <Button variant="ghost" size="sm" onClick={handleClearJd}>
                  Clear
                </Button>
              ) : null}
            </div>
          </div>

          <textarea
            rows={9}
            aria-label="Job Description"
            aria-invalid={errors.jobDescription ? 'true' : undefined}
            placeholder="Paste the job description here (role, required skills, and responsibilities)..."
            className="w-full flex-1 min-h-[225px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/30 dark:bg-dark-surface-container p-3.5 font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary resize-y"
            {...register('jobDescription', {
              required: 'Paste a job description to check your ATS score.',
              onChange: (e) => dispatch(setJobDescription(e.target.value)),
            })}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 font-body text-body-sm">
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {jdLength} chars{detectedRole ? ` • ${detectedRole}` : ''}
            </span>
            <span
              className={cn(
                'font-label text-label-sm',
                jdLength >= 80
                  ? 'text-light-primary dark:text-dark-primary'
                  : isShortJd
                    ? 'text-warning'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
              )}
            >
              {jdLength >= 80 ? 'Ready to analyze' : `Add ${Math.max(0, 80 - jdLength)} more chars`}
            </span>
          </div>

          {errors.jobDescription ? (
            <div role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
              {errors.jobDescription.message}
            </div>
          ) : null}
        </div>
      </div>

      {/* Single Clean Launch Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-5 py-3.5">
        <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
          Comparing <strong className="text-light-on-surface dark:text-dark-on-surface">{activeResumeSummary}</strong>
          {detectedRole ? (
            <>
              {' '}for <strong className="text-light-on-surface dark:text-dark-on-surface">{detectedRole}</strong>
            </>
          ) : null}
        </div>

        <Button
          variant="primary"
          icon="fact_check"
          disabled={!canRunTest}
          onClick={onCheckMatch}
          className="w-full sm:w-auto px-6 py-2.5 shrink-0"
        >
          {isChecking ? 'Analyzing with AI...' : 'Analyze ATS Match'}
        </Button>
      </div>
    </section>
  );
}

import { useState } from 'react';
import {
  INTERVIEW_LANGUAGES,
  type InterviewerLangCode,
  getInterviewLanguageMeta,
} from '../../constants/interviewLanguages';
import type {
  InterviewChannelMode,
  InterviewDifficulty,
  PreparedInterviewPlan,
} from '../../types/interviewer';
import type { ResumeDocument } from '../../types/resume';
import { cn } from '../../utils/cn';
import { Button } from '../common/Button';

export type ResumeSourceTab = 'saved' | 'upload' | 'paste';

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
  pastedResumeText: string;
  onChangePastedText: (text: string) => void;
  targetRole: string;
  onChangeTargetRole: (role: string) => void;
  difficulty: InterviewDifficulty;
  onChangeDifficulty: (lvl: InterviewDifficulty) => void;
  languageCode: InterviewerLangCode;
  onChangeLanguage: (code: InterviewerLangCode) => void;
  channelMode: InterviewChannelMode;
  onChangeChannelMode: (mode: InterviewChannelMode) => void;
  proctoringEnabled: boolean;
  onToggleProctoring: () => void;
  hasResumeContent: boolean;
  isPreparing: boolean;
  preparedPlan: PreparedInterviewPlan | null;
  onPrepareInterview: () => void;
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
  pastedResumeText,
  onChangePastedText,
  targetRole,
  onChangeTargetRole,
  difficulty,
  onChangeDifficulty,
  languageCode,
  onChangeLanguage,
  channelMode,
  onChangeChannelMode,
  proctoringEnabled,
  onToggleProctoring,
  hasResumeContent,
  isPreparing,
  preparedPlan,
  onPrepareInterview,
  onStartInterview,
}: InterviewSetupLobbyProps) {
  const [showPreparedTopics, setShowPreparedTopics] = useState(true);
  const langMeta = getInterviewLanguageMeta(languageCode);
  const isAiReady = Boolean(preparedPlan) && !isPreparing && !isUploadingResume;

  return (
    <section
      aria-label="Pre-interview setup lobby"
      className="w-full rounded-2xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-6 shadow-sm flex flex-col gap-5"
    >
      {/* Step 1: Resume Selection / Upload / Paste */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              1. Select or Upload Resume
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              AI parses your resume first to craft your Personal Introduction &amp; Technical questions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Resume source options"
            className="inline-flex rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-0.5"
          >
            {(
              [
                { id: 'saved', label: 'Saved Resumes' },
                { id: 'upload', label: 'Upload File' },
                { id: 'paste', label: 'Paste Text' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sourceTab === tab.id}
                onClick={() => onChangeSourceTab(tab.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md font-label text-[11px] transition-colors',
                  sourceTab === tab.id
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {sourceTab === 'saved' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-0.5">
            {resumes.map((doc) => {
              const active = selectedResumeId === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSelectSavedResume(doc.id)}
                  className={cn(
                    'text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-all',
                    active
                      ? 'border-light-primary bg-light-primary-container/30 dark:bg-dark-primary-container/25 text-light-on-surface dark:text-dark-on-surface'
                      : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 hover:border-light-primary/60',
                  )}
                >
                  <div className="min-w-0">
                    <div className="font-label text-label-md truncate">{doc.title}</div>
                    <div className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {doc.entryFile || 'resume.tex'}
                    </div>
                  </div>
                  {active && (
                    <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0">
                      check_circle
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {sourceTab === 'upload' && (
          <div className="rounded-xl border border-dashed border-light-outline dark:border-dark-outline p-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-light-surface-container-low/60 dark:bg-dark-surface-container/40">
            {uploadedFile ? (
              <div className="flex items-center justify-between w-full gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="material-symbols-outlined text-[22px] text-light-primary shrink-0">
                    task
                  </span>
                  <div className="min-w-0">
                    <div className="font-label text-label-md truncate">{uploadedFile.fileName}</div>
                    <div className="font-body text-[11px] text-light-on-surface-variant">
                      {uploadedFile.extractedText.split(/\s+/).filter(Boolean).length} words parsed
                    </div>
                  </div>
                </div>
                <Button variant="outline" size="sm" icon="close" onClick={onClearUploadedFile}>
                  Replace
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2.5 text-left">
                  <span className="material-symbols-outlined text-[24px] text-light-primary shrink-0">
                    upload_file
                  </span>
                  <div>
                    <div className="font-label text-label-md">Upload your Resume</div>
                    <div className="font-body text-[11px] text-light-on-surface-variant">
                      Supports PDF, DOCX, .tex, or .txt up to 5 MB
                    </div>
                  </div>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 shrink-0">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    folder_open
                  </span>
                  <span>{isUploadingResume ? 'Reading file...' : 'Choose File'}</span>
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

        {sourceTab === 'paste' && (
          <div className="flex flex-col gap-1">
            <textarea
              rows={4}
              value={pastedResumeText}
              onChange={(e) => onChangePastedText(e.target.value)}
              placeholder="Paste your complete resume text (experience, skills, projects, education)..."
              className="w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none resize-y"
            />
            <span className="font-body text-[11px] text-light-on-surface-variant">
              {pastedResumeText.trim()
                ? `${pastedResumeText.trim().split(/\s+/).length} words ready for AI analysis`
                : 'Paste at least 20+ words from your resume'}
            </span>
          </div>
        )}
      </div>

      {/* Step 2: Language, Role, Level & Mode Configuration */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="interview-language-select"
            className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Interview Language (Voice + Questions)
          </label>
          <select
            id="interview-language-select"
            value={languageCode}
            onChange={(e) => onChangeLanguage(e.target.value as InterviewerLangCode)}
            className="w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
          >
            {INTERVIEW_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-light-on-surface-variant">{langMeta.sampleGreetingHint}</span>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="interview-target-role"
            className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Target Role
          </label>
          <input
            id="interview-target-role"
            type="text"
            value={targetRole}
            onChange={(e) => onChangeTargetRole(e.target.value)}
            placeholder="e.g. Full-Stack Engineer / Backend SDE"
            className="w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
          />
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            {(['junior', 'mid', 'senior'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => onChangeDifficulty(lvl)}
                className={cn(
                  'py-1 rounded-lg text-[11px] font-label capitalize border transition-colors',
                  difficulty === lvl
                    ? 'border-light-primary bg-light-primary text-light-on-primary'
                    : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 hover:bg-light-surface-container',
                )}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 px-3 py-2">
          <span className="font-label text-label-sm">Channel Mode</span>
          <div className="inline-flex rounded-lg bg-light-surface-container dark:bg-dark-surface-container p-0.5">
            <button
              type="button"
              onClick={() => onChangeChannelMode('voice-video')}
              className={cn(
                'px-2.5 py-1 rounded text-[11px] font-label transition-colors',
                channelMode === 'voice-video'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary font-semibold'
                  : 'text-light-on-surface-variant',
              )}
            >
              Voice + Video
            </button>
            <button
              type="button"
              onClick={() => onChangeChannelMode('text')}
              className={cn(
                'px-2.5 py-1 rounded text-[11px] font-label transition-colors',
                channelMode === 'text'
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary font-semibold'
                  : 'text-light-on-surface-variant',
              )}
            >
              Text Chat
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-light-outline-variant/70 dark:border-dark-outline-variant/70 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">
              shield_person
            </span>
            <span className="font-label text-label-sm">Anti-Cheat Motion Proctor</span>
          </div>
          <button
            type="button"
            onClick={onToggleProctoring}
            className={cn(
              'px-3 py-1 rounded-full text-[11px] font-label font-medium border transition-colors',
              proctoringEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-light-outline-variant text-light-on-surface-variant',
            )}
          >
            {proctoringEnabled ? 'Active' : 'Off'}
          </button>
        </div>
      </div>

      {/* Step 3: Parsed Resume Preview (shown once AI finishes analyzing) */}
      {isAiReady && preparedPlan && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/8 dark:bg-emerald-950/25 p-3.5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400">
                verified
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                AI Ready for {preparedPlan.resumeProfile.candidateName} ({preparedPlan.resumeProfile.headline})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowPreparedTopics((p) => !p)}
              className="text-[11px] font-label text-light-primary hover:underline"
            >
              {showPreparedTopics ? 'Hide plan' : 'Show plan'}
            </button>
          </div>

          {preparedPlan.resumeProfile.extractedSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {preparedPlan.resumeProfile.extractedSkills.slice(0, 8).map((skill) => (
                <span
                  key={skill}
                  className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant/60 text-[11px] font-label"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          {showPreparedTopics && (
            <div className="text-[11px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-1">
              <span>
                <strong>Interview Plan ({preparedPlan.questions.length} rounds • {langMeta.label}):</strong>{' '}
                {preparedPlan.questions.map((q) => `Q${q.index}: ${q.topic}`).join(' → ')}
              </span>
              {preparedPlan.resumeProfile.keyProjects.length > 0 && (
                <span>
                  <strong>Parsed Projects:</strong> {preparedPlan.resumeProfile.keyProjects.slice(0, 3).join(' • ')}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons: Analyze First -> Start Interview Activates */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <Button
          variant={isAiReady ? 'outline' : 'primary'}
          icon={isPreparing ? 'hourglass_top' : 'auto_awesome'}
          disabled={!hasResumeContent || isPreparing || isUploadingResume}
          onClick={onPrepareInterview}
          className="flex-1 py-2.5 rounded-xl"
        >
          {isPreparing
            ? 'Parsing Resume & Preparing Questions...'
            : isAiReady
              ? 'Re-analyze Resume & Questions'
              : '1. Analyze Resume & Prepare Questions'}
        </Button>

        <Button
          variant="primary"
          icon="play_arrow"
          disabled={!isAiReady}
          onClick={onStartInterview}
          title={
            isAiReady
              ? 'Click to begin your live AI interview'
              : 'Analyze your resume first so AI prepares questions before starting'
          }
          className={cn(
            'flex-1 py-2.5 rounded-xl font-semibold transition-all',
            isAiReady && 'shadow-md ring-2 ring-emerald-500/35',
          )}
        >
          2. Start Interview
        </Button>
      </div>
    </section>
  );
}

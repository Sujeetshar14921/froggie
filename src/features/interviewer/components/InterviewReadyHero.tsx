import type { ResumeDocument } from '@/features/studio/types/resume';
import { AiAnimatedOrb, type AiOrbState } from './AiAnimatedOrb';
import {
  InterviewSetupLobby,
  type ResumeSourceTab,
  type UploadedResumeState,
} from './InterviewSetupLobby';

interface InterviewReadyHeroProps {
  orbState: AiOrbState;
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

/**
 * Pre-interview ready state displaying AI orb branding, proctoring badges, and resume selection lobby.
 */
export function InterviewReadyHero({
  orbState,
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
}: InterviewReadyHeroProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col max-w-3xl w-full mx-auto gap-5 pt-20 sm:pt-10 lg:pt-4 pb-6 justify-center items-center">
      <div className="flex flex-col items-center text-center gap-3 max-w-xl">
        <AiAnimatedOrb state={orbState} size="md" />
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-sm sm:text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
            Start Your Resume-Based AI Interview
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Personalized questions tailored directly from your resume.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-[13px] text-light-primary dark:text-dark-primary">
              graphic_eq
            </span>
            Voice + Text
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-[13px] text-light-primary dark:text-dark-primary">
              shield
            </span>
            Proctored Trust Score
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-[13px] text-light-primary dark:text-dark-primary">
              insights
            </span>
            Instant Answer Coaching
          </span>
        </div>
      </div>

      <InterviewSetupLobby
        resumes={resumes}
        sourceTab={sourceTab}
        selectedResumeId={selectedResumeId}
        onSelectSavedResume={onSelectSavedResume}
        uploadedFile={uploadedFile}
        onUploadResumeFile={onUploadResumeFile}
        onClearUploadedFile={onClearUploadedFile}
        isUploadingResume={isUploadingResume}
        hasResumeContent={hasResumeContent}
        activeResumeTitle={activeResumeTitle}
        isStarting={isStarting}
        onStartInterview={onStartInterview}
      />
    </div>
  );
}

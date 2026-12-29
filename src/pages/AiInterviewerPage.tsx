import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { AiAnimatedOrb, type AiOrbState } from '../components/interviewer/AiAnimatedOrb';
import {
  InterviewSetupLobby,
  type ResumeSourceTab,
  type UploadedResumeState,
} from '../components/interviewer/InterviewSetupLobby';
import { InterviewTranscriptReport } from '../components/interviewer/InterviewTranscriptReport';
import { ProctorCameraPanel } from '../components/interviewer/ProctorCameraPanel';
import {
  INTERVIEW_LANGUAGES,
  getInterviewLanguageMeta,
  type InterviewerLangCode,
} from '../constants/interviewLanguages';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import { useInterviewerMedia } from '../hooks/useInterviewerMedia';
import {
  isAskingForAnswerOrHint,
  isNextQuestionVoiceCommand,
} from '../services/interviewerService';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useEvaluateInterviewTurnMutation,
  useGenerateInterviewQuestionsMutation,
} from '../store/api/aiApi';
import { extractPlainTextFromResume, useParseResumeUploadMutation } from '../store/api/atsApi';
import {
  useCreateResumeMutation,
  useListResumesQuery,
  useRecordInterviewSessionMutation,
} from '../store/api/resumeApi';
import { showToast } from '../store/slices/editorUiSlice';
import type {
  InterviewChannelMode,
  InterviewDifficulty,
  InterviewQuestionItem,
  InterviewSessionSummary,
  InterviewTranscriptEntry,
  InterviewTurnChannel,
  ProctorEventItem,
} from '../types/interviewer';
import { cn } from '../utils/cn';

type InterviewPhase = 'ready' | 'live' | 'completed';
type QuestionTurnState = 'awaiting-answer' | 'evaluated' | 'coached';

interface ActiveSessionConfig {
  resumeTitle: string;
  resumeCorpus: string;
  targetRole: string;
  difficulty: InterviewDifficulty;
  channelMode: InterviewChannelMode;
  proctoringEnabled: boolean;
  language: InterviewerLangCode;
  languageLabel: string;
}

function createTurnId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function AiInterviewerPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { present } = useAppSelector((state) => state.resumeHistory);
  const selectedModel = useAppSelector((state) => state.ai.selectedModel);

  const { data: savedResumes = [] } = useListResumesQuery();
  const [createResume, { isLoading: isCreatingResume }] = useCreateResumeMutation();
  const [parseUpload, { isLoading: isUploadingResume }] = useParseResumeUploadMutation();
  const [generateQuestions, { isLoading: isGeneratingQuestions }] =
    useGenerateInterviewQuestionsMutation();
  const [evaluateTurn, { isLoading: isEvaluating }] = useEvaluateInterviewTurnMutation();
  const [recordInterviewSession, { isLoading: isSavingSession }] =
    useRecordInterviewSessionMutation();

  const resumes = useMemo(
    () => (savedResumes.length > 0 ? savedResumes : [present]),
    [savedResumes, present],
  );
  const latexResumesCount = useMemo(
    () => resumes.filter((r) => (r.files?.length ?? 0) > 0).length,
    [resumes],
  );

  // Pre-Interview Setup State
  const [sourceTab, setSourceTab] = useState<ResumeSourceTab>('saved');
  const [selectedResumeId, setSelectedResumeId] = useState<string>(
    () => resumes[0]?.id ?? DEFAULT_RESUME_ID,
  );
  const [uploadedFile, setUploadedFile] = useState<UploadedResumeState | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const defaultDifficulty: InterviewDifficulty = 'mid';
  const defaultChannelMode: InterviewChannelMode = 'voice-video';
  const defaultProctoringEnabled = true;

  // Live Session State
  const [phase, setPhase] = useState<InterviewPhase>('ready');
  const [sessionConfig, setSessionConfig] = useState<ActiveSessionConfig | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [questionState, setQuestionState] = useState<QuestionTurnState>('awaiting-answer');
  const [showKeyHints, setShowKeyHints] = useState(false);
  const [latestFollowUp, setLatestFollowUp] = useState<string | null>(null);

  const [transcript, setTranscript] = useState<InterviewTranscriptEntry[]>([]);
  const [questionScores, setQuestionScores] = useState<Record<string, number>>({});
  const [coachedQuestionIds, setCoachedQuestionIds] = useState<Record<string, boolean>>({});
  const [weakTopics, setWeakTopics] = useState<string[]>([]);

  const [answerDraft, setAnswerDraft] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [completedSummary, setCompletedSummary] = useState<InterviewSessionSummary | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const activeSourceDoc = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) ?? resumes[0],
    [resumes, selectedResumeId],
  );

  const activeResumeContext = useMemo(() => {
    if (sourceTab === 'upload' && uploadedFile) {
      return {
        title: uploadedFile.fileName,
        corpus: uploadedFile.extractedText.trim(),
      };
    }
    if (activeSourceDoc) {
      return {
        title: activeSourceDoc.title,
        corpus: extractPlainTextFromResume(activeSourceDoc).trim(),
      };
    }
    return { title: 'Selected Resume', corpus: '' };
  }, [sourceTab, uploadedFile, activeSourceDoc]);

  const hasResumeContent = activeResumeContext.corpus.length >= 20;

  useEffect(() => {
    if (savedResumes.length > 0 && !savedResumes.some((r) => r.id === selectedResumeId)) {
      setSelectedResumeId(savedResumes[0].id);
    }
  }, [savedResumes, selectedResumeId]);

  useEffect(() => {
    document.title = 'AI Interviewer — Froggie AI Smart Studio';
  }, []);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [transcript.length, isEvaluating]);

  const currentQuestion = questions[currentIdx] ?? null;

  const submitCandidateTurnRef = useRef<
    (rawText: string, channel: InterviewTurnChannel, forceTeach?: boolean) => Promise<void>
  >(async () => {});

  const handleProctorWarning = useCallback(
    (ev: ProctorEventItem) => {
      dispatch(
        showToast({
          message: `Proctor Warning: ${ev.message}`,
          variant: ev.severity === 'critical' ? 'error' : 'warning',
        }),
      );
    },
    [dispatch],
  );

  const media = useInterviewerMedia({
    sessionActive: phase === 'live',
    proctoringEnabled: phase === 'live' ? Boolean(sessionConfig?.proctoringEnabled) : defaultProctoringEnabled,
    voiceConversationEnabled:
      phase === 'live' ? sessionConfig?.channelMode !== 'text' : true,
    isBusyThinking: isEvaluating || isSavingSession || isGeneratingQuestions,
    onFinalSpokenAnswer: (spoken) => {
      void submitCandidateTurnRef.current(spoken, 'voice', false);
    },
    onProctorWarning: handleProctorWarning,
  });

  // Auto-speak newest AI turn when Voice mode + autoSpeak are enabled
  const lastSpokenEntryIdRef = useRef<string>('');
  useEffect(() => {
    if (
      phase !== 'live' ||
      !sessionConfig ||
      sessionConfig.channelMode !== 'voice-video' ||
      !media.autoSpeak
    ) {
      return;
    }
    const latest = transcript[transcript.length - 1];
    if (
      latest &&
      (latest.speaker === 'interviewer' || latest.speaker === 'coach') &&
      latest.id !== lastSpokenEntryIdRef.current
    ) {
      lastSpokenEntryIdRef.current = latest.id;
      const speechText = latest.feedbackNote?.trim() || latest.text;
      media.speak(speechText);
    }
  }, [phase, sessionConfig, transcript, media]);

  const handleLanguageChange = (nextCode: InterviewerLangCode) => {
    media.setLang(nextCode);
    setSessionError(null);
    if (phase === 'live' && sessionConfig) {
      const nextMeta = getInterviewLanguageMeta(nextCode);
      setSessionConfig({
        ...sessionConfig,
        language: nextCode,
        languageLabel: nextMeta.promptLanguageName,
      });
      dispatch(
        showToast({
          message: `Switched interview language to ${nextMeta.label}`,
        }),
      );
    }
  };

  const handleUploadResumeFile = async (file: File) => {
    setSessionError(null);
    try {
      const parsed = await parseUpload(file).unwrap();
      setUploadedFile(parsed);
      setSourceTab('upload');
      dispatch(showToast({ message: `Loaded "${parsed.fileName}"`, variant: 'success' }));
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to parse uploaded resume.';
      setSessionError(msg);
      dispatch(showToast({ message: msg, variant: 'error' }));
    }
  };

  const handleStartInterview = useCallback(async () => {
    setSessionError(null);
    if (!hasResumeContent) {
      setSessionError('Please select a saved resume or upload a resume file first.');
      return;
    }

    const langMeta = getInterviewLanguageMeta(media.lang);
    const inferredRole =
      sourceTab === 'saved' && activeSourceDoc?.data.personal.headline?.trim()
        ? activeSourceDoc.data.personal.headline.trim()
        : 'Software Engineer';

    try {
      const plan = await generateQuestions({
        resumeTitle: activeResumeContext.title,
        resumeCorpus: activeResumeContext.corpus,
        targetRole: inferredRole,
        difficulty: defaultDifficulty,
        language: langMeta.code,
        languageLabel: langMeta.promptLanguageName,
        model: selectedModel,
      }).unwrap();

      if (plan.questions.length === 0) {
        setSessionError('AI could not prepare questions for this resume. Please retry.');
        return;
      }

      const nextConfig: ActiveSessionConfig = {
        resumeTitle: activeResumeContext.title,
        resumeCorpus: activeResumeContext.corpus,
        targetRole: plan.resumeProfile.headline?.trim() || inferredRole,
        difficulty: defaultDifficulty,
        channelMode: defaultChannelMode,
        proctoringEnabled: defaultProctoringEnabled,
        language: langMeta.code,
        languageLabel: langMeta.promptLanguageName,
      };

      media.resetProctorTelemetry();

      const firstQ = plan.questions[0];
      const openingCombinedText = `${plan.openingGreeting}\n\n${firstQ.prompt}`;

      setSessionConfig(nextConfig);
      setQuestions(plan.questions);
      setCurrentIdx(0);
      setQuestionState('awaiting-answer');
      setShowKeyHints(false);
      setLatestFollowUp(null);
      setQuestionScores({});
      setCoachedQuestionIds({});
      setWeakTopics([]);
      setAnswerDraft('');
      setPasteNotice(null);
      setSessionError(null);
      setCompletedSummary(null);
      lastSpokenEntryIdRef.current = '';

      setTranscript([
        {
          id: createTurnId('q'),
          questionId: firstQ.id,
          speaker: 'interviewer',
          channel: 'voice',
          text: openingCombinedText,
          timestamp: new Date().toISOString(),
          feedbackNote: openingCombinedText,
        },
      ]);
      setPhase('live');
    } catch (err) {
      setSessionError(
        err instanceof Error ? err.message : 'Unable to start AI interview right now.',
      );
    }
  }, [
    hasResumeContent,
    media,
    sourceTab,
    activeSourceDoc,
    generateQuestions,
    activeResumeContext.title,
    activeResumeContext.corpus,
    selectedModel,
  ]);

  const advanceToNextQuestion = useCallback(() => {
    if (!sessionConfig) return;
    const nextIdx = currentIdx + 1;
    if (nextIdx >= questions.length) return;

    const nextQuestion = questions[nextIdx];
    const aiChannel: InterviewTurnChannel =
      sessionConfig.channelMode === 'voice-video' ? 'voice' : 'text';

    setCurrentIdx(nextIdx);
    setQuestionState('awaiting-answer');
    setShowKeyHints(false);
    setLatestFollowUp(null);
    setAnswerDraft('');
    setPasteNotice(null);

    setTranscript((prev) => [
      ...prev,
      {
        id: createTurnId('q'),
        questionId: nextQuestion.id,
        speaker: 'interviewer',
        channel: aiChannel,
        text: nextQuestion.prompt,
        timestamp: new Date().toISOString(),
      },
    ]);
  }, [currentIdx, questions, sessionConfig]);

  const handleFinishSession = useCallback(async () => {
    if (!sessionConfig) return;

    media.stopListening();
    media.stopSpeaking();
    media.stopCamera();

    const evaluatedScores = Object.values(questionScores);
    const avgOutOf10 =
      evaluatedScores.length > 0
        ? evaluatedScores.reduce((acc, n) => acc + n, 0) / evaluatedScores.length
        : 0;

    const summary: InterviewSessionSummary = {
      id: createTurnId('session'),
      resumeTitle: sessionConfig.resumeTitle,
      targetRole: sessionConfig.targetRole,
      difficulty: sessionConfig.difficulty,
      language: sessionConfig.language,
      completedAt: new Date().toISOString(),
      overallScorePct: Math.round(avgOutOf10 * 10),
      integrityScorePct: sessionConfig.proctoringEnabled ? media.integrityScorePct : 100,
      answeredCount: Object.keys(questionScores).length,
      coachedCount: Object.keys(coachedQuestionIds).length,
      weakTopics,
      transcript,
      proctorEvents: media.proctorEvents,
    };

    try {
      await recordInterviewSession(summary).unwrap();
    } catch {
      // Analytics fallback handled locally
    }

    setCompletedSummary(summary);
    setPhase('completed');
    dispatch(showToast({ message: 'Transcript & score saved to your Growth Dashboard.' }));
  }, [
    sessionConfig,
    media,
    questionScores,
    coachedQuestionIds,
    weakTopics,
    transcript,
    recordInterviewSession,
    dispatch,
  ]);

  const submitCandidateTurn = useCallback(
    async (rawText: string, channel: InterviewTurnChannel, forceTeach = false) => {
      if (phase !== 'live' || !sessionConfig || !currentQuestion) return;

      const trimmed = rawText.trim();
      if (!forceTeach && !trimmed) {
        setSessionError('Speak or type your answer, or click "Teach Me Answer" if unsure.');
        return;
      }

      if (
        !forceTeach &&
        questionState !== 'awaiting-answer' &&
        isNextQuestionVoiceCommand(trimmed)
      ) {
        if (currentIdx + 1 < questions.length) {
          advanceToNextQuestion();
        } else {
          void handleFinishSession();
        }
        return;
      }

      setSessionError(null);
      media.stopListening();

      const wantsTeachOrSkip = forceTeach || isAskingForAnswerOrHint(trimmed);
      const displayCandidateText =
        trimmed ||
        "I don't know this answer yet — please teach me how to answer it well.";

      const candidateEntry: InterviewTranscriptEntry = {
        id: createTurnId('cand'),
        questionId: currentQuestion.id,
        speaker: 'candidate',
        channel,
        text: displayCandidateText,
        timestamp: new Date().toISOString(),
      };

      const nextTranscriptSnapshot = [...transcript, candidateEntry];
      setTranscript(nextTranscriptSnapshot);
      if (channel === 'text') {
        setAnswerDraft('');
      }

      try {
        const nextLangMeta = getInterviewLanguageMeta(media.lang);
        const result = await evaluateTurn({
          question: currentQuestion,
          candidateAnswer: displayCandidateText,
          resumeTitle: sessionConfig.resumeTitle,
          resumeCorpus: sessionConfig.resumeCorpus,
          difficulty: sessionConfig.difficulty,
          wantsTeachOrSkip,
          language: nextLangMeta.code,
          languageLabel: nextLangMeta.promptLanguageName,
          conversationHistory: nextTranscriptSnapshot.slice(-6).map((t) => ({
            speaker: t.speaker,
            text: t.text,
          })),
          nextQuestionPrompt: questions[currentIdx + 1]?.prompt,
          model: selectedModel,
        }).unwrap();

        const aiChannel: InterviewTurnChannel =
          sessionConfig.channelMode === 'voice-video' ? 'voice' : 'text';

        const aiReplyEntry: InterviewTranscriptEntry = {
          id: createTurnId('ai'),
          questionId: currentQuestion.id,
          speaker: result.speaker,
          channel: aiChannel,
          text: result.followUpQuestion
            ? `${result.writtenBreakdown}\n\nFollow-up: ${result.followUpQuestion}`
            : result.writtenBreakdown,
          timestamp: new Date().toISOString(),
          scoreOutOf10: result.scoreOutOf10,
          verdictLabel: result.verdictLabel,
          feedbackNote: result.followUpQuestion
            ? `${result.spokenFeedback} ${result.followUpQuestion}`
            : result.spokenFeedback,
        };

        setTranscript((prev) => [...prev, aiReplyEntry]);
        setLatestFollowUp(result.followUpQuestion ?? null);
        setQuestionState(result.taughtByAi ? 'coached' : 'evaluated');

        if (result.taughtByAi) {
          setCoachedQuestionIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
        } else {
          setQuestionScores((prev) => ({ ...prev, [currentQuestion.id]: result.scoreOutOf10 }));
        }

        if (result.weakTopic) {
          const topic = result.weakTopic;
          setWeakTopics((prev) => (prev.includes(topic) ? prev : [...prev, topic]));
        }
      } catch (err) {
        setSessionError(
          err instanceof Error
            ? err.message
            : 'Unable to evaluate answer right now. Please try again.',
        );
      }
    },
    [
      phase,
      sessionConfig,
      currentQuestion,
      questionState,
      currentIdx,
      questions,
      advanceToNextQuestion,
      handleFinishSession,
      media,
      transcript,
      evaluateTurn,
      selectedModel,
    ],
  );

  useEffect(() => {
    submitCandidateTurnRef.current = submitCandidateTurn;
  }, [submitCandidateTurn]);

  const handleComposerPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (phase === 'live' && sessionConfig?.proctoringEnabled) {
      media.reportPasteAttempt();
      setPasteNotice('External paste blocked & flagged by Anti-Cheat Proctor.');
      event.preventDefault();
    }
  };

  const handleCreateNewResume = async () => {
    try {
      const created = await createResume({ title: 'Untitled Resume', template: 'classic' }).unwrap();
      navigate(`/resume?id=${encodeURIComponent(created.id)}`);
    } catch {
      dispatch(showToast({ message: 'Failed to create resume.', variant: 'error' }));
    }
  };

  const handlePracticeAgain = () => {
    media.stopCamera();
    media.stopListening();
    media.stopSpeaking();
    media.resetProctorTelemetry();
    setPhase('ready');
    setCompletedSummary(null);
    setSessionConfig(null);
    setQuestions([]);
    setTranscript([]);
    setLatestFollowUp(null);
  };

  const activeDocId = resumes[0]?.id ?? DEFAULT_RESUME_ID;

  const orbState: AiOrbState =
    isGeneratingQuestions || isEvaluating
      ? 'thinking'
      : media.isListening
        ? 'listening'
        : media.isSpeaking
          ? 'speaking'
          : 'ready';

  const statusText =
    orbState === 'thinking'
      ? isGeneratingQuestions
        ? 'Parsing Resume...'
        : 'Thinking...'
      : orbState === 'listening'
        ? 'Listening...'
        : orbState === 'speaking'
          ? 'Speaking...'
          : phase === 'live'
            ? 'Your Turn'
            : 'Ready';

  return (
    <div className="min-h-screen w-full bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex">
      <DashboardSidebar
        activeTab="all"
        totalResumes={resumes.length}
        latexResumesCount={latexResumesCount}
        activeResumeId={activeDocId}
        onCreateNew={() => void handleCreateNewResume()}
        isCreating={isCreatingResume}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="relative flex-1 min-w-0 flex flex-col w-full px-4 sm:px-6 py-4 gap-3">
        {/* Top Header */}
        <header
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40',
            phase !== 'completed' && 'pr-[196px] sm:pr-64',
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="lg:hidden w-9 h-9 rounded-full border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>

            <h1 className="font-headline text-title-lg font-medium truncate">
              Froggie AI Interviewer
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-label bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              <span>{statusText}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {phase === 'live' && (
              <Button
                variant="danger"
                size="sm"
                icon="stop_circle"
                disabled={isSavingSession}
                onClick={handleFinishSession}
                className="rounded-full"
              >
                {isSavingSession ? 'Saving...' : 'End & Transcript'}
              </Button>
            )}

            {phase === 'completed' && (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant text-label-md font-label hover:bg-light-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Dashboard</span>
              </Link>
            )}
          </div>
        </header>

        {/* Top-Right Camera & Motion Proctor HUD */}
        {phase !== 'completed' && (
          <div className="fixed top-2.5 right-2.5 sm:top-3 sm:right-3 z-40 w-[184px] sm:w-60">
            <ProctorCameraPanel
              proctoringEnabled={phase === 'live' ? Boolean(sessionConfig?.proctoringEnabled) : defaultProctoringEnabled}
              cameraStatus={media.cameraStatus}
              cameraError={media.cameraError}
              cameraVisibilityOk={media.cameraVisibilityOk}
              faceStatus={media.faceStatus}
              motionLevelPct={media.motionLevelPct}
              integrityScorePct={media.integrityScorePct}
              proctorEvents={media.proctorEvents}
              activeWarningAlert={media.activeWarningAlert}
              onDismissWarning={media.dismissWarningAlert}
              attachVideoElement={media.attachVideoElement}
              onRetryCamera={() => void media.startCamera()}
            />
          </div>
        )}

        {sessionError && (
          <div
            role="alert"
            className="max-w-2xl mx-auto w-full rounded-xl bg-light-error-container/60 dark:bg-dark-error-container/40 px-4 py-2 text-body-sm text-light-on-error-container dark:text-dark-on-error-container flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
              error
            </span>
            <span>{sessionError}</span>
          </div>
        )}

        <ErrorBoundary title="AI Interviewer module encountered an error">
          {phase === 'ready' ? (
            <div className="flex-1 min-h-0 flex flex-col max-w-3xl w-full mx-auto gap-5 pt-20 sm:pt-10 lg:pt-4 pb-6 justify-center items-center">
              <div className="flex flex-col items-center text-center gap-3 max-w-xl">
                <AiAnimatedOrb state={orbState} size="md" />
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-headline-sm sm:text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Start Your Resume-Based AI Interview
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Personalized questions tailored directly from your resume in your chosen language.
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
                onChangeSourceTab={(tab) => {
                  setSourceTab(tab);
                  setSessionError(null);
                }}
                selectedResumeId={selectedResumeId}
                onSelectSavedResume={(id) => {
                  setSelectedResumeId(id);
                  setSessionError(null);
                }}
                uploadedFile={uploadedFile}
                onUploadResumeFile={(f) => void handleUploadResumeFile(f)}
                onClearUploadedFile={() => {
                  setUploadedFile(null);
                  setSessionError(null);
                }}
                isUploadingResume={isUploadingResume}
                languageCode={media.lang}
                onChangeLanguage={handleLanguageChange}
                hasResumeContent={hasResumeContent}
                isStarting={isGeneratingQuestions}
                onStartInterview={() => void handleStartInterview()}
              />
            </div>
          ) : phase === 'live' ? (
            <div className="flex-1 min-h-0 flex flex-col max-w-2xl w-full mx-auto gap-4 py-2 justify-between">
              {/* Immediate Live Stage Proctor Warning Banner */}
              {media.activeWarningAlert && sessionConfig?.proctoringEnabled && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className={cn(
                    'rounded-xl px-4 py-2.5 border shadow-sm flex items-center justify-between gap-2 text-body-sm',
                    media.activeWarningAlert.severity === 'critical'
                      ? 'bg-rose-600 text-white border-rose-400'
                      : 'bg-amber-500/95 text-neutral-950 border-amber-300',
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                      gpp_maybe
                    </span>
                    <span className="font-label font-semibold truncate">
                      Proctor Alert: {media.activeWarningAlert.message}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={media.dismissWarningAlert}
                    className="shrink-0 font-label text-[11px] underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* AI Assistant Orb + Current Question Header */}
              <section
                aria-label="Animated AI Assistant"
                className="flex flex-col items-center text-center gap-2.5 px-2 lg:pr-56 2xl:pr-0"
              >
                <AiAnimatedOrb state={orbState} size="md" />

                {currentQuestion && (
                  <div
                    className="w-full flex flex-col items-center gap-2 select-none"
                    onCopy={(e) => {
                      if (sessionConfig?.proctoringEnabled) {
                        e.preventDefault();
                        dispatch(
                          showToast({
                            message: 'Copying interview questions is disabled while Proctor is ON.',
                            variant: 'warning',
                          }),
                        );
                      }
                    }}
                  >
                    <div className="flex items-center gap-2 flex-wrap justify-center">
                      <div
                        className="flex items-center gap-1"
                        aria-label={`Question ${currentIdx + 1} of ${questions.length}`}
                      >
                        {questions.map((q, idx) => {
                          const done =
                            typeof questionScores[q.id] === 'number' ||
                            Boolean(coachedQuestionIds[q.id]);
                          const active = idx === currentIdx;
                          return (
                            <span
                              key={q.id}
                              title={`Q${idx + 1}: ${q.topic}`}
                              className={cn(
                                'h-1.5 rounded-full transition-all',
                                active
                                  ? 'w-5 bg-light-primary dark:bg-dark-primary'
                                  : done
                                    ? 'w-2 bg-emerald-500'
                                    : 'w-2 bg-light-outline-variant dark:bg-dark-outline-variant',
                              )}
                            />
                          );
                        })}
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-light-primary-container/45 text-light-on-primary-container text-[11px] font-label">
                        Q{currentIdx + 1}/{questions.length} • {currentQuestion.category}
                      </span>
                      <span className="text-[11px] font-label text-light-primary dark:text-dark-primary">
                        {currentQuestion.topic}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowKeyHints((prev) => !prev)}
                        className="px-2 py-0.5 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 text-[11px] font-label text-light-on-surface-variant hover:text-light-on-surface"
                      >
                        {showKeyHints ? 'Hide Hints' : 'Hints'}
                      </button>
                      <button
                        type="button"
                        onClick={() => media.speak(currentQuestion.prompt)}
                        title="Replay spoken question"
                        className="w-6 h-6 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center text-light-primary hover:bg-light-surface-container"
                      >
                        <span className="material-symbols-outlined text-[14px]">volume_up</span>
                      </button>
                    </div>

                    <p className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface leading-snug">
                      {currentQuestion.prompt}
                    </p>

                    {showKeyHints && (
                      <div className="flex flex-wrap justify-center gap-1.5 pt-0.5">
                        {currentQuestion.idealKeyPoints.map((pt) => (
                          <span
                            key={pt}
                            className="px-2.5 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-[11px] border border-light-outline-variant/50 dark:border-dark-outline-variant/50"
                          >
                            {pt}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        icon="school"
                        disabled={isEvaluating}
                        onClick={() =>
                          void submitCandidateTurn(
                            answerDraft.trim() || "I don't know this answer — please teach me.",
                            'text',
                            true,
                          )
                        }
                        className="rounded-full"
                      >
                        Don&apos;t Know — Teach Me
                      </Button>

                      {questionState !== 'awaiting-answer' && (
                        currentIdx + 1 < questions.length ? (
                          <Button
                            variant="primary"
                            size="sm"
                            icon="arrow_forward"
                            onClick={advanceToNextQuestion}
                            className="rounded-full"
                          >
                            Next Question
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            icon="task_alt"
                            onClick={handleFinishSession}
                            className="rounded-full"
                          >
                            Finish &amp; Transcript
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Conversation Transcript */}
              <section
                aria-label="Interview dialogue"
                className="w-full flex-1 min-h-0 max-h-[320px] overflow-y-auto overscroll-contain flex flex-col gap-3 px-1 py-1"
              >
                {transcript.map((entry) => {
                  const isCandidate = entry.speaker === 'candidate';
                  const isCoach = entry.speaker === 'coach';

                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        'rounded-2xl px-4 py-2.5 text-body-sm max-w-[86%]',
                        isCandidate
                          ? 'self-end bg-light-primary text-light-on-primary shadow-xs'
                          : isCoach
                            ? 'self-start bg-emerald-500/10 border border-emerald-500/30 text-light-on-surface dark:text-dark-on-surface'
                            : 'self-start bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 text-light-on-surface dark:text-dark-on-surface',
                      )}
                    >
                      <div className="flex items-center justify-between gap-3 mb-0.5">
                        <span className="text-[10px] font-label font-semibold uppercase tracking-wider opacity-75">
                          {isCandidate
                            ? `You (${entry.channel})`
                            : isCoach
                              ? 'AI Coach — Ideal Answer'
                              : 'AI Interviewer'}
                        </span>
                        {typeof entry.scoreOutOf10 === 'number' && !isCoach && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-label font-semibold bg-light-surface/90 dark:bg-dark-surface/90 text-light-on-surface dark:text-dark-on-surface">
                            {entry.scoreOutOf10}/10 • {entry.verdictLabel}
                          </span>
                        )}
                      </div>
                      <p className="whitespace-pre-line leading-relaxed">{entry.text}</p>
                    </div>
                  );
                })}

                {media.interimText && (
                  <div className="self-end rounded-2xl px-3.5 py-2 text-body-sm italic bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant border border-dashed border-light-primary/50">
                    &ldquo;{media.interimText}&rdquo;
                  </div>
                )}

                {isEvaluating && (
                  <div className="self-start rounded-2xl px-4 py-2 text-body-sm bg-light-surface-container-low dark:bg-dark-surface-container flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px] animate-spin text-light-primary" aria-hidden="true">
                      progress_activity
                    </span>
                    <span>Evaluating response...</span>
                  </div>
                )}

                <div ref={transcriptEndRef} />
              </section>

              {/* Answer Input Bar (Voice / Multi-Language / Text) */}
              <section
                aria-label="Interview response composer"
                className="relative w-full rounded-[24px] border border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-4 pt-3 pb-2.5 shadow-[0_6px_24px_-6px_rgba(23,29,22,0.08)] focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-2 focus-within:ring-light-primary/15 flex flex-col gap-2 transition-all"
              >
                {(media.voiceError || pasteNotice) && (
                  <div className="flex flex-col gap-0.5">
                    {media.voiceError && (
                      <p role="alert" className="text-[11px] text-warning font-body">
                        {media.voiceError}
                      </p>
                    )}
                    {pasteNotice && (
                      <p role="alert" className="text-[11px] text-light-error dark:text-dark-error font-body">
                        {pasteNotice}
                      </p>
                    )}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={answerDraft}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !isEvaluating) {
                      e.preventDefault();
                      void submitCandidateTurn(answerDraft, 'text', false);
                    }
                  }}
                  onPaste={handleComposerPaste}
                  disabled={isEvaluating}
                  placeholder={
                    latestFollowUp
                      ? `Reply to follow-up: "${latestFollowUp}" or click Next Question...`
                      : "Speak or type your answer (say 'teach me' if unsure)..."
                  }
                  className="w-full border-0 ring-0 focus:border-0 focus:ring-0 focus:outline-none shadow-none bg-transparent p-0 min-h-[44px] max-h-32 text-body-md leading-relaxed resize-none placeholder:text-light-on-surface-variant/60"
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Switch interview language"
                      value={media.lang}
                      onChange={(e) => handleLanguageChange(e.target.value as InterviewerLangCode)}
                      className="h-8 px-2.5 rounded-full border border-light-outline-variant/75 dark:border-dark-outline-variant/75 bg-light-surface dark:bg-dark-surface text-[11px] font-label font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary focus:outline-none"
                    >
                      {INTERVIEW_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.shortCode} • {l.label}
                        </option>
                      ))}
                    </select>

                    {media.isTtsSupported && (
                      <button
                        type="button"
                        onClick={() => media.setAutoSpeak((prev) => !prev)}
                        title="Toggle AI Spoken Voice"
                        className={cn(
                          'w-8 h-8 rounded-full border flex items-center justify-center transition-colors',
                          media.autoSpeak
                            ? 'border-light-primary/60 text-light-primary bg-light-primary-container/20'
                            : 'border-light-outline-variant/75 text-light-on-surface-variant',
                        )}
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {media.autoSpeak ? 'volume_up' : 'volume_off'}
                        </span>
                      </button>
                    )}

                    {media.isSpeaking && (
                      <button
                        type="button"
                        onClick={media.stopSpeaking}
                        className="h-8 px-2.5 rounded-full text-[11px] font-label border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container"
                      >
                        Mute
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {media.isSpeechSupported && (
                      <button
                        type="button"
                        disabled={isEvaluating}
                        onClick={() => {
                          if (media.isListening) {
                            media.stopListening();
                          } else {
                            media.startListening();
                          }
                        }}
                        className={cn(
                          'h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-label-sm font-label transition-colors',
                          media.isListening
                            ? 'bg-light-error text-light-on-error animate-pulse'
                            : 'bg-light-secondary-container/70 text-light-on-secondary-container hover:bg-light-secondary-container',
                        )}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {media.isListening ? 'mic_off' : 'mic'}
                        </span>
                        <span>{media.isListening ? 'Stop' : 'Speak'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="Send answer"
                      disabled={isEvaluating}
                      onClick={() => void submitCandidateTurn(answerDraft, 'text', false)}
                      className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center hover:opacity-95 disabled:opacity-60 transition-opacity shrink-0"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {isEvaluating ? 'hourglass_top' : 'arrow_upward'}
                      </span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          ) : completedSummary ? (
            <div className="max-w-5xl w-full mx-auto">
              <InterviewTranscriptReport
                session={completedSummary}
                onPracticeAgain={handlePracticeAgain}
              />
            </div>
          ) : null}
        </ErrorBoundary>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';
import { useFloatingDragPosition } from '@/shared/hooks/useFloatingDragPosition';
import { subscribePageCommands, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import { Button } from '@/shared/ui/Button';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import type { AiOrbState } from '@/features/interviewer/components/AiAnimatedOrb';
import {
  InterviewLiveSession,
  type QuestionTurnState,
} from '@/features/interviewer/components/InterviewLiveSession';
import { InterviewReadyHero } from '@/features/interviewer/components/InterviewReadyHero';
import type {
  ResumeSourceTab,
  UploadedResumeState,
} from '@/features/interviewer/components/InterviewSetupLobby';
import { InterviewTranscriptReport } from '@/features/interviewer/components/InterviewTranscriptReport';
import { ProctorCameraPanel } from '@/features/interviewer/components/ProctorCameraPanel';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import {
  getInterviewLanguageMeta,
  getSavedAiLanguage,
  getSavedAiVoiceCountry,
  getSavedAiVoiceGender,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { useInterviewerMedia } from '@/features/interviewer/hooks/useInterviewerMedia';
import {
  isAskingForAnswerOrHint,
  isNextQuestionVoiceCommand,
} from '@/features/interviewer/api/interviewerService';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useEvaluateInterviewTurnMutation, useGenerateInterviewQuestionsMutation } from '@/features/interviewer/api/interviewerApi';
import { extractPlainTextFromResume, useParseResumeUploadMutation } from '@/features/ats/api/atsApi';
import { useListResumesQuery } from '@/features/studio/api/studioApi';
import { useRecordInterviewSessionMutation } from '@/features/dashboard/api/analyticsApi';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type {
  InterviewChannelMode,
  InterviewDifficulty,
  InterviewQuestionItem,
  InterviewSessionSummary,
  InterviewTranscriptEntry,
  InterviewTurnChannel,
  ProctorEventItem,
} from '@/features/interviewer/types';
import { cn } from '@/shared/utils/cn';

type InterviewPhase = 'ready' | 'live' | 'completed';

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
  const [searchParams] = useSearchParams();
  const urlResumeId = searchParams.get('resumeId')?.trim() || '';
  const urlAutoStart = searchParams.get('autostart') === '1';

  const { present } = useAppSelector((state) => state.resumeHistory);
  const selectedModel = useAppSelector((state) => state.ai.selectedModel);

  const { data: savedResumes = [] } = useListResumesQuery();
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

  // Pre-Interview Setup State
  const [sourceTab, setSourceTab] = useState<ResumeSourceTab>('saved');
  const [selectedResumeId, setSelectedResumeId] = useState<string>(
    () => urlResumeId || resumes[0]?.id || DEFAULT_RESUME_ID,
  );
  const [uploadedFile, setUploadedFile] = useState<UploadedResumeState | null>(null);
  const autoStartedParamRef = useRef(false);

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
    if (urlResumeId && savedResumes.some((r) => r.id === urlResumeId)) {
      setSelectedResumeId(urlResumeId);
      setSourceTab('saved');
      return;
    }
    if (savedResumes.length > 0 && !savedResumes.some((r) => r.id === selectedResumeId)) {
      setSelectedResumeId(savedResumes[0].id);
    }
  }, [savedResumes, selectedResumeId, urlResumeId]);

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

  const authUser = useAppSelector((state) => state.auth.user);
  const preferredAiLanguage = getSavedAiLanguage(authUser?.preferences?.aiLanguage);
  const preferredVoiceCountry = getSavedAiVoiceCountry(authUser?.preferences?.aiVoiceCountry);
  const preferredVoiceGender = getSavedAiVoiceGender(authUser?.preferences?.aiVoiceGender);

  const media = useInterviewerMedia({
    initialLang: preferredAiLanguage,
    initialCountry: preferredVoiceCountry,
    initialGender: preferredVoiceGender,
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

  const proctorDrag = useFloatingDragPosition({
    anchor: 'top-right',
    storageKey: STORAGE_KEYS.proctorPanelPos,
    margin: 10,
  });

  useLayoutEffect(() => {
    proctorDrag.reclampToViewport();
  }, [
    phase,
    media.cameraStatus,
    media.activeWarningAlert,
    media.proctorEvents.length,
    proctorDrag.reclampToViewport,
  ]);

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
        voiceCountry: preferredVoiceCountry,
        voiceGender: preferredVoiceGender,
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

  useEffect(() => {
    if (!urlAutoStart || autoStartedParamRef.current || phase !== 'ready' || isGeneratingQuestions) {
      return;
    }
    if (urlResumeId && savedResumes.length === 0) return;
    if (!hasResumeContent) return;
    autoStartedParamRef.current = true;
    void handleStartInterview();
  }, [
    urlAutoStart,
    urlResumeId,
    savedResumes.length,
    phase,
    isGeneratingQuestions,
    hasResumeContent,
    handleStartInterview,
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
          voiceCountry: preferredVoiceCountry,
          voiceGender: preferredVoiceGender,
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

  const interviewerCmdRef = useRef<
    (cmd: Extract<FroggiePageCommand, { scope: 'interviewer' }>) => void
  >(() => {});
  interviewerCmdRef.current = (cmd) => {
    if (cmd.action === 'start' && phase === 'ready' && !isGeneratingQuestions) {
      void handleStartInterview();
    } else if (cmd.action === 'finish' && phase === 'live') {
      void handleFinishSession();
    } else if (cmd.action === 'next_question' && phase === 'live') {
      if (currentIdx + 1 < questions.length) {
        advanceToNextQuestion();
      } else {
        void handleFinishSession();
      }
    } else if (cmd.action === 'teach_me' && phase === 'live') {
      void submitCandidateTurn(
        answerDraft.trim() || "I don't know this answer — please teach me.",
        'text',
        true,
      );
    } else if (cmd.action === 'toggle_hints' && phase === 'live') {
      setShowKeyHints((prev) => !prev);
    } else if (cmd.action === 'repeat_question' && phase === 'live' && currentQuestion) {
      media.speak(currentQuestion.prompt);
    } else if (cmd.action === 'practice_again') {
      handlePracticeAgain();
    } else if (cmd.action === 'enable_camera') {
      void media.startCamera();
    } else if (cmd.action === 'stop_camera') {
      media.stopCamera();
    } else if (cmd.action === 'mute') {
      media.stopSpeaking();
      media.setAutoSpeak(false);
    } else if (cmd.action === 'unmute') {
      media.setAutoSpeak(true);
    } else if (cmd.action === 'select_resume') {
      const q = cmd.query.trim().toLowerCase();
      const match =
        resumes.find((r) => r.title.toLowerCase() === q) ??
        resumes.find((r) => r.title.toLowerCase().includes(q));
      if (match) {
        setSelectedResumeId(match.id);
        setSourceTab('saved');
      }
    }
  };

  useEffect(() => {
    return subscribePageCommands('interviewer', (cmd) => interviewerCmdRef.current(cmd));
  }, []);

  const handleComposerPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (phase === 'live' && sessionConfig?.proctoringEnabled) {
      media.reportPasteAttempt();
      setPasteNotice('External paste blocked & flagged by Anti-Cheat Proctor.');
      event.preventDefault();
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
    <WorkspaceShell
      activeResumeId={activeDocId}
      rightReserveClassName={phase !== 'completed' ? 'pr-[196px] sm:pr-64' : undefined}
    >
      <div className="relative flex-1 min-w-0 w-full flex flex-col gap-3">
        {/* Top Header */}
        <header
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40',
            phase !== 'completed' && 'pr-[196px] sm:pr-64',
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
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

        {/* Top-Right Camera & Motion Proctor HUD (Movable Drag & Drop) */}
        {phase !== 'completed' && (
          <div
            ref={proctorDrag.containerRef}
            style={proctorDrag.style}
            onClickCapture={proctorDrag.suppressClickIfDragged}
            className="fixed top-2.5 right-2.5 sm:top-3 sm:right-3 z-40 w-[184px] sm:w-60"
          >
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
              isDragging={proctorDrag.isDragging}
              onDragPointerDown={(e) => proctorDrag.startDrag(e)}
              onResetPosition={proctorDrag.resetPosition}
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
            <InterviewReadyHero
              orbState={orbState}
              resumes={resumes}
              sourceTab={sourceTab}
              selectedResumeId={selectedResumeId}
              onSelectSavedResume={(id) => {
                setSelectedResumeId(id);
                setSourceTab('saved');
                setUploadedFile(null);
                setSessionError(null);
              }}
              uploadedFile={uploadedFile}
              onUploadResumeFile={(f) => void handleUploadResumeFile(f)}
              onClearUploadedFile={() => {
                setUploadedFile(null);
                setSourceTab('saved');
                setSessionError(null);
              }}
              isUploadingResume={isUploadingResume}
              hasResumeContent={hasResumeContent}
              activeResumeTitle={activeResumeContext.title}
              isStarting={isGeneratingQuestions}
              onStartInterview={() => void handleStartInterview()}
            />
          ) : phase === 'live' ? (
            <InterviewLiveSession
              orbState={orbState}
              proctoringEnabled={Boolean(sessionConfig?.proctoringEnabled)}
              activeWarningAlert={media.activeWarningAlert}
              onDismissWarningAlert={media.dismissWarningAlert}
              questions={questions}
              currentIdx={currentIdx}
              currentQuestion={currentQuestion}
              questionScores={questionScores}
              coachedQuestionIds={coachedQuestionIds}
              showKeyHints={showKeyHints}
              onToggleKeyHints={() => setShowKeyHints((prev) => !prev)}
              onSpeakQuestion={(prompt) => media.speak(prompt)}
              onBlockedQuestionCopy={() =>
                dispatch(
                  showToast({
                    message: 'Copying interview questions is disabled while Proctor is ON.',
                    variant: 'warning',
                  }),
                )
              }
              questionState={questionState}
              isEvaluating={isEvaluating}
              onRequestTeachOrSkip={() =>
                void submitCandidateTurn(
                  answerDraft.trim() || "I don't know this answer — please teach me.",
                  'text',
                  true,
                )
              }
              onAdvanceNext={advanceToNextQuestion}
              onFinishSession={handleFinishSession}
              transcript={transcript}
              interimText={media.interimText}
              transcriptEndRef={transcriptEndRef}
              answerDraft={answerDraft}
              onChangeAnswerDraft={setAnswerDraft}
              latestFollowUp={latestFollowUp}
              onSubmitAnswer={() => void submitCandidateTurn(answerDraft, 'text', false)}
              onComposerPaste={handleComposerPaste}
              voiceError={media.voiceError}
              pasteNotice={pasteNotice}
              isTtsSupported={media.isTtsSupported}
              autoSpeak={media.autoSpeak}
              onToggleAutoSpeak={() => media.setAutoSpeak((prev) => !prev)}
              isSpeaking={media.isSpeaking}
              onStopSpeaking={media.stopSpeaking}
              isSpeechSupported={media.isSpeechSupported}
              isListening={media.isListening}
              onStartListening={media.startListening}
              onStopListening={media.stopListening}
            />
          ) : completedSummary ? (
            <div className="w-full">
              <InterviewTranscriptReport
                session={completedSummary}
                onPracticeAgain={handlePracticeAgain}
              />
            </div>
          ) : null}
        </ErrorBoundary>
      </div>
    </WorkspaceShell>
  );
}

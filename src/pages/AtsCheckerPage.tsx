import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/common/AlertBanner';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { WorkspaceSkeleton } from '../components/common/LoadingOverlay';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { AtsInputsPanel } from '../components/ats/AtsInputsPanel';
import { AtsKeywordGrid } from '../components/ats/AtsKeywordGrid';
import { AtsMistakesPanel } from '../components/ats/AtsMistakesPanel';
import { AtsScoreOverview } from '../components/ats/AtsScoreOverview';
import { AtsSectionAuditPanel } from '../components/ats/AtsSectionAuditPanel';
import { AtsSuggestionsList } from '../components/ats/AtsSuggestionsList';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import { getAiBackendConfig } from '../services/aiService';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useFixAtsIssueWithAiMutation,
  useGenerateCoverLetterWithAiMutation,
  useTailorResumeWithAiMutation,
} from '../store/api/aiApi';
import { useCheckAtsMatchQuery } from '../store/api/atsApi';
import {
  useCreateCoverLetterDocMutation,
  useCreateCustomResumeDocMutation,
  useCreateResumeMutation,
  useExportResumeMutation,
  useGetResumeQuery,
  useListResumesQuery,
  useRecordPracticeActivityMutation,
  useSaveResumeMutation,
  useSaveResumeVersionMutation,
} from '../store/api/resumeApi';
import {
  markAtsMistakeFixed,
  markManyAtsMistakesFixed,
  resetAtsAiFixes,
} from '../store/slices/aiSlice';
import {
  acceptSuggestion,
  incrementSavedVersion,
  rejectSuggestion,
  setActiveResultTab,
  setAtsMobileTab,
  setBaselineScore,
  setIsEditingInputs,
  setJobDescription,
  setSelectedResumeId,
  startFreshAnalysis,
  triggerScoreDelta,
  updateUploadedText,
} from '../store/slices/atsSlice';
import { openGuestModal, showToast } from '../store/slices/editorUiSlice';
import { applyAtsFixToProject, hydrateResume, undo } from '../store/slices/resumeHistorySlice';
import type {
  AtsFormValues,
  AtsMistakeItem,
  AtsMobileTab,
  AtsResultSectionTab,
  AtsSuggestion,
} from '../types/ats';
import type { ExportFormat } from '../types/resume';
import {
  applySuggestionToResume,
  detectTargetRoleFromJd,
} from '../utils/atsMatcher';
import { cn } from '../utils/cn';
import { generateLatexFromResume } from '../utils/latexGenerator';
import { DEFAULT_ENTRY_FILE, resolveProjectSource } from '../utils/latexProject';

const LazyAtsPreviewPanel = lazy(() =>
  import('../components/ats/AtsPreviewPanel').then((m) => ({
    default: m.AtsPreviewPanel,
  })),
);

const LazyGuestAuthModal = lazy(() =>
  import('../components/resume/GuestAuthModal').then((m) => ({
    default: m.GuestAuthModal,
  })),
);

const MOBILE_TABS: Array<{ id: AtsMobileTab; label: string }> = [
  { id: 'inputs', label: 'Setup' },
  { id: 'results', label: 'AI Report' },
  { id: 'recruiter', label: 'Parser' },
];

export function AtsCheckerPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { guestModalOpen } = useAppSelector((state) => state.editorUi);
  const { selectedModel, fixedMistakeIds } = useAppSelector((state) => state.ai);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const { present, past } = useAppSelector((state) => state.resumeHistory);
  const [fixAtsIssueWithAi] = useFixAtsIssueWithAiMutation();
  const [tailorWithAi, { isLoading: isTailoringCopy }] = useTailorResumeWithAiMutation();
  const [generateAiCoverLetter, { isLoading: isGeneratingAiCover }] =
    useGenerateCoverLetterWithAiMutation();
  const [createResume, { isLoading: isCreatingResume }] = useCreateResumeMutation();
  const [saveCustomDoc] = useCreateCustomResumeDocMutation();
  const [saveResume] = useSaveResumeMutation();
  const [saveResumeVersion] = useSaveResumeVersionMutation();
  const [createCoverLetterDoc, { isLoading: isSavingCoverDoc }] = useCreateCoverLetterDocMutation();
  const [recordPracticeActivity] = useRecordPracticeActivityMutation();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [fixingMistakeId, setFixingMistakeId] = useState<string | null>(null);
  const [optimizingSuggestionId, setOptimizingSuggestionId] = useState<string | null>(null);
  const [fixingKeywordTerm, setFixingKeywordTerm] = useState<string | null>(null);
  const [isOptimizingAll, setIsOptimizingAll] = useState(false);
  const [lastAiSummary, setLastAiSummary] = useState<string | null>(null);
  const [tailoredCopyBanner, setTailoredCopyBanner] = useState<{
    docId: string;
    entryFile: string;
    title: string;
    targetRole: string;
    changesSummary: string[];
    estimatedScoreLiftPct: number;
    model: string;
  } | null>(null);
  const [generatedCoverBanner, setGeneratedCoverBanner] = useState<{
    docId: string;
    title: string;
    targetRole: string;
    plainText: string;
    referralMessage: string;
    model: string;
  } | null>(null);
  const isGeneratingCover = isGeneratingAiCover || isSavingCoverDoc;
  const aiConfig = getAiBackendConfig();
  const {
    resumeSourceMode,
    mobileTab,
    activeResultTab,
    selectedResumeId,
    uploadedFileName,
    uploadedExtractedText,
    uploadErrorMessage,
    jobDescription,
    hasActiveAnalysis,
    isEditingInputs,
    acceptedSuggestionIds,
    rejectedSuggestionIds,
    baselineScore,
    showScoreDelta,
  } = useAppSelector((state) => state.ats);

  const { data: cachedResume } = useGetResumeQuery(DEFAULT_RESUME_ID);
  const { data: savedResumes = [] } = useListResumesQuery();
  const [exportResume, { isLoading: isExporting }] = useExportResumeMutation();
  const hydratedRef = useRef(false);

  const methods = useForm<AtsFormValues>({
    defaultValues: {
      resumeId: selectedResumeId,
      jobDescription,
    },
    mode: 'onChange',
  });

  useEffect(() => {
    document.title = 'Froggie AI ATS Checker';
  }, []);

  useEffect(() => {
    if (cachedResume && !hydratedRef.current && past.length === 0) {
      hydratedRef.current = true;
      dispatch(hydrateResume(cachedResume));
    }
  }, [cachedResume, dispatch, past.length]);

  useEffect(() => {
    methods.reset({
      resumeId: selectedResumeId,
      jobDescription,
    });
  }, [selectedResumeId, jobDescription, methods]);

  useEffect(() => {
    if (savedResumes.length > 0 && (!selectedResumeId || !savedResumes.some((r) => r.id === selectedResumeId))) {
      dispatch(setSelectedResumeId(savedResumes[0].id));
    }
  }, [dispatch, savedResumes, selectedResumeId]);

  const activeDoc = useMemo(() => {
    const matched = savedResumes.find((r) => r.id === selectedResumeId);
    if (matched) return matched.id === present.id ? present : matched;
    return savedResumes[0] ?? present;
  }, [savedResumes, selectedResumeId, present]);

  const latexSource = useMemo(() => {
    if (activeDoc.files && activeDoc.files.length > 0) {
      return resolveProjectSource(activeDoc.files, activeDoc.entryFile || DEFAULT_ENTRY_FILE);
    }
    return generateLatexFromResume(activeDoc);
  }, [activeDoc]);

  const uploadedContext = useMemo(() => {
    if (resumeSourceMode !== 'upload' || !uploadedFileName) return null;
    return {
      fileName: uploadedFileName,
      extractedText: uploadedExtractedText,
    };
  }, [resumeSourceMode, uploadedFileName, uploadedExtractedText]);

  const {
    data: queryResult,
    isUninitialized: isMatchUninitialized,
    isFetching: isCheckingMatch,
    isError: isMatchError,
    error: matchError,
    refetch: refetchMatch,
  } = useCheckAtsMatchQuery(
    {
      doc: activeDoc,
      jobDescription,
      acceptedIds: acceptedSuggestionIds,
      uploadedResume: uploadedContext,
    },
    { skip: !hasActiveAnalysis || jobDescription.trim().length < 80 },
  );

  useEffect(() => {
    if (queryResult && baselineScore === null) {
      dispatch(setBaselineScore(queryResult.overallScore));
    }
  }, [baselineScore, dispatch, queryResult]);

  const comparison = queryResult ?? null;
  const targetRoleLabel = detectTargetRoleFromJd(jobDescription);

  const handleRunTest = methods.handleSubmit((values) => {
    const cleanJd = values.jobDescription.trim();
    dispatch(setJobDescription(values.jobDescription));
    if (cleanJd.length < 80 || Boolean(uploadErrorMessage)) {
      return;
    }
    if (resumeSourceMode === 'upload' && !uploadedFileName) {
      dispatch(showToast({ message: 'Upload a resume file or pick an existing resume first.', variant: 'warning' }));
      return;
    }
    dispatch(resetAtsAiFixes());
    setLastAiSummary(null);
    dispatch(startFreshAnalysis({ baselineScore: null }));
    if (!isMatchUninitialized && !isCheckingMatch) {
      void refetchMatch();
    }
  });

  const handleRecheck = useCallback(() => {
    dispatch(triggerScoreDelta());
    if (!isMatchUninitialized) {
      void refetchMatch();
    }
    dispatch(
      showToast({
        message: comparison
          ? `Re-running AI ATS scan (last score: ${comparison.overallScore}%)`
          : 'Re-running AI ATS scan...',
        variant: 'success',
      }),
    );
  }, [comparison, dispatch, isMatchUninitialized, refetchMatch]);

  const handleSaveVersion = useCallback(async () => {
    if (!activeDoc.id || activeDoc.id === DEFAULT_RESUME_ID) {
      dispatch(
        showToast({
          message: 'Save your resume to the cloud workspace first before creating a version snapshot.',
          variant: 'warning',
        }),
      );
      return;
    }
    try {
      const version = await saveResumeVersion(activeDoc.id).unwrap();
      dispatch(incrementSavedVersion());
      dispatch(
        showToast({
          message: `Saved ${version.title}`,
          variant: 'success',
        }),
      );
    } catch {
      dispatch(
        showToast({
          message: 'Unable to save version snapshot.',
          variant: 'error',
        }),
      );
    }
  }, [activeDoc.id, dispatch, saveResumeVersion]);

  const handleTailorCopyForJd = useCallback(async () => {
    try {
      const tailored = await tailorWithAi({
        sourceDoc: activeDoc,
        jobDescription,
        targetRole: targetRoleLabel,
        model: selectedModel,
      }).unwrap();
      const saved = await saveCustomDoc(tailored.tailoredDoc).unwrap();
      void recordPracticeActivity('ats-fix');
      setTailoredCopyBanner({
        docId: saved.id,
        entryFile: saved.entryFile || DEFAULT_ENTRY_FILE,
        title: saved.title,
        targetRole: tailored.targetRole,
        changesSummary: tailored.changesSummary,
        estimatedScoreLiftPct: tailored.estimatedScoreLiftPct,
        model: tailored.model,
      });
      dispatch(
        showToast({
          message: `Created separate AI-tailored resume "${saved.title}"`,
          variant: 'success',
        }),
      );
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to create tailored resume copy.';
      dispatch(showToast({ message: msg, variant: 'error' }));
    }
  }, [activeDoc, dispatch, jobDescription, recordPracticeActivity, saveCustomDoc, selectedModel, tailorWithAi, targetRoleLabel]);

  const handleGenerateCoverAndReferral = useCallback(async () => {
    try {
      const aiCover = await generateAiCoverLetter({
        sourceDoc: activeDoc,
        jobDescription,
        targetRole: targetRoleLabel,
        model: selectedModel,
      }).unwrap();

      const created = await createCoverLetterDoc({
        title: `${activeDoc.title} — ${aiCover.targetRole.slice(0, 24)} Cover Letter`,
        latexSource: aiCover.latexSource,
        linkedResumeId: activeDoc.id,
        template: activeDoc.template,
      }).unwrap();

      setGeneratedCoverBanner({
        docId: created.id,
        title: created.title,
        targetRole: aiCover.targetRole,
        plainText: aiCover.plainText,
        referralMessage: aiCover.referralMessage,
        model: aiCover.model,
      });
      void recordPracticeActivity('ats-fix');
      dispatch(
        showToast({
          message: `Generated AI Cover Letter "${created.title}" + Referral DM`,
          variant: 'success',
        }),
      );
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to generate AI cover letter & referral message.';
      dispatch(showToast({ message: msg, variant: 'error' }));
    }
  }, [
    activeDoc,
    createCoverLetterDoc,
    dispatch,
    generateAiCoverLetter,
    jobDescription,
    recordPracticeActivity,
    selectedModel,
    targetRoleLabel,
  ]);

  const executeExport = useCallback(
    async (format: ExportFormat) => {
      try {
        const result = await exportResume({
          format,
          doc: activeDoc,
          latexSource,
        }).unwrap();
        dispatch(showToast({ message: `Downloaded ${result.filename}`, variant: 'success' }));
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : `Unable to export ${format}.`;
        dispatch(showToast({ message: msg, variant: 'error' }));
      }
    },
    [activeDoc, dispatch, exportResume, latexSource],
  );

  const handleExportRequest = useCallback(
    (format: ExportFormat) => {
      if (!isAuthenticated) {
        dispatch(openGuestModal(format));
        return;
      }
      void executeExport(format);
    },
    [dispatch, executeExport, isAuthenticated],
  );

  const handleAcceptSuggestion = useCallback(
    async (suggestion: AtsSuggestion) => {
      dispatch(acceptSuggestion(suggestion.id));
      if (resumeSourceMode === 'existing') {
        const updatedDoc = applySuggestionToResume(activeDoc, suggestion);
        if (updatedDoc.id === present.id) {
          dispatch(applyAtsFixToProject(updatedDoc));
        }
        try {
          await saveResume(updatedDoc).unwrap();
        } catch {
          dispatch(showToast({ message: 'Applied locally, but cloud sync failed.', variant: 'warning' }));
        }
      }
      void recordPracticeActivity('ats-fix');
      if (!isMatchUninitialized) {
        void refetchMatch();
      }
      dispatch(
        showToast({
          message: `Applied "${suggestion.highlightTerm}" improvement (+${suggestion.deltaPoints}%)`,
          variant: 'success',
        }),
      );
    },
    [activeDoc, dispatch, isMatchUninitialized, present.id, recordPracticeActivity, refetchMatch, resumeSourceMode, saveResume],
  );

  const commitAiOptimizationResult = useCallback(
    (updatedDoc: typeof activeDoc, updatedLatex: string, summary: string) => {
      if (resumeSourceMode === 'upload') {
        dispatch(updateUploadedText(updatedLatex));
      } else {
        if (updatedDoc.id === present.id) {
          dispatch(applyAtsFixToProject(updatedDoc));
        }
        void saveResume(updatedDoc);
      }
      dispatch(triggerScoreDelta());
      setLastAiSummary(summary);
      void recordPracticeActivity('ats-fix');
      if (!isMatchUninitialized) {
        void refetchMatch();
      }
    },
    [dispatch, isMatchUninitialized, present.id, recordPracticeActivity, refetchMatch, resumeSourceMode, saveResume],
  );

  const handleAiFixMistake = useCallback(
    async (mistake: AtsMistakeItem) => {
      setFixingMistakeId(mistake.id);
      try {
        const res = await fixAtsIssueWithAi({
          target: 'mistake',
          doc: activeDoc,
          latexSource,
          jobDescription,
          mistake,
          missingKeywords: comparison?.missingKeywords ?? [],
          model: selectedModel,
        }).unwrap();
        commitAiOptimizationResult(res.updatedDoc, res.updatedLatexSource, res.summary);
        dispatch(markAtsMistakeFixed(mistake.id));
        dispatch(showToast({ message: `AI Fixed: ${res.summary}`, variant: 'success' }));
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Unable to run Groq AI optimization.';
        dispatch(showToast({ message: msg, variant: 'error' }));
      } finally {
        setFixingMistakeId(null);
      }
    },
    [
      activeDoc,
      commitAiOptimizationResult,
      comparison,
      dispatch,
      fixAtsIssueWithAi,
      jobDescription,
      latexSource,
      selectedModel,
    ],
  );

  const handleAiOptimizeSuggestion = useCallback(
    async (suggestion: AtsSuggestion) => {
      setOptimizingSuggestionId(suggestion.id);
      try {
        const res = await fixAtsIssueWithAi({
          target: 'suggestion',
          doc: activeDoc,
          latexSource,
          jobDescription,
          suggestion,
          missingKeywords: comparison?.missingKeywords ?? [],
          model: selectedModel,
        }).unwrap();
        commitAiOptimizationResult(res.updatedDoc, res.updatedLatexSource, res.summary);
        dispatch(acceptSuggestion(suggestion.id));
        dispatch(showToast({ message: res.summary, variant: 'success' }));
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : 'Unable to optimize suggestion with AI.';
        dispatch(showToast({ message: msg, variant: 'error' }));
      } finally {
        setOptimizingSuggestionId(null);
      }
    },
    [
      activeDoc,
      commitAiOptimizationResult,
      comparison,
      dispatch,
      fixAtsIssueWithAi,
      jobDescription,
      latexSource,
      selectedModel,
    ],
  );

  const handleAiFixKeywordGap = useCallback(
    async (term: string, status: 'missing' | 'partial' | 'unproven') => {
      setFixingKeywordTerm(term);
      try {
        const res = await fixAtsIssueWithAi({
          target: 'keyword',
          doc: activeDoc,
          latexSource,
          jobDescription,
          targetKeyword: term,
          targetKeywordStatus: status,
          missingKeywords: comparison?.missingKeywords ?? [],
          model: selectedModel,
        }).unwrap();
        commitAiOptimizationResult(res.updatedDoc, res.updatedLatexSource, res.summary);
        dispatch(showToast({ message: `AI Updated: ${res.summary}`, variant: 'success' }));
      } catch (err) {
        const msg =
          err && typeof err === 'object' && 'message' in err
            ? String((err as { message: string }).message)
            : `Unable to optimize skill "${term}" with AI.`;
        dispatch(showToast({ message: msg, variant: 'error' }));
      } finally {
        setFixingKeywordTerm(null);
      }
    },
    [
      activeDoc,
      commitAiOptimizationResult,
      comparison,
      dispatch,
      fixAtsIssueWithAi,
      jobDescription,
      latexSource,
      selectedModel,
    ],
  );

  const handleAiOptimizeAll = useCallback(async () => {
    setIsOptimizingAll(true);
    try {
      const res = await fixAtsIssueWithAi({
        target: 'optimize-all',
        doc: activeDoc,
        latexSource,
        jobDescription,
        missingKeywords: comparison?.missingKeywords ?? [],
        model: selectedModel,
      }).unwrap();
      commitAiOptimizationResult(res.updatedDoc, res.updatedLatexSource, res.summary);
      dispatch(markManyAtsMistakesFixed((comparison?.mistakes ?? []).map((m) => m.id)));
      for (const s of comparison?.suggestions ?? []) {
        dispatch(acceptSuggestion(s.id));
      }
      dispatch(showToast({ message: `Optimized via Groq (${res.model})`, variant: 'success' }));
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: string }).message)
          : 'Unable to complete full AI optimization.';
      dispatch(showToast({ message: msg, variant: 'error' }));
    } finally {
      setIsOptimizingAll(false);
    }
  }, [
    activeDoc,
    commitAiOptimizationResult,
    comparison,
    dispatch,
    fixAtsIssueWithAi,
    jobDescription,
    latexSource,
    selectedModel,
  ]);

  const showSetupPhase = !hasActiveAnalysis || isEditingInputs;
  const showLoading = hasActiveAnalysis && !showSetupPhase && isCheckingMatch && !queryResult;
  const showError = hasActiveAnalysis && !showSetupPhase && isMatchError;
  const showEmptyInvalid = hasActiveAnalysis && !showSetupPhase && Boolean(uploadErrorMessage);
  const showResults =
    Boolean(comparison) &&
    hasActiveAnalysis &&
    !showSetupPhase &&
    !showEmptyInvalid &&
    !showError &&
    !showLoading;

  const activeSourceLabel =
    resumeSourceMode === 'upload' && uploadedFileName
      ? uploadedFileName
      : activeDoc.title;

  const allWorkspaceResumes = savedResumes;
  const latexResumesCount = useMemo(
    () => allWorkspaceResumes.filter((r) => (r.files?.length ?? 0) > 0).length,
    [allWorkspaceResumes],
  );
  const hasPendingAiFixes =
    fixedMistakeIds.length < (comparison?.mistakes.length ?? 0) ||
    acceptedSuggestionIds.length < (comparison?.suggestions.length ?? 0);

  const handleCreateNewResume = async () => {
    try {
      const created = await createResume({ title: 'Untitled Resume', template: 'classic' }).unwrap();
      navigate(`/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || DEFAULT_ENTRY_FILE)}`);
    } catch {
      dispatch(showToast({ message: 'Unable to create resume.', variant: 'error' }));
    }
  };

  const resultTabs: Array<{ id: AtsResultSectionTab; label: string }> = [
    { id: 'mistakes', label: `Issues (${comparison?.mistakes.length ?? 0})` },
    { id: 'suggestions', label: `AI Tailor (${comparison?.suggestions.length ?? 0})` },
    { id: 'keywords', label: `Keywords (${comparison?.missingKeywords.length ?? 0} gap)` },
    { id: 'sections', label: 'Sections' },
  ];
  const currentResultTab = activeResultTab === 'all' ? 'mistakes' : activeResultTab;

  return (
    <FormProvider {...methods}>
      <ErrorBoundary variant="page" title="ATS Checker error">
        <div className="min-h-screen w-full bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex">
          <DashboardSidebar
            activeTab="all"
            totalResumes={allWorkspaceResumes.length}
            latexResumesCount={latexResumesCount}
            activeResumeId={activeDoc.id || DEFAULT_RESUME_ID}
            onCreateNew={() => void handleCreateNewResume()}
            isCreating={isCreatingResume}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />

          <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-8">
            {/* Mobile 3-Tab Switcher once Results Exist */}
            {hasActiveAnalysis && !showSetupPhase ? (
              <div className="lg:hidden px-gutter-md py-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div
                  role="tablist"
                  aria-label="ATS Checker views"
                  className="grid grid-cols-3 p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
                >
                  {MOBILE_TABS.map((tab) => {
                    const isSelected = mobileTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={isSelected}
                        type="button"
                        onClick={() => {
                          if (tab.id === 'inputs') {
                            dispatch(setIsEditingInputs(true));
                          }
                          dispatch(setAtsMobileTab(tab.id));
                        }}
                        className={cn(
                          'py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change',
                          isSelected
                            ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary shadow-sm'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <main className="flex-1 min-w-0 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 flex flex-col gap-5">
              {/* Calm Workspace Header */}
              <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-light-outline-variant/80 dark:border-dark-outline-variant">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label="Open navigation sidebar"
                    onClick={() => setMobileSidebarOpen(true)}
                    className="lg:hidden mt-0.5 w-9 h-9 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      menu
                    </span>
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-headline text-headline-sm sm:text-headline-md font-medium text-light-on-surface dark:text-dark-on-surface">
                        AI ATS Checker
                      </h1>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-[11px]">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          auto_awesome
                        </span>
                        <span>{aiConfig.isLiveConfigured ? 'Groq AI' : 'AI Preview'}</span>
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 truncate">
                      {hasActiveAnalysis && !showSetupPhase
                        ? `${activeSourceLabel} vs ${targetRoleLabel}`
                        : 'Compare your resume against a job description and tailor it with AI.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {hasActiveAnalysis && !showSetupPhase ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        icon="edit"
                        onClick={() => {
                          dispatch(setIsEditingInputs(true));
                          dispatch(setAtsMobileTab('inputs'));
                        }}
                      >
                        Change Inputs
                      </Button>
                      <Button variant="secondary" size="sm" icon="refresh" onClick={handleRecheck}>
                        Re-scan
                      </Button>
                    </>
                  ) : null}

                  <Link
                    to={`/resume?id=${encodeURIComponent(activeDoc.id)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary font-label text-label-sm shrink-0 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      edit_note
                    </span>
                    <span>Studio</span>
                  </Link>
                </div>
              </header>

              {/* Phase 1: Setup Step */}
              {showSetupPhase ? (
                <ErrorBoundary title="ATS inputs error" resetKeys={[selectedResumeId, resumeSourceMode]}>
                  <AtsInputsPanel onCheckMatch={handleRunTest} isChecking={isCheckingMatch} />
                </ErrorBoundary>
              ) : null}

              {/* Unreadable File State */}
              {showEmptyInvalid ? (
                <EmptyState
                  icon="compare_arrows"
                  title="Unable to analyze unreadable resume"
                  description="Choose a valid Froggie resume or upload a readable PDF, DOCX, or LaTeX file first."
                  actionLabel="Edit Resume & JD"
                  onAction={() => dispatch(setIsEditingInputs(true))}
                />
              ) : null}

              {/* Loading State */}
              {showLoading ? (
                <section className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-xl flex flex-col items-center justify-center gap-gutter-md">
                  <div className="w-10 h-10 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin" />
                  <div className="text-center max-w-md">
                    <div className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                      Running AI ATS Scan &amp; Mistake Audit...
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                      Extracting entities, auditing impact metrics, mapping must-have keywords, and generating rewrite diffs.
                    </p>
                  </div>
                </section>
              ) : null}

              {/* Error State */}
              {showError ? (
                <AlertBanner
                  variant="error"
                  icon="error"
                  title="AI ATS analysis failed"
                  description={
                    matchError && 'message' in matchError && matchError.message
                      ? String(matchError.message)
                      : 'We could not complete the AI ATS check due to a temporary network error. Your inputs are preserved.'
                  }
                  action={
                    <Button variant="danger" size="sm" onClick={() => void refetchMatch()}>
                      Retry
                    </Button>
                  }
                />
              ) : null}

              {/* Phase 2: Organized Bento Hero + Balanced 7/5 Detailed Report */}
              {showResults && comparison ? (
                <div className="flex flex-col gap-5">
                  {/* Full-Width Hero Bento (Score Ring + Breakdown + Tailor & Export Strip) */}
                  <div className={mobileTab === 'results' ? 'block' : 'hidden lg:block'}>
                    <ErrorBoundary title="Score overview error">
                      <AtsScoreOverview
                        overallScore={comparison.overallScore}
                        baselineScore={baselineScore}
                        showScoreDelta={showScoreDelta}
                        benchmark={comparison.benchmark}
                        categories={comparison.categories}
                        mistakesCount={comparison.mistakes.length}
                        hasPendingAiFixes={hasPendingAiFixes}
                        isExporting={isExporting}
                        isOptimizingAll={isOptimizingAll}
                        isTailoring={isTailoringCopy}
                        isGeneratingCover={isGeneratingCover}
                        onSaveVersion={() => void handleSaveVersion()}
                        onExport={handleExportRequest}
                        onAiOptimizeAll={() => void handleAiOptimizeAll()}
                        onTailorCopy={() => void handleTailorCopyForJd()}
                        onGenerateCoverPair={() => void handleGenerateCoverAndReferral()}
                      />
                    </ErrorBoundary>
                  </div>

                  {/* Separate AI Tailored Resume Card / AI Cover Letter + Referral Card */}
                  {tailoredCopyBanner ? (
                    <div className="rounded-xl border border-light-primary/40 bg-light-secondary-container/35 dark:bg-dark-secondary-container/25 p-gutter-md flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                            tune
                          </span>
                          <div className="min-w-0">
                            <div className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                              Separate Tailored Resume Ready: {tailoredCopyBanner.title}
                            </div>
                            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              Tailored for {tailoredCopyBanner.targetRole} (+{tailoredCopyBanner.estimatedScoreLiftPct}% est. lift via {tailoredCopyBanner.model})
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Link
                            to={`/resume?id=${encodeURIComponent(tailoredCopyBanner.docId)}&file=${encodeURIComponent(tailoredCopyBanner.entryFile || DEFAULT_ENTRY_FILE)}`}
                            className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
                          >
                            Open Tailored Resume
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setTailoredCopyBanner(null)}
                          >
                            Dismiss
                          </Button>
                        </div>
                      </div>
                      {tailoredCopyBanner.changesSummary.length > 0 ? (
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface pl-1">
                          {tailoredCopyBanner.changesSummary.map((change) => (
                            <li key={change} className="flex items-start gap-1.5">
                              <span className="text-light-primary dark:text-dark-primary">•</span>
                              <span>{change}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}

                  {generatedCoverBanner ? (
                    <div className="rounded-xl border border-light-primary/35 bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-md flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-label text-label-md text-light-primary dark:text-dark-primary block truncate">
                            AI Cover Letter &amp; Referral Outreach ({generatedCoverBanner.title})
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Saved separately for {generatedCoverBanner.targetRole} via {generatedCoverBanner.model}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/resume?id=${encodeURIComponent(generatedCoverBanner.docId)}&file=cover-letter.tex`}
                            className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
                          >
                            Edit Cover Letter PDF
                          </Link>
                          <Button
                            variant="outline"
                            size="sm"
                            icon="content_copy"
                            onClick={() => {
                              void navigator.clipboard
                                .writeText(generatedCoverBanner.plainText)
                                .catch(() => {});
                              dispatch(showToast({ message: 'Copied AI cover letter', variant: 'success' }));
                            }}
                          >
                            Copy Cover Letter
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            icon="content_copy"
                            onClick={() => {
                              void navigator.clipboard
                                .writeText(generatedCoverBanner.referralMessage)
                                .catch(() => {});
                              dispatch(showToast({ message: 'Copied AI referral DM', variant: 'success' }));
                            }}
                          >
                            Copy Referral DM
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setGeneratedCoverBanner(null)}
                          >
                            Dismiss
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            AI Cover Letter
                          </span>
                          <pre className="whitespace-pre-wrap font-body text-body-sm text-light-on-surface dark:text-dark-on-surface bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded-lg max-h-60 overflow-y-auto">
                            {generatedCoverBanner.plainText}
                          </pre>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            AI Referral Outreach DM
                          </span>
                          <pre className="whitespace-pre-wrap font-body text-body-sm text-light-on-surface dark:text-dark-on-surface bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded-lg">
                            {generatedCoverBanner.referralMessage}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {lastAiSummary ? (
                    <div className="rounded-xl border border-light-primary/35 bg-light-secondary-container/40 dark:bg-dark-secondary-container/25 px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0"
                          aria-hidden="true"
                        >
                          auto_awesome
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          {lastAiSummary}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          icon="undo"
                          onClick={() => {
                            dispatch(undo());
                            setLastAiSummary(null);
                            dispatch(showToast({ message: 'Undid last AI ATS optimization' }));
                          }}
                        >
                          Undo
                        </Button>
                        <Link
                          to={`/resume?id=${encodeURIComponent(activeDoc.id)}`}
                          className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-sm"
                        >
                          Edit in Studio
                        </Link>
                      </div>
                    </div>
                  ) : null}

                  {comparison.parseWarnings && comparison.parseWarnings.length > 0 ? (
                    <AlertBanner
                      variant="warning"
                      icon="warning"
                      title="Parser & Input Notice"
                      description={comparison.parseWarnings.join(' ')}
                    />
                  ) : null}

                  {/* Split Focused Tab (Left 8 Cols) + Sticky Inspector (Right 4 Cols) */}
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div
                      className={cn(
                        'lg:col-span-8 flex-col gap-4 min-w-0',
                        mobileTab === 'results' ? 'flex' : 'hidden lg:flex',
                      )}
                    >
                      {/* Clean Focused Section Switcher */}
                      <div
                        role="tablist"
                        aria-label="Detailed report sections"
                        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/80 dark:border-dark-outline-variant w-fit"
                      >
                        {resultTabs.map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={currentResultTab === tab.id}
                            onClick={() => dispatch(setActiveResultTab(tab.id))}
                            className={cn(
                              'px-3.5 py-1.5 rounded-lg font-label text-label-md transition-colors',
                              currentResultTab === tab.id
                                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary shadow-sm'
                                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface',
                            )}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {currentResultTab === 'mistakes' ? (
                        <AtsMistakesPanel
                          mistakes={comparison.mistakes}
                          fixedMistakeIds={fixedMistakeIds}
                          fixingMistakeId={fixingMistakeId}
                          isFixingAll={isOptimizingAll}
                          onAiFixMistake={(mistake) => void handleAiFixMistake(mistake)}
                        />
                      ) : null}

                      {currentResultTab === 'suggestions' ? (
                        <AtsSuggestionsList
                          suggestions={comparison.suggestions}
                          acceptedIds={acceptedSuggestionIds}
                          rejectedIds={rejectedSuggestionIds}
                          optimizingSuggestionId={optimizingSuggestionId}
                          isOptimizingAll={isOptimizingAll}
                          onAccept={handleAcceptSuggestion}
                          onReject={(id) => {
                            dispatch(rejectSuggestion(id));
                            dispatch(showToast({ message: 'Suggestion dismissed', variant: 'warning' }));
                          }}
                          onAiOptimizeSuggestion={(sug) => void handleAiOptimizeSuggestion(sug)}
                        />
                      ) : null}

                      {currentResultTab === 'keywords' ? (
                        <AtsKeywordGrid
                          keywordDetails={comparison.keywordDetails}
                          matchedKeywords={comparison.matchedKeywords}
                          missingKeywords={comparison.missingKeywords}
                          partialKeywords={comparison.partialKeywords}
                          listedNotProven={comparison.listedNotProven}
                          skillGapSummary={comparison.skillGapSummary}
                          fixingKeywordTerm={fixingKeywordTerm}
                          onAiFixKeywordGap={(term, status) =>
                            void handleAiFixKeywordGap(term, status)
                          }
                        />
                      ) : null}

                      {currentResultTab === 'sections' ? (
                        <AtsSectionAuditPanel
                          sectionAudits={comparison.sectionAudits}
                          readability={comparison.readability}
                        />
                      ) : null}
                    </div>

                    <Suspense
                      fallback={
                        <div className="lg:col-span-4">
                          <WorkspaceSkeleton />
                        </div>
                      }
                    >
                      <LazyAtsPreviewPanel
                        doc={activeDoc}
                        parsedEntities={comparison.parsedEntities}
                        plainTextPreview={comparison.plainTextPreview}
                        pdfAudit={comparison.pdfAudit}
                        engineMeta={comparison.engineMeta}
                        className={mobileTab === 'recruiter' ? 'flex' : 'hidden lg:flex'}
                      />
                    </Suspense>
                  </section>
                </div>
              ) : null}
            </main>

            {/* Mobile Sticky Bottom Actions when Viewing Results */}
            {showResults ? (
              <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 p-gutter-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-xs">
                <Button variant="outline" onClick={handleRecheck} className="px-gutter-md py-gutter-sm">
                  Re-test
                </Button>
                <Button
                  variant="primary"
                  disabled={isExporting}
                  onClick={() => handleExportRequest('PDF')}
                  className="flex-1 py-gutter-sm"
                >
                  Save &amp; Download PDF
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </ErrorBoundary>

      {guestModalOpen ? (
        <Suspense fallback={null}>
          <LazyGuestAuthModal
            onCompletePendingExport={(format) => void executeExport(format)}
          />
        </Suspense>
      ) : null}
    </FormProvider>
  );
}

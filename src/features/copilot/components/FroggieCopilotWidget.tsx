import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';
import { useFloatingDragPosition } from '@/shared/hooks/useFloatingDragPosition';
import {
  getCountryMeta,
  getInterviewLanguageMeta,
  getSavedAiLanguage,
  getSavedAiVoiceCountry,
  getSavedAiVoiceGender,
} from '@/features/interviewer/constants/interviewLanguages';
import { showToast } from '@/features/studio/store/editorUiSlice';
import { cn } from '@/shared/utils/cn';
import {
  confirmCopilotPendingActionRequest,
  streamCopilotMessage,
  useReindexCopilotRagMutation,
} from '../api/copilotApi';
import { useCopilotPanelResize } from '../hooks/useCopilotPanelResize';
import { useCopilotVoice } from '../hooks/useCopilotVoice';
import {
  appendStreamDelta,
  completeAssistantTurn,
  failAssistantTurn,
  resetCopilotConversation,
  resolvePendingConfirmation,
  setCopilotOpen,
  setSessionId,
  setStreamCitations,
  setStreamStatus,
  setVoiceOutputEnabled,
  startUserTurn,
  toggleCopilotOpen,
} from '../store/copilotSlice';
import type { CopilotClientAction, CopilotPendingConfirmation, CopilotUiContext } from '../types';
import { executeCopilotClientActions } from '../actions/copilotActionExecutor';
import { tryExecuteLocalCommand } from '../actions/localCommandDispatcher';

const QUICK_PROMPTS = [
  'Open Job Tracker',
  'Create folder certificates',
  'Compile resume PDF',
  'Start mock interview',
];

const PUBLIC_HIDE_ROUTES = new Set([
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/auth/callback',
]);

function CopilotFrogAvatar({
  size = 'md',
  pulse = false,
  className,
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  pulse?: boolean;
  className?: string;
}) {
  const sizeClass =
    size === 'xs'
      ? 'w-6 h-6 p-0.5 rounded-full'
      : size === 'sm'
        ? 'w-7 h-7 p-0.5 rounded-full'
        : size === 'lg'
          ? 'w-9 h-9 p-1 rounded-xl'
          : 'w-8 h-8 p-1 rounded-xl';
  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 bg-white/95 dark:bg-dark-surface-container-highest border border-light-outline-variant/75 dark:border-dark-outline-variant/75 shadow-sm select-none',
        sizeClass,
        className,
      )}
    >
      <img
        src="/froggie-logo.png?v=2"
        alt="Froggie AI"
        className="w-full h-full object-contain pointer-events-none"
      />
      {pulse ? (
        <span
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-dark-surface-container animate-pulse"
          aria-hidden="true"
        />
      ) : null}
    </span>
  );
}

export function FroggieCopilotWidget() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const copilot = useAppSelector((s) => s.copilot);
  const activeDoc = useAppSelector((s) => s.resumeHistory.present);
  const latexDiagnostic = useAppSelector((s) => s.resumeHistory.latexDiagnostic);
  const activeFilePath = useAppSelector((s) => s.editorUi.activeFilePath);
  const atsState = useAppSelector((s) => s.ats);

  const [inputText, setInputText] = useState('');
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [triggerReindex, { isLoading: isReindexing }] = useReindexCopilotRagMutation();
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const panelResize = useCopilotPanelResize();
  const widgetDrag = useFloatingDragPosition({
    anchor: 'bottom-right',
    storageKey: STORAGE_KEYS.copilotWidgetPos,
    margin: 12,
    snapToHorizontalEdge: true,
  });

  const hideOnRoute = PUBLIC_HIDE_ROUTES.has(pathname);

  const aiLanguage = getSavedAiLanguage(user?.preferences?.aiLanguage);
  const aiVoiceCountry = getSavedAiVoiceCountry(user?.preferences?.aiVoiceCountry);
  const aiVoiceGender = getSavedAiVoiceGender(user?.preferences?.aiVoiceGender);

  const uiContext = useMemo<CopilotUiContext>(
    () => ({
      currentRoute: pathname,
      activeDocumentId: activeDoc?.id,
      activeDocumentTitle: activeDoc?.title,
      activeDocumentKind: activeDoc?.documentKind,
      activeFilePath,
      activeCompileError: latexDiagnostic?.title ?? null,
      activeJobDescriptionPreview: atsState.jobDescription
        ? atsState.jobDescription.slice(0, 600)
        : undefined,
      aiLanguage,
      aiVoiceCountry,
      aiVoiceGender,
    }),
    [
      activeDoc?.documentKind,
      activeDoc?.id,
      activeDoc?.title,
      activeFilePath,
      aiLanguage,
      aiVoiceCountry,
      aiVoiceGender,
      atsState.jobDescription,
      latexDiagnostic?.title,
      pathname,
    ],
  );

  const handleSend = useCallback(
    async (rawText: string, voiceMode = false) => {
      const trimmed = rawText.trim();
      if (!trimmed || copilot.isThinking) return;

      setInputText('');
      dispatch(startUserTurn(trimmed));

      // 1. Sub-second (<5ms) instant local execution for all 7 pages, Studio, Voice Settings & Theme
      const localResult = tryExecuteLocalCommand({
        message: trimmed,
        currentRoute: pathname,
        activeDoc,
        user,
        dispatch,
        navigate,
      });

      if (localResult) {
        dispatch(
          completeAssistantTurn({
            sessionId: copilot.sessionId || `local-${Date.now()}`,
            messageId: `local-msg-${Date.now()}`,
            reply: localResult.reply,
            spokenReply: localResult.spokenReply,
            toolsUsed: ['local_instant_command'],
            citations: [],
            clientActions: localResult.actions,
            pendingConfirmations: [],
            model: 'local-instant-command',
            provider: 'froggie-ui',
            latencyMs: 2,
          }),
        );
        if (voiceMode && copilot.voiceOutputEnabled && localResult.spokenReply) {
          speakTextRef.current?.(localResult.spokenReply);
        }
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await streamCopilotMessage({
          sessionId: copilot.sessionId,
          message: trimmed,
          voiceMode,
          uiContext,
          signal: controller.signal,
          onEvent: (event) => {
            if (event.type === 'session') {
              dispatch(setSessionId(event.sessionId));
            } else if (event.type === 'status') {
              dispatch(setStreamStatus(event.message));
            } else if (event.type === 'tool') {
              dispatch(
                setStreamStatus(
                  event.phase === 'start'
                    ? `Running ${event.toolName.replace(/_/g, ' ')}...`
                    : 'Synthesizing answer...',
                ),
              );
            } else if (event.type === 'citation') {
              dispatch(setStreamCitations(event.citations));
            } else if (event.type === 'delta') {
              dispatch(appendStreamDelta(event.text));
            }
          },
        });

        dispatch(completeAssistantTurn(response));
        executeCopilotClientActions({
          actions: response.clientActions,
          dispatch,
          navigate,
          activeDocumentId: activeDoc?.id,
          currentRoute: pathname,
        });

        if (voiceMode && copilot.voiceOutputEnabled && response.spokenReply) {
          speakTextRef.current?.(response.spokenReply);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        dispatch(
          failAssistantTurn(
            err instanceof Error ? err.message : 'Unable to reach Froggie Copilot right now.',
          ),
        );
      }
    },
    [
      activeDoc,
      copilot.isThinking,
      copilot.sessionId,
      copilot.voiceOutputEnabled,
      dispatch,
      navigate,
      pathname,
      uiContext,
    ],
  );

  const speakTextRef = useRef<((text: string) => void) | null>(null);

  const voice = useCopilotVoice({
    language: aiLanguage,
    country: aiVoiceCountry,
    gender: aiVoiceGender,
    isBusy: copilot.isThinking,
    onTranscriptReady: (transcript) => {
      void handleSend(transcript, true);
    },
    onError: (msg) => {
      dispatch(showToast({ message: msg, variant: 'warning' }));
    },
  });

  speakTextRef.current = voice.speakText;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [copilot.messages, copilot.streamingText, copilot.isOpen]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dispatch(toggleCopilotOpen());
      } else if (e.key === 'Escape' && copilot.isOpen) {
        dispatch(setCopilotOpen(false));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [copilot.isOpen, dispatch, isAuthenticated, user]);

  const handleConfirmPending = async (messageId: string, item: CopilotPendingConfirmation) => {
    setConfirmBusyId(item.confirmationId);
    try {
      const res = await confirmCopilotPendingActionRequest({
        sessionId: copilot.sessionId ?? undefined,
        toolName: item.toolName,
        arguments: item.arguments,
      });
      executeCopilotClientActions({
        actions: res.clientActions,
        dispatch,
        navigate,
        activeDocumentId: activeDoc?.id,
        currentRoute: pathname,
      });
      dispatch(
        resolvePendingConfirmation({
          messageId,
          confirmationId: item.confirmationId,
          outcomeText: `Confirmed & executed: ${item.title.replace(/\?$/, '')}.`,
        }),
      );
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Confirmation failed.',
          variant: 'warning',
        }),
      );
    } finally {
      setConfirmBusyId(null);
    }
  };

  const handleReindexWorkspace = async () => {
    try {
      const stats = await triggerReindex().unwrap();
      dispatch(
        showToast({
          message: `Synced ${stats.resumesCount} docs & ${stats.jobsCount} jobs (${stats.indexedChunks} chunks) to RAG memory.`,
          variant: 'success',
        }),
      );
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'RAG sync failed.',
          variant: 'warning',
        }),
      );
    }
  };

  const handleActionClick = (action: CopilotClientAction) => {
    if (action.type === 'navigate' || action.type === 'open_document' || action.type === 'start_interview') {
      navigate(action.route);
    }
  };

  useLayoutEffect(() => {
    widgetDrag.reclampToViewport();
  }, [
    copilot.isOpen,
    panelResize.size.width,
    panelResize.size.height,
    widgetDrag.reclampToViewport,
  ]);

  if (!isAuthenticated || !user || hideOnRoute) {
    return null;
  }

  const horizontalHandle = widgetDrag.side === 'right' ? 'left' : 'right';
  const verticalHandle = widgetDrag.verticalAnchor === 'bottom' ? 'top' : 'bottom';
  const cornerHandle = `${verticalHandle}-${horizontalHandle}` as
    | 'top-left'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-right';
  const hasStickyMobileBar =
    pathname === '/resume' || pathname.startsWith('/resume/') || pathname === '/ats' || pathname.startsWith('/ats/');

  return (
    <div
      ref={widgetDrag.containerRef}
      style={widgetDrag.style}
      onClickCapture={widgetDrag.suppressClickIfDragged}
      className={cn(
        'fixed right-3 sm:right-4 z-50 flex gap-2.5 print:hidden',
        hasStickyMobileBar ? 'bottom-20 lg:bottom-4' : 'bottom-4',
        widgetDrag.side === 'left' ? 'items-start' : 'items-end',
        widgetDrag.verticalAnchor === 'top' ? 'flex-col-reverse' : 'flex-col',
        !widgetDrag.isDragging && 'transition-[left,right,top,bottom] duration-200 ease-out',
        widgetDrag.isDragging && 'select-none',
      )}
    >
      {copilot.isOpen ? (
        <section
          aria-label="Froggie AI Copilot"
          style={{
            width: `${panelResize.size.width}px`,
            height: `${panelResize.size.height}px`,
          }}
          className={cn(
            'relative flex flex-col max-w-[calc(100vw-1rem)] max-h-[calc(100dvh-6.5rem)] sm:max-h-[calc(100dvh-5.5rem)] min-w-[min(290px,calc(100vw-1rem))] min-h-[340px] rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-2xl overflow-hidden',
            !panelResize.isResizing && 'transition-[width,height] duration-150 ease-out',
          )}
        >
          {/* Stretch / Resize Drag Handles (desktop/tablet touch) */}
          <div
            role="separator"
            aria-label="Drag corner to resize Froggie Copilot panel"
            title="Drag corner to resize (double-click to reset)"
            onPointerDown={(e) => panelResize.startResize(cornerHandle, e)}
            onDoubleClick={panelResize.resetSize}
            className={cn(
              'hidden sm:flex group/corner absolute z-20 w-5 h-5 touch-none p-1',
              verticalHandle === 'top' ? 'top-0 items-start' : 'bottom-0 items-end',
              horizontalHandle === 'left' ? 'left-0 justify-start' : 'right-0 justify-end',
              cornerHandle === 'top-left' || cornerHandle === 'bottom-right'
                ? 'cursor-nwse-resize'
                : 'cursor-nesw-resize',
            )}
          >
            <svg
              viewBox="0 0 12 12"
              className="w-2.5 h-2.5 text-light-on-surface-variant/50 group-hover/corner:text-light-primary dark:group-hover/corner:text-dark-primary transition-colors"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path
                d={
                  verticalHandle === 'top' && horizontalHandle === 'left'
                    ? 'M2 7V2h5'
                    : verticalHandle === 'top' && horizontalHandle === 'right'
                      ? 'M5 2h5v5'
                      : verticalHandle === 'bottom' && horizontalHandle === 'left'
                        ? 'M2 5v5h5'
                        : 'M5 10h5V5'
                }
              />
            </svg>
          </div>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Drag inner edge to stretch panel width"
            title="Drag horizontally to stretch width (double-click to reset)"
            onPointerDown={(e) => panelResize.startResize(horizontalHandle, e)}
            onDoubleClick={panelResize.resetSize}
            className={cn(
              'hidden sm:block absolute top-5 bottom-5 z-10 w-1.5 cursor-ew-resize touch-none hover:bg-light-primary/35 dark:hover:bg-dark-primary/40 transition-colors',
              horizontalHandle === 'left' ? 'left-0' : 'right-0',
            )}
          />
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Drag inner edge to stretch panel height"
            title="Drag vertically to stretch height (double-click to reset)"
            onPointerDown={(e) => panelResize.startResize(verticalHandle, e)}
            onDoubleClick={panelResize.resetSize}
            className={cn(
              'hidden sm:block absolute left-5 right-5 z-10 h-1.5 cursor-ns-resize touch-none hover:bg-light-primary/35 dark:hover:bg-dark-primary/40 transition-colors',
              verticalHandle === 'top' ? 'top-0' : 'bottom-0',
            )}
          />

          {/* Header (drag anywhere on title strip to move widget, double-click to snap back) */}
          <header
            onPointerDown={(e) => widgetDrag.startDrag(e)}
            onDoubleClick={(e) => {
              const targetEl = e.target as HTMLElement | null;
              if (!targetEl?.closest('button')) widgetDrag.resetPosition();
            }}
            title="Drag header to move Froggie Copilot anywhere (double-click to reset position)"
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container cursor-grab active:cursor-grabbing touch-none select-none"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="material-symbols-outlined text-[15px] text-light-on-surface-variant/65 dark:text-dark-on-surface-variant/65 shrink-0"
                aria-hidden="true"
              >
                drag_indicator
              </span>
              <CopilotFrogAvatar size="md" pulse={voice.isLiveMode || copilot.isThinking} />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold truncate text-light-on-surface dark:text-dark-on-surface">
                  Froggie AI Copilot
                </h2>
                <p className="text-[11px] truncate text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {getInterviewLanguageMeta(aiLanguage).shortCode} • {getCountryMeta(aiVoiceCountry).code} • {aiVoiceGender === 'male' ? 'Male Voice' : 'Female Voice'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleReindexWorkspace}
                disabled={isReindexing}
                title="Sync all documents, ATS & jobs to RAG memory"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high disabled:opacity-50"
              >
                <span
                  className={cn(
                    'material-symbols-outlined text-[18px]',
                    isReindexing && 'animate-spin',
                  )}
                >
                  sync
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (voice.isSpeaking) voice.stopSpeaking();
                  dispatch(setVoiceOutputEnabled(!copilot.voiceOutputEnabled));
                }}
                title={copilot.voiceOutputEnabled ? 'Mute voice replies' : 'Speak voice replies'}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {copilot.voiceOutputEnabled ? 'volume_up' : 'volume_off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => dispatch(resetCopilotConversation())}
                title="Start new conversation"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[18px]">add_comment</span>
              </button>

              <button
                type="button"
                onClick={panelResize.toggleExpanded}
                title={panelResize.isExpanded ? 'Restore compact size' : 'Expand Copilot panel'}
                aria-label={panelResize.isExpanded ? 'Restore compact size' : 'Expand Copilot panel'}
                className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {panelResize.isExpanded ? 'close_fullscreen' : 'open_in_full'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => dispatch(setCopilotOpen(false))}
                title="Close (Esc)"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </header>

          {/* Screen Awareness Strip */}
          <div className="flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] bg-light-surface-container/60 dark:bg-dark-surface-container-low border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant overflow-x-auto no-scrollbar">
            <span className="material-symbols-outlined text-[14px] text-light-primary dark:text-dark-primary shrink-0">
              visibility
            </span>
            <span className="font-medium shrink-0">{pathname}</span>
            {activeDoc?.title ? (
              <span className="truncate opacity-85">• {activeDoc.title}</span>
            ) : null}
            {latexDiagnostic ? (
              <span className="px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 shrink-0">
                LaTeX issue detected
              </span>
            ) : null}
          </div>

          {/* Messages */}
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3">
            {copilot.messages.length === 0 && !copilot.isThinking ? (
              <div className="space-y-3 pt-2">
                <div className="rounded-xl p-3 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-start gap-2.5">
                  <CopilotFrogAvatar size="lg" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-light-on-surface dark:text-dark-on-surface">
                      Namaste {user.name.split(' ')[0]}! Main Froggie Copilot hoon.
                    </p>
                    <p className="text-[11px] mt-1 text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                      Mujhe aapke resumes, cover letters, ATS reports, interview weak topics, streaks, aur job tracker ka live context pata hai. Type karein ya Mic dabake voice command dein. Panel ke corner ya border se size stretch bhi kar sakte hain.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Try asking
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void handleSend(prompt, false)}
                        className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {copilot.messages.map((msg) => (
              <div
                key={msg.id}
                className={cn('flex flex-col gap-1.5', msg.role === 'user' ? 'items-end' : 'items-start')}
              >
                {msg.role === 'assistant' ? (
                  <div className="flex items-start gap-2 w-full">
                    <CopilotFrogAvatar size="xs" className="mt-0.5" />
                    <div className="max-w-[calc(92%-1.5rem)] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div className="max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">
                    {msg.content}
                  </div>
                )}

                {/* Action buttons (if navigable) */}
                {msg.role === 'assistant' && msg.clientActions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.clientActions
                      .filter(
                        (a) =>
                          a.type === 'navigate' ||
                          a.type === 'open_document' ||
                          a.type === 'start_interview',
                      )
                      .map((act, i) => (
                        <button
                          key={`${msg.id}-act-${i}`}
                          type="button"
                          onClick={() => handleActionClick(act)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md bg-light-primary/10 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary hover:opacity-90"
                        >
                          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                          {'label' in act
                            ? act.label
                            : act.type === 'open_document'
                              ? `Open ${act.title || 'Document'}`
                              : `Start Interview`}
                        </button>
                      ))}
                  </div>
                ) : null}

                {/* Destructive Confirmations */}
                {msg.pendingConfirmations?.map((conf) => (
                  <div
                    key={conf.confirmationId}
                    className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2"
                  >
                    <div className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {conf.title}
                    </div>
                    <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {conf.description}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={confirmBusyId === conf.confirmationId}
                        onClick={() => void handleConfirmPending(msg.id, conf)}
                        className="px-2.5 py-1 rounded text-[11px] font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        {confirmBusyId === conf.confirmationId ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(
                            resolvePendingConfirmation({
                              messageId: msg.id,
                              confirmationId: conf.confirmationId,
                              outcomeText: 'Cancelled deletion request.',
                            }),
                          )
                        }
                        className="px-2.5 py-1 rounded text-[11px] font-medium border border-light-outline-variant dark:border-dark-outline-variant"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))}

                {/* RAG Source Citations */}
                {msg.role === 'assistant' && msg.citations.length > 0 ? (
                  <details className="w-full text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <summary className="cursor-pointer select-none hover:underline">
                      Sources ({msg.citations.length})
                    </summary>
                    <div className="mt-1 space-y-1">
                      {msg.citations.slice(0, 4).map((cit) => (
                        <div
                          key={cit.id}
                          className="rounded px-2 py-1 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
                        >
                          <div className="font-medium truncate">
                            [{cit.sourceType}] {cit.title}
                          </div>
                        </div>
                      ))}
                    </div>
                  </details>
                ) : null}
              </div>
            ))}

            {copilot.isThinking ? (
              <div className="flex items-start gap-2 w-full">
                <CopilotFrogAvatar size="xs" pulse className="mt-0.5" />
                <div className="flex flex-col items-start gap-1.5 min-w-0 flex-1">
                  {copilot.streamingText ? (
                    <div className="max-w-[92%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                      {copilot.streamingText}
                    </div>
                  ) : null}
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary animate-pulse" />
                    <span>{copilot.statusMessage || 'Thinking...'}</span>
                  </div>
                </div>
              </div>
            ) : null}

            {copilot.errorMessage ? (
              <div className="rounded-lg px-2.5 py-2 text-[11px] bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30">
                {copilot.errorMessage}
              </div>
            ) : null}

            <div ref={scrollEndRef} />
          </div>

          {/* Composer + Voice Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend(inputText, false);
            }}
            className="p-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container space-y-1.5"
          >
            {(voice.isLiveMode || voice.isTranscribing || voice.isSpeaking) ? (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      'w-2.5 h-2.5 rounded-full shrink-0',
                      voice.isSpeaking
                        ? 'bg-emerald-500 animate-pulse'
                        : voice.isTranscribing || copilot.isThinking
                          ? 'bg-amber-500 animate-pulse'
                          : 'bg-red-500 animate-ping',
                    )}
                  />
                  <span className="truncate">
                    {voice.isSpeaking
                      ? 'Froggie speaking...'
                      : voice.isTranscribing
                        ? 'Understanding with Whisper AI...'
                        : copilot.isThinking
                          ? 'Thinking & running actions...'
                          : voice.livePreviewText
                            ? `Hearing: "${voice.livePreviewText}"`
                            : voice.isUserSpeaking
                              ? 'Hearing your voice... speak naturally'
                              : 'Live Talk Active — just keep speaking'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {voice.isUserSpeaking ? (
                    <button
                      type="button"
                      onClick={() => voice.sendBufferedNow()}
                      className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[10px] font-semibold"
                    >
                      Send Now
                    </button>
                  ) : null}
                  {voice.isSpeaking ? (
                    <button
                      type="button"
                      onClick={() => voice.interruptAndListen()}
                      className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary text-[10px] font-semibold"
                    >
                      Speak Now
                    </button>
                  ) : null}
                  {voice.isLiveMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        voice.stopSpeaking();
                        voice.stopLiveSession();
                      }}
                      className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-semibold hover:bg-red-700"
                    >
                      End Live
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  voice.isLiveMode
                    ? (voice.stopSpeaking(), voice.stopLiveSession())
                    : void voice.startLiveSession()
                }
                aria-label={voice.isLiveMode ? 'End live voice talk' : 'Start hands-free live talk'}
                title={
                  voice.isLiveMode
                    ? 'End Live Talk conversation'
                    : 'Start Live Talk (talk continuously like Gemini Live)'
                }
                className={cn(
                  'h-9 px-2.5 rounded-lg inline-flex items-center gap-1 shrink-0 text-[11px] font-semibold transition-colors',
                  voice.isLiveMode
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary',
                )}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {voice.isLiveMode ? 'call_end' : 'mic'}
                </span>
                <span>{voice.isLiveMode ? 'End' : 'Live'}</span>
              </button>

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={voice.isLiveMode ? 'Speak naturally or type here...' : 'Ask anything or tap Live to talk...'}
                disabled={copilot.isThinking || voice.isTranscribing}
                className="flex-1 h-9 px-3 rounded-lg text-xs border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
              />

              <button
                type="submit"
                disabled={!inputText.trim() || copilot.isThinking || voice.isTranscribing}
                aria-label="Send message"
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary disabled:opacity-45 hover:opacity-95"
              >
                <span className="material-symbols-outlined text-[18px]">send</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        onPointerDown={(e) => widgetDrag.startDrag(e, { allowInteractiveRoot: true })}
        onDoubleClick={() => widgetDrag.resetPosition()}
        onClick={() => dispatch(toggleCopilotOpen())}
        aria-label="Toggle Froggie AI Copilot"
        title="Froggie AI Copilot (Ctrl+Shift+K) — drag & drop to snap to either screen edge"
        className={cn(
          'group relative w-11 h-11 rounded-full inline-flex items-center justify-center shadow-lg border border-light-primary/40 dark:border-dark-primary/45 bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary touch-none select-none transition-transform',
          voice.isLiveMode && 'ring-2 ring-red-500/60',
          widgetDrag.isDragging ? 'cursor-grabbing scale-105' : 'cursor-grab hover:scale-105',
        )}
      >
        {copilot.isOpen ? (
          <span
            className="material-symbols-outlined text-[20px]"
            aria-hidden="true"
          >
            close
          </span>
        ) : (
          <span className="w-8 h-8 rounded-full bg-white/95 dark:bg-dark-surface-container-highest flex items-center justify-center p-1 shadow-inner overflow-hidden transition-transform duration-150 group-hover:scale-105">
            <img
              src="/froggie-logo.png?v=2"
              alt="Froggie AI Copilot"
              draggable={false}
              className="w-full h-full object-contain"
            />
          </span>
        )}
      </button>
    </div>
  );
}

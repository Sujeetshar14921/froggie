import type { ClipboardEvent, RefObject } from 'react';
import type {
  InterviewQuestionItem,
  InterviewTranscriptEntry,
  ProctorEventItem,
} from '@/features/interviewer/types';
import { Button } from '@/shared/ui/Button';
import { cn } from '@/shared/utils/cn';
import { AiAnimatedOrb, type AiOrbState } from './AiAnimatedOrb';

export type QuestionTurnState = 'awaiting-answer' | 'evaluated' | 'coached';

interface InterviewLiveSessionProps {
  orbState: AiOrbState;
  proctoringEnabled: boolean;
  activeWarningAlert: ProctorEventItem | null;
  onDismissWarningAlert: () => void;
  questions: InterviewQuestionItem[];
  currentIdx: number;
  currentQuestion: InterviewQuestionItem | null;
  questionScores: Record<string, number>;
  coachedQuestionIds: Record<string, boolean>;
  showKeyHints: boolean;
  onToggleKeyHints: () => void;
  onSpeakQuestion: (prompt: string) => void;
  onBlockedQuestionCopy: () => void;
  questionState: QuestionTurnState;
  isEvaluating: boolean;
  onRequestTeachOrSkip: () => void;
  onAdvanceNext: () => void;
  onFinishSession: () => void;
  transcript: InterviewTranscriptEntry[];
  interimText: string;
  transcriptEndRef: RefObject<HTMLDivElement | null>;
  answerDraft: string;
  onChangeAnswerDraft: (val: string) => void;
  latestFollowUp: string | null;
  onSubmitAnswer: () => void;
  onComposerPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  voiceError: string | null;
  pasteNotice: string | null;
  isTtsSupported: boolean;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  isSpeaking: boolean;
  onStopSpeaking: () => void;
  isSpeechSupported: boolean;
  isListening: boolean;
  onStartListening: () => void;
  onStopListening: () => void;
}

/**
 * Active voice/text mock interview workspace: proctor banner, animated AI orb, question controls,
 * live scrolling dialogue transcript, and multimodal response composer.
 */
export function InterviewLiveSession({
  orbState,
  proctoringEnabled,
  activeWarningAlert,
  onDismissWarningAlert,
  questions,
  currentIdx,
  currentQuestion,
  questionScores,
  coachedQuestionIds,
  showKeyHints,
  onToggleKeyHints,
  onSpeakQuestion,
  onBlockedQuestionCopy,
  questionState,
  isEvaluating,
  onRequestTeachOrSkip,
  onAdvanceNext,
  onFinishSession,
  transcript,
  interimText,
  transcriptEndRef,
  answerDraft,
  onChangeAnswerDraft,
  latestFollowUp,
  onSubmitAnswer,
  onComposerPaste,
  voiceError,
  pasteNotice,
  isTtsSupported,
  autoSpeak,
  onToggleAutoSpeak,
  isSpeaking,
  onStopSpeaking,
  isSpeechSupported,
  isListening,
  onStartListening,
  onStopListening,
}: InterviewLiveSessionProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col max-w-2xl w-full mx-auto gap-4 py-2 justify-between">
      {/* Immediate Live Stage Proctor Warning Banner */}
      {activeWarningAlert && proctoringEnabled && (
        <div
          role="alert"
          aria-live="assertive"
          className={cn(
            'rounded-xl px-4 py-2.5 border shadow-sm flex items-center justify-between gap-2 text-body-sm',
            activeWarningAlert.severity === 'critical'
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-amber-500/95 text-neutral-950 border-amber-300',
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
              gpp_maybe
            </span>
            <span className="font-label font-semibold truncate">
              Proctor Alert: {activeWarningAlert.message}
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissWarningAlert}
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
              if (proctoringEnabled) {
                e.preventDefault();
                onBlockedQuestionCopy();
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
                onClick={onToggleKeyHints}
                className="px-2 py-0.5 rounded-full border border-light-outline-variant/70 dark:border-dark-outline-variant/70 text-[11px] font-label text-light-on-surface-variant hover:text-light-on-surface"
              >
                {showKeyHints ? 'Hide Hints' : 'Hints'}
              </button>
              <button
                type="button"
                onClick={() => onSpeakQuestion(currentQuestion.prompt)}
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
                onClick={onRequestTeachOrSkip}
                className="rounded-full"
              >
                Don&apos;t Know — Teach Me
              </Button>

              {questionState !== 'awaiting-answer' &&
                (currentIdx + 1 < questions.length ? (
                  <Button
                    variant="primary"
                    size="sm"
                    icon="arrow_forward"
                    onClick={onAdvanceNext}
                    className="rounded-full"
                  >
                    Next Question
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    icon="task_alt"
                    onClick={onFinishSession}
                    className="rounded-full"
                  >
                    Finish &amp; Transcript
                  </Button>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* Conversation Transcript */}
      <section
        aria-label="Interview dialogue"
        className="w-full flex-1 min-h-0 max-h-[38dvh] sm:max-h-[320px] overflow-y-auto overscroll-contain flex flex-col gap-3 px-1 py-1"
      >
        {transcript.map((entry) => {
          const isCandidate = entry.speaker === 'candidate';
          const isCoach = entry.speaker === 'coach';

          return (
            <div
              key={entry.id}
              className={cn(
                'rounded-2xl px-3.5 sm:px-4 py-2.5 text-body-sm max-w-[92%] sm:max-w-[86%]',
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

        {interimText && (
          <div className="self-end rounded-2xl px-3.5 py-2 text-body-sm italic bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant border border-dashed border-light-primary/50">
            &ldquo;{interimText}&rdquo;
          </div>
        )}

        {isEvaluating && (
          <div className="self-start rounded-2xl px-4 py-2 text-body-sm bg-light-surface-container-low dark:bg-dark-surface-container flex items-center gap-2">
            <span
              className="material-symbols-outlined text-[16px] animate-spin text-light-primary"
              aria-hidden="true"
            >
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
        className="relative w-full rounded-[22px] sm:rounded-[24px] border border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 sm:px-4 pt-2.5 sm:pt-3 pb-2.5 shadow-[0_6px_24px_-6px_rgba(23,29,22,0.08)] focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-2 focus-within:ring-light-primary/15 flex flex-col gap-2 transition-all"
      >
        {(voiceError || pasteNotice) && (
          <div className="flex flex-col gap-0.5">
            {voiceError && (
              <p role="alert" className="text-[11px] text-warning font-body">
                {voiceError}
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
          onChange={(e) => onChangeAnswerDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !isEvaluating) {
              e.preventDefault();
              onSubmitAnswer();
            }
          }}
          onPaste={onComposerPaste}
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
            {isTtsSupported && (
              <button
                type="button"
                onClick={onToggleAutoSpeak}
                title="Toggle AI Spoken Voice"
                className={cn(
                  'w-8 h-8 rounded-full border flex items-center justify-center transition-colors',
                  autoSpeak
                    ? 'border-light-primary/60 text-light-primary bg-light-primary-container/20'
                    : 'border-light-outline-variant/75 text-light-on-surface-variant',
                )}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {autoSpeak ? 'volume_up' : 'volume_off'}
                </span>
              </button>
            )}

            {isSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                className="h-8 px-2.5 rounded-full text-[11px] font-label border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container"
              >
                Mute
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isSpeechSupported && (
              <button
                type="button"
                disabled={isEvaluating}
                onClick={() => {
                  if (isListening) {
                    onStopListening();
                  } else {
                    onStartListening();
                  }
                }}
                className={cn(
                  'h-9 inline-flex items-center gap-1.5 px-3.5 rounded-full text-label-sm font-label transition-colors',
                  isListening
                    ? 'bg-light-error text-light-on-error animate-pulse'
                    : 'bg-light-secondary-container/70 text-light-on-secondary-container hover:bg-light-secondary-container',
                )}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {isListening ? 'mic_off' : 'mic'}
                </span>
                <span>{isListening ? 'Stop' : 'Speak'}</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Send answer"
              disabled={isEvaluating}
              onClick={onSubmitAnswer}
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
  );
}

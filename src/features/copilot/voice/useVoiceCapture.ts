import { useCallback, useEffect, useRef, useState } from 'react';
import {
  resolveEffectiveSpeechLocale,
  type AssistantCountryCode,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { VoiceCaptureEngine } from '@/shared/utils/voiceCaptureEngine';
import { isInstantCommandCandidate } from '../actions/localCommandDispatcher';
import { transcribeVoiceClip } from '../api/copilotApi';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

const STOP_LIVE_PHRASES = [
  'stop listening',
  'bye froggie',
  'goodbye froggie',
  'end voice chat',
  'stop voice',
  'band karo',
  'voice band karo',
  'chup ho jao',
];

function isStopLiveCommand(text: string): boolean {
  const lower = text.trim().toLowerCase().replace(/[.!?]+$/, '');
  return STOP_LIVE_PHRASES.some((phrase) => lower === phrase || lower.includes(phrase));
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function resolveWhisperHintLang(
  lang: InterviewerLangCode,
  country: AssistantCountryCode,
): string | undefined {
  if (lang === 'hinglish' || country === 'IN') {
    return undefined;
  }
  return lang.split('-')[0] || undefined;
}

/**
 * Dedicated hook handling ONLY human voice capture ("kaise voice catch kare").
 * Runs parallel fast-command browser recognition (<350ms execution for UI/Studio commands)
 * alongside 450ms pre-roll 16kHz WAV VAD + Groq Whisper AI (for Hinglish & full conversation).
 */
export function useVoiceCapture(options: {
  language: InterviewerLangCode;
  country: AssistantCountryCode;
  isPaused: boolean;
  onTranscriptReady: (text: string) => void;
  onError: (message: string) => void;
}) {
  const [isCaptureActive, setIsCaptureActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [livePreviewText, setLivePreviewText] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  const captureActiveRef = useRef(false);
  const pausedRef = useRef(options.isPaused);
  const transcribingRef = useRef(false);

  const lastDispatchedTextRef = useRef('');
  const lastDispatchedAtRef = useRef(0);

  const captureEngineRef = useRef<VoiceCaptureEngine | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  pausedRef.current = options.isPaused;

  const dispatchDedupedTranscript = useCallback((rawText: string) => {
    const clean = rawText.trim();
    if (!clean || /^[\s.,!?-]+$/.test(clean)) return;

    const now = Date.now();
    if (
      clean.toLowerCase() === lastDispatchedTextRef.current.toLowerCase() &&
      now - lastDispatchedAtRef.current < 1800
    ) {
      return;
    }

    lastDispatchedTextRef.current = clean;
    lastDispatchedAtRef.current = now;
    setLivePreviewText('');
    optionsRef.current.onTranscriptReady(clean);
  }, []);

  const syncPauseState = useCallback(() => {
    const pauseNow = pausedRef.current || transcribingRef.current;
    captureEngineRef.current?.setPaused(pauseNow);
    setIsListening(Boolean(captureActiveRef.current && !pauseNow));
    if (pauseNow) {
      setLivePreviewText('');
    }
  }, []);

  useEffect(() => {
    syncPauseState();
  }, [options.isPaused, isTranscribing, syncPauseState]);

  const stopSpeechRecognition = useCallback(() => {
    const rec = speechRecRef.current;
    speechRecRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped error
      }
    }
  }, []);

  const stopCapture = useCallback(() => {
    captureActiveRef.current = false;
    setIsCaptureActive(false);
    setIsListening(false);
    setIsUserSpeaking(false);
    setLivePreviewText('');
    setMicLevel(0);
    captureEngineRef.current?.stop();
    captureEngineRef.current = null;
    stopSpeechRecognition();
  }, [stopSpeechRecognition]);

  const startWebSpeechMonitor = useCallback(
    (standaloneMode: boolean) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        if (standaloneMode) {
          optionsRef.current.onError('Microphone speech capture is unavailable in this browser.');
          stopCapture();
        }
        return;
      }

      stopSpeechRecognition();
      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.lang = resolveEffectiveSpeechLocale(
          optionsRef.current.language,
          optionsRef.current.country,
        );

        rec.onresult = (ev) => {
          if (pausedRef.current) return;
          let interim = '';
          let finalSeg = '';
          for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
            const res = ev.results[i];
            const txt = res?.[0]?.transcript ?? '';
            if (res?.isFinal) finalSeg += `${txt} `;
            else interim += txt;
          }

          if (interim.trim()) {
            setLivePreviewText(interim.trim());
          }

          const finalText = finalSeg.trim();
          if (!finalText) return;

          if (isStopLiveCommand(finalText)) {
            stopCapture();
            return;
          }

          // Standalone mode (no WAV engine) OR instant zero-wait command shortcut (<350ms!)
          if (standaloneMode || isInstantCommandCandidate(finalText)) {
            captureEngineRef.current?.discardCurrentUtterance();
            dispatchDedupedTranscript(finalText);
          }
        };

        rec.onerror = (ev) => {
          if (standaloneMode && ev.error === 'not-allowed') {
            optionsRef.current.onError('Microphone permission denied.');
            stopCapture();
          }
        };

        rec.onend = () => {
          if (speechRecRef.current === rec) {
            speechRecRef.current = null;
          }
          if (captureActiveRef.current && !pausedRef.current) {
            window.setTimeout(() => {
              if (captureActiveRef.current && !speechRecRef.current && !pausedRef.current) {
                startWebSpeechMonitor(standaloneMode);
              }
            }, 180);
          }
        };

        speechRecRef.current = rec;
        rec.start();
        if (standaloneMode) {
          setIsListening(true);
        }
      } catch {
        if (standaloneMode) {
          stopCapture();
          optionsRef.current.onError('Unable to start browser voice recognition.');
        }
      }
    },
    [dispatchDedupedTranscript, stopCapture, stopSpeechRecognition],
  );

  const handleWavUtterance = useCallback(
    async (wavBlob: Blob) => {
      if (!captureActiveRef.current) return;

      // Skip uploading if a zero-latency Web Speech command just handled this exact window
      if (Date.now() - lastDispatchedAtRef.current < 900) {
        return;
      }

      transcribingRef.current = true;
      setIsTranscribing(true);
      syncPauseState();

      try {
        const langHint = resolveWhisperHintLang(
          optionsRef.current.language,
          optionsRef.current.country,
        );
        const res = await transcribeVoiceClip(wavBlob, langHint);
        const cleanText = res.text.trim();
        if (!cleanText || /^[\s.,!?-]+$/.test(cleanText)) {
          return;
        }
        if (isStopLiveCommand(cleanText)) {
          stopCapture();
          return;
        }
        dispatchDedupedTranscript(cleanText);
      } catch (err) {
        if (captureActiveRef.current) {
          optionsRef.current.onError(
            err instanceof Error ? err.message : 'Whisper transcription failed.',
          );
        }
      } finally {
        transcribingRef.current = false;
        setIsTranscribing(false);
        syncPauseState();
      }
    },
    [dispatchDedupedTranscript, stopCapture, syncPauseState],
  );

  const startCapture = useCallback(async () => {
    if (captureActiveRef.current) return;
    captureActiveRef.current = true;
    setIsCaptureActive(true);

    const engine = new VoiceCaptureEngine({
      preRollMs: 450,
      silenceHangoverMs: 650,
      minSpeechMs: 110,
      onLevel: (lvl) => setMicLevel(lvl),
      onSpeechStateChange: (speaking) => setIsUserSpeaking(speaking),
      onUtteranceCaptured: (wavBlob) => {
        void handleWavUtterance(wavBlob);
      },
    });

    try {
      await engine.start();
      if (!captureActiveRef.current) {
        engine.stop();
        return;
      }
      captureEngineRef.current = engine;
      syncPauseState();
      // Also attach parallel Web Speech interim preview + <350ms fast-command detector when available
      startWebSpeechMonitor(false);
    } catch {
      engine.stop();
      captureEngineRef.current = null;
      startWebSpeechMonitor(true);
    }
  }, [handleWavUtterance, startWebSpeechMonitor, syncPauseState]);

  const flushCaptureNow = useCallback(() => {
    captureEngineRef.current?.flushUtterance();
  }, []);

  const resumeFallbackSpeechIfActive = useCallback(() => {
    if (captureActiveRef.current && !speechRecRef.current && !pausedRef.current) {
      startWebSpeechMonitor(!captureEngineRef.current);
    }
  }, [startWebSpeechMonitor]);

  useEffect(() => stopCapture, [stopCapture]);

  return {
    isCaptureActive,
    isListening,
    isUserSpeaking,
    isTranscribing,
    livePreviewText,
    micLevel,
    startCapture,
    stopCapture,
    flushCaptureNow,
    resumeFallbackSpeechIfActive,
  };
}

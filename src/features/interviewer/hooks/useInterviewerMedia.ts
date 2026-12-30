import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeVoiceClip } from '@/features/copilot/api/copilotApi';
import {
  getSavedAiLanguage,
  getSavedAiVoiceCountry,
  getSavedAiVoiceGender,
  resolveEffectiveSpeechLocale,
  type AssistantCountryCode,
  type AssistantVoiceGender,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import {
  AssistantSpeechController,
  normalizeTextForSpeech,
} from '@/shared/utils/assistantSpeech';
import { VoiceCaptureEngine } from '@/shared/utils/voiceCaptureEngine';
import type { ProctorEventItem, ProctorViolationType } from '@/features/interviewer/types';

export type CameraStatus = 'off' | 'requesting' | 'active' | 'denied' | 'unsupported';
export type FacePresenceStatus = 'ok' | 'movement' | 'away' | 'multiple' | 'dark';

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

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface DetectedFaceLike {
  boundingBox?: { x: number; y: number; width: number; height: number };
}

interface FaceDetectorLike {
  detect: (source: HTMLCanvasElement) => Promise<DetectedFaceLike[]>;
}

type FaceDetectorCtor = new (options?: {
  fastMode?: boolean;
  maxDetectedFaces?: number;
}) => FaceDetectorLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function getFaceDetectorInstance(): FaceDetectorLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { FaceDetector?: FaceDetectorCtor };
  if (typeof w.FaceDetector !== 'function') return null;
  try {
    return new w.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
  } catch {
    return null;
  }
}

function playProctorBeep(critical: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const W = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = W.AudioContext ?? W.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = critical ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(critical ? 880 : 660, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // AudioContext blocked or unsupported
  }
}

export function stripSpeechMarkup(markdownText: string): string {
  return normalizeTextForSpeech(markdownText);
}

interface UseInterviewerMediaOptions {
  initialLang?: InterviewerLangCode;
  initialCountry?: AssistantCountryCode;
  initialGender?: AssistantVoiceGender;
  sessionActive: boolean;
  proctoringEnabled: boolean;
  voiceConversationEnabled: boolean;
  isBusyThinking: boolean;
  onFinalSpokenAnswer: (spokenText: string) => void | Promise<void>;
  onInterimTranscript?: (interim: string) => void;
  onProctorWarning?: (event: ProctorEventItem) => void;
}

export function useInterviewerMedia({
  initialLang,
  initialCountry,
  initialGender,
  sessionActive,
  proctoringEnabled,
  voiceConversationEnabled,
  isBusyThinking,
  onFinalSpokenAnswer,
  onInterimTranscript,
  onProctorWarning,
}: UseInterviewerMediaOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceCaptureRef = useRef<VoiceCaptureEngine | null>(null);
  const isListeningDesiredRef = useRef(false);
  const isTranscribingRef = useRef(false);
  const speechControllerRef = useRef<AssistantSpeechController>(new AssistantSpeechController());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceDetectorRef = useRef<FaceDetectorLike | null>(null);

  const prevGrayFrameRef = useRef<Float32Array | null>(null);
  const prevAvgLumaRef = useRef<number | null>(null);
  const prevFaceCenterRef = useRef<{ x: number; y: number } | null>(null);
  const motionStreakRef = useRef(0);
  const missingFaceStreakRef = useRef(0);
  const cameraStartedAtRef = useRef(0);
  const warningTimerRef = useRef<number | undefined>(undefined);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('off');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraVisibilityOk, setCameraVisibilityOk] = useState(true);
  const [faceStatus, setFaceStatus] = useState<FacePresenceStatus>('ok');
  const [motionLevelPct, setMotionLevelPct] = useState(0);
  const [proctorEvents, setProctorEvents] = useState<ProctorEventItem[]>([]);
  const [activeWarningAlert, setActiveWarningAlert] = useState<ProctorEventItem | null>(null);
  const [integrityScorePct, setIntegrityScorePct] = useState(100);

  const [lang, setLang] = useState<InterviewerLangCode>(() => getSavedAiLanguage(initialLang));
  const [voiceCountry, setVoiceCountry] = useState<AssistantCountryCode>(() =>
    getSavedAiVoiceCountry(initialCountry),
  );
  const [voiceGender, setVoiceGender] = useState<AssistantVoiceGender>(() =>
    getSavedAiVoiceGender(initialGender),
  );

  useEffect(() => {
    if (initialLang) setLang(initialLang);
  }, [initialLang]);

  useEffect(() => {
    if (initialCountry) setVoiceCountry(initialCountry);
  }, [initialCountry]);

  useEffect(() => {
    if (initialGender) setVoiceGender(initialGender);
  }, [initialGender]);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const isSpeechSupported =
    (typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)) ||
    getSpeechRecognitionCtor() !== null;
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const activeRef = useRef(sessionActive);
  const voiceLoopRef = useRef(voiceConversationEnabled);
  const isSpeakingRef = useRef(false);
  const isBusyRef = useRef(isBusyThinking);
  const onFinalRef = useRef(onFinalSpokenAnswer);
  const onInterimRef = useRef(onInterimTranscript);
  const onWarningRef = useRef(onProctorWarning);
  const lastEventTsRef = useRef<Record<string, number>>({});

  activeRef.current = sessionActive;
  voiceLoopRef.current = voiceConversationEnabled;
  isSpeakingRef.current = isSpeaking;
  isBusyRef.current = isBusyThinking;
  onFinalRef.current = onFinalSpokenAnswer;
  onInterimRef.current = onInterimTranscript;
  onWarningRef.current = onProctorWarning;

  const dismissWarningAlert = useCallback(() => {
    window.clearTimeout(warningTimerRef.current);
    setActiveWarningAlert(null);
  }, []);

  const appendProctorViolation = useCallback(
    (
      type: ProctorViolationType,
      severity: ProctorEventItem['severity'],
      message: string,
      deductionPct: number,
    ) => {
      const now = Date.now();
      const prevTs = lastEventTsRef.current[type] ?? 0;
      if (now - prevTs < 3200) return;
      lastEventTsRef.current[type] = now;

      const eventItem: ProctorEventItem = {
        id: `proctor-${now}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        type,
        severity,
        message,
        deductionPct,
      };

      setProctorEvents((prev) => [eventItem, ...prev]);
      setIntegrityScorePct((prev) => Math.max(0, prev - deductionPct));
      setActiveWarningAlert(eventItem);
      window.clearTimeout(warningTimerRef.current);
      warningTimerRef.current = window.setTimeout(() => {
        setActiveWarningAlert((curr) => (curr?.id === eventItem.id ? null : curr));
      }, 6000);

      playProctorBeep(severity === 'critical');
      onWarningRef.current?.(eventItem);
    },
    [],
  );

  const resetProctorTelemetry = useCallback(() => {
    setProctorEvents([]);
    setActiveWarningAlert(null);
    setIntegrityScorePct(100);
    setCameraVisibilityOk(true);
    setFaceStatus('ok');
    setMotionLevelPct(0);
    lastEventTsRef.current = {};
    prevGrayFrameRef.current = null;
    prevAvgLumaRef.current = null;
    prevFaceCenterRef.current = null;
    motionStreakRef.current = 0;
    missingFaceStreakRef.current = 0;
  }, []);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevGrayFrameRef.current = null;
    prevAvgLumaRef.current = null;
    prevFaceCenterRef.current = null;
    motionStreakRef.current = 0;
    missingFaceStreakRef.current = 0;
    setMotionLevelPct(0);
    setFaceStatus('ok');
    setCameraStatus('off');
  }, []);

  const startCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unsupported');
      setCameraError('Camera access is not supported in this browser environment.');
      return;
    }

    const existing = streamRef.current;
    if (existing && existing.getTracks().some((t) => t.readyState === 'live')) {
      cameraStartedAtRef.current = Date.now();
      setCameraStatus('active');
      setCameraVisibilityOk(true);
      return;
    }

    stopCamera();
    setCameraStatus('requesting');
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      cameraStartedAtRef.current = Date.now();
      setCameraStatus('active');
      setCameraVisibilityOk(true);
      setFaceStatus('ok');
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Camera permission denied. Allow webcam access for proctored monitoring or continue unproctored.'
          : 'Unable to start webcam. Verify another app is not locking your camera.';
      setCameraStatus('denied');
      setCameraError(msg);
      if (activeRef.current) {
        appendProctorViolation(
          'camera-denied',
          'warning',
          'Camera permission unavailable — session logged as unproctored.',
          5,
        );
      }
    }
  }, [appendProctorViolation, stopCamera]);

  const attachVideoElement = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    speechControllerRef.current.stop();
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    voiceCaptureRef.current?.setPaused(
      isBusyRef.current || isTranscribingRef.current,
    );
  }, []);

  const stopListening = useCallback(() => {
    isListeningDesiredRef.current = false;
    voiceCaptureRef.current?.stop();
    voiceCaptureRef.current = null;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already-stopped errors
      }
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const startWebSpeechFallback = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError('Microphone permission denied or browser audio capture unavailable.');
      return;
    }

    const prevRec = recognitionRef.current;
    if (prevRec) {
      prevRec.onresult = null;
      prevRec.onerror = null;
      prevRec.onend = null;
      try {
        prevRec.stop();
      } catch {
        // Ignore stop error
      }
    }

    try {
      const rec = new Ctor();
      rec.continuous = voiceLoopRef.current;
      rec.interimResults = true;
      rec.lang = resolveEffectiveSpeechLocale(lang, voiceCountry);

      rec.onresult = (event) => {
        let interim = '';
        let finalSeg = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const r = event.results[i];
          const txt = r?.[0]?.transcript ?? '';
          if (r?.isFinal) finalSeg += `${txt} `;
          else interim += txt;
        }
        if (interim.trim()) {
          setInterimText(interim.trim());
          onInterimRef.current?.(interim.trim());
        }
        if (finalSeg.trim()) {
          setInterimText('');
          if (!voiceLoopRef.current) {
            stopListening();
          }
          void onFinalRef.current(finalSeg.trim());
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'aborted') return;
        if (ev.error === 'no-speech' && voiceLoopRef.current) return;
        setVoiceError(
          ev.error === 'not-allowed'
            ? 'Microphone permission denied. Allow mic access or type your answer in chat.'
            : `Speech capture error (${ev.error}).`,
        );
        stopListening();
      };

      rec.onend = () => {
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        setIsListening(false);
        setInterimText('');
        if (
          activeRef.current &&
          voiceLoopRef.current &&
          !isSpeakingRef.current &&
          !isBusyRef.current
        ) {
          window.setTimeout(() => {
            if (
              activeRef.current &&
              voiceLoopRef.current &&
              !isSpeakingRef.current &&
              !isBusyRef.current &&
              !recognitionRef.current &&
              !voiceCaptureRef.current
            ) {
              startWebSpeechFallback();
            }
          }, 260);
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setVoiceError('Unable to start microphone capture.');
      setIsListening(false);
    }
  }, [lang, voiceCountry, stopListening]);

  const startListening = useCallback(() => {
    stopListening();
    setVoiceError(null);
    isListeningDesiredRef.current = true;

    const engine = new VoiceCaptureEngine({
      preRollMs: 600,
      silenceHangoverMs: 1650,
      minSpeechMs: 260,
      onSpeechStateChange: (speaking) => {
        if (speaking && isListeningDesiredRef.current) {
          setInterimText('Hearing your answer...');
        }
      },
      onUtteranceCaptured: (wavBlob) => {
        if (!isListeningDesiredRef.current) return;
        isTranscribingRef.current = true;
        engine.setPaused(true);
        setInterimText('Transcribing your speech with Whisper AI...');

        const whisperLang =
          lang === 'hinglish' || voiceCountry === 'IN'
            ? undefined
            : lang.split('-')[0] || undefined;

        void transcribeVoiceClip(
          wavBlob,
          whisperLang,
          'Technical software engineering mock interview response.',
        )
          .then((res) => {
            const cleaned = res.text.trim();
            setInterimText('');
            if (!cleaned || /^[\s.,!?-]+$/.test(cleaned)) return;
            if (!voiceLoopRef.current) {
              stopListening();
            }
            void onFinalRef.current(cleaned);
          })
          .catch((err) => {
            setInterimText('');
            setVoiceError(
              err instanceof Error ? err.message : 'Whisper transcription failed.',
            );
          })
          .finally(() => {
            isTranscribingRef.current = false;
            engine.setPaused(isSpeakingRef.current || isBusyRef.current);
          });
      },
    });

    voiceCaptureRef.current = engine;
    setIsListening(true);
    engine.setPaused(isSpeakingRef.current || isBusyRef.current);

    void engine.start().catch(() => {
      if (voiceCaptureRef.current === engine) {
        voiceCaptureRef.current = null;
      }
      engine.stop();
      if (isListeningDesiredRef.current) {
        startWebSpeechFallback();
      }
    });
  }, [lang, voiceCountry, startWebSpeechFallback, stopListening]);

  useEffect(() => {
    voiceCaptureRef.current?.setPaused(
      isSpeaking || isBusyThinking || isTranscribingRef.current,
    );
  }, [isSpeaking, isBusyThinking]);

  useEffect(() => {
    const targetRecLang = resolveEffectiveSpeechLocale(lang, voiceCountry);
    if (isListening && recognitionRef.current && recognitionRef.current.lang !== targetRecLang) {
      startWebSpeechFallback();
    }
  }, [isListening, lang, voiceCountry, startWebSpeechFallback]);

  const speak = useCallback(
    (text: string, langOverride?: InterviewerLangCode) => {
      if (!isTtsSupported || !text.trim()) return;
      if (voiceCaptureRef.current) {
        voiceCaptureRef.current.setPaused(true);
      } else if (recognitionRef.current) {
        stopListening();
      }
      speechControllerRef.current.stop();

      const targetLang = langOverride ?? lang;
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      void speechControllerRef.current.speak(
        text,
        {
          language: targetLang,
          country: voiceCountry,
          gender: voiceGender,
        },
        {
          onStart: () => {
            isSpeakingRef.current = true;
            setIsSpeaking(true);
            voiceCaptureRef.current?.setPaused(true);
          },
          onEnd: () => {
            isSpeakingRef.current = false;
            setIsSpeaking(false);
            if (activeRef.current && voiceLoopRef.current && !isBusyRef.current) {
              if (voiceCaptureRef.current?.isRunning()) {
                voiceCaptureRef.current.setPaused(false);
              } else {
                startListening();
              }
            }
          },
        },
      );
    },
    [isTtsSupported, lang, voiceCountry, voiceGender, startListening, stopListening],
  );

  // Automatic camera start/stop tied to active proctored interview session
  useEffect(() => {
    if (sessionActive && proctoringEnabled) {
      void startCamera();
    } else {
      stopCamera();
    }
  }, [sessionActive, proctoringEnabled, startCamera, stopCamera]);

  // Browser Tab-Switch, Window Focus, Cheating Shortcuts & Context-Menu Integrity Listeners
  useEffect(() => {
    if (!sessionActive || !proctoringEnabled) return undefined;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        appendProctorViolation(
          'tab-switch',
          'critical',
          'Tab switch or minimized browser detected during live interview!',
          10,
        );
      }
    };

    const handleWindowBlur = () => {
      if (document.visibilityState === 'visible') {
        appendProctorViolation(
          'window-blur',
          'warning',
          'Window lost focus — stay inside the interview window.',
          6,
        );
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const isDevTools =
        e.key === 'F12' ||
        (mod && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase())) ||
        (mod && e.key.toLowerCase() === 'u') ||
        e.key === 'PrintScreen';
      if (isDevTools) {
        e.preventDefault();
        appendProctorViolation(
          'cheating-shortcut',
          'critical',
          'Restricted shortcut / developer tools attempt blocked by Proctor.',
          10,
        );
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName !== 'TEXTAREA' && target.tagName !== 'INPUT') {
        e.preventDefault();
        appendProctorViolation(
          'cheating-shortcut',
          'warning',
          'Right-click inspection blocked while proctoring is active.',
          4,
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('contextmenu', handleContextMenu);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [sessionActive, proctoringEnabled, appendProctorViolation]);

  // Real-time Movement, Lighting, Presence & Face-Tracking Proctor Loop (~800ms)
  useEffect(() => {
    if (!sessionActive || !proctoringEnabled || cameraStatus !== 'active') return undefined;

    if (!canvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 48;
      canvasRef.current = c;
    }
    if (!faceDetectorRef.current) {
      faceDetectorRef.current = getFaceDetectorInstance();
    }

    let cancelled = false;
    const interval = window.setInterval(async () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const w = 64;
      const h = 48;
      ctx.drawImage(video, 0, 0, w, h);
      const frame = ctx.getImageData(0, 0, w, h).data;
      const pixelCount = w * h;
      const gray = new Float32Array(pixelCount);

      let totalLuma = 0;
      let centerSum = 0;
      let centerSqSum = 0;
      let centerCount = 0;

      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const pIdx = y * w + x;
          const dIdx = pIdx * 4;
          const lum = 0.2126 * frame[dIdx] + 0.7152 * frame[dIdx + 1] + 0.0722 * frame[dIdx + 2];
          gray[pIdx] = lum;
          totalLuma += lum;
          if (x >= 14 && x <= 50 && y >= 6 && y <= 42) {
            centerSum += lum;
            centerSqSum += lum * lum;
            centerCount += 1;
          }
        }
      }

      const avgLuma = totalLuma / Math.max(1, pixelCount);
      const isDarkOrCovered = avgLuma < 15;
      setCameraVisibilityOk(!isDarkOrCovered);

      // Compute normalized frame-to-frame motion percentage
      let rawMotionPct = 0;
      const prevGray = prevGrayFrameRef.current;
      const prevAvg = prevAvgLumaRef.current;
      if (prevGray && prevAvg !== null) {
        const globalShift = Math.abs(avgLuma - prevAvg);
        let movedPixels = 0;
        if (globalShift < 16) {
          for (let i = 0; i < pixelCount; i += 1) {
            if (Math.abs(gray[i] - prevGray[i]) > 24) {
              movedPixels += 1;
            }
          }
          rawMotionPct = Math.round((movedPixels / pixelCount) * 100);
        }
      }
      prevGrayFrameRef.current = gray;
      prevAvgLumaRef.current = avgLuma;
      setMotionLevelPct(Math.min(100, rawMotionPct * 2));

      // Skip initial 1.6s auto-exposure settle after camera opens
      if (Date.now() - cameraStartedAtRef.current < 1600) {
        return;
      }

      if (isDarkOrCovered) {
        setFaceStatus('dark');
        appendProctorViolation(
          'camera-dark',
          'warning',
          'Camera feed covered or too dark to verify candidate presence!',
          6,
        );
        return;
      }

      // Check excessive body/head movement
      if (rawMotionPct >= 14) {
        motionStreakRef.current += 1;
      } else {
        motionStreakRef.current = 0;
      }

      if (rawMotionPct >= 25 || motionStreakRef.current >= 2) {
        motionStreakRef.current = 0;
        setFaceStatus('movement');
        appendProctorViolation(
          'excessive-movement',
          rawMotionPct >= 28 ? 'critical' : 'warning',
          'Too much movement detected! Sit steady and face the camera.',
          rawMotionPct >= 28 ? 8 : 5,
        );
      } else {
        // Optional Chromium native FaceDetector + spatial contrast fallback
        const detector = faceDetectorRef.current;
        if (detector) {
          try {
            const faces = await detector.detect(canvas);
            if (cancelled) return;
            if (faces.length > 1) {
              missingFaceStreakRef.current = 0;
              setFaceStatus('multiple');
              appendProctorViolation(
                'multiple-faces',
                'critical',
                'Multiple faces detected in frame — suspicious presence warning!',
                15,
              );
              return;
            }
            if (faces.length === 0) {
              missingFaceStreakRef.current += 1;
              if (missingFaceStreakRef.current >= 2) {
                setFaceStatus('away');
                appendProctorViolation(
                  'face-missing',
                  'critical',
                  'Face not visible in camera — avoid looking away or leaving frame!',
                  10,
                );
              }
              return;
            }

            missingFaceStreakRef.current = 0;
            const box = faces[0]?.boundingBox;
            if (box) {
              const cx = (box.x + box.width / 2) / w;
              const cy = (box.y + box.height / 2) / h;
              const prevCenter = prevFaceCenterRef.current;
              prevFaceCenterRef.current = { x: cx, y: cy };

              if (cx < 0.18 || cx > 0.82 || cy > 0.84) {
                setFaceStatus('away');
                appendProctorViolation(
                  'looking-away',
                  'warning',
                  'Candidate turned or shifted away from screen center.',
                  7,
                );
                return;
              }
              if (prevCenter && Math.hypot(cx - prevCenter.x, cy - prevCenter.y) > 0.24) {
                setFaceStatus('movement');
                appendProctorViolation(
                  'excessive-movement',
                  'warning',
                  'Sudden head/position shift detected — stay centered.',
                  5,
                );
                return;
              }
            }
            setFaceStatus('ok');
          } catch {
            // If runtime FaceDetector errors, fall back cleanly on next check
            faceDetectorRef.current = null;
          }
        } else {
          // Canvas center detail check fallback when FaceDetector API is absent
          const meanCenter = centerSum / Math.max(1, centerCount);
          const centerVar = Math.max(0, centerSqSum / Math.max(1, centerCount) - meanCenter * meanCenter);
          const centerStdDev = Math.sqrt(centerVar);
          if (centerStdDev < 8.5) {
            missingFaceStreakRef.current += 1;
            if (missingFaceStreakRef.current >= 2) {
              setFaceStatus('away');
              appendProctorViolation(
                'camera-away',
                'critical',
                'Candidate appears out of camera frame — stay centered on screen.',
                8,
              );
              return;
            }
          } else {
            missingFaceStreakRef.current = 0;
          }
          setFaceStatus('ok');
        }
      }
    }, 800);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [sessionActive, proctoringEnabled, cameraStatus, appendProctorViolation]);

  // Clean up camera, mic, and TTS on unmount or session finish
  useEffect(() => {
    if (!sessionActive) {
      stopListening();
      stopSpeaking();
    }
  }, [sessionActive, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      window.clearTimeout(warningTimerRef.current);
      stopCamera();
      stopListening();
      stopSpeaking();
    };
  }, [stopCamera, stopListening, stopSpeaking]);

  const reportPasteAttempt = useCallback(() => {
    if (!sessionActive || !proctoringEnabled) return;
    appendProctorViolation(
      'paste-detected',
      'critical',
      'Clipboard paste detected! Type or speak your own answer.',
      12,
    );
  }, [sessionActive, proctoringEnabled, appendProctorViolation]);

  return {
    attachVideoElement,
    cameraStatus,
    cameraError,
    cameraVisibilityOk,
    faceStatus,
    motionLevelPct,
    proctorEvents,
    activeWarningAlert,
    dismissWarningAlert,
    integrityScorePct,
    startCamera,
    stopCamera,
    resetProctorTelemetry,
    reportPasteAttempt,
    lang,
    setLang,
    autoSpeak,
    setAutoSpeak,
    isSpeechSupported,
    isTtsSupported,
    isListening,
    isSpeaking,
    interimText,
    voiceError,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}

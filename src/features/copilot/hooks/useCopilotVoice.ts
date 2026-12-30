import { useCallback, useRef } from 'react';
import type {
  AssistantCountryCode,
  AssistantVoiceGender,
  InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { useVoiceCapture } from '../voice/useVoiceCapture';
import { useVoiceSpeaker } from '../voice/useVoiceSpeaker';

/**
 * Clean thin coordinator combining `useVoiceCapture` (listening) and
 * `useVoiceSpeaker` (speaking) for seamless Gemini-Live-style conversation.
 */
export function useCopilotVoice(options: {
  language: InterviewerLangCode;
  country: AssistantCountryCode;
  gender: AssistantVoiceGender;
  isBusy: boolean;
  onTranscriptReady: (text: string) => void;
  onError: (message: string) => void;
}) {
  const resumeFallbackRef = useRef<() => void>(() => {});

  const speaker = useVoiceSpeaker({
    language: options.language,
    country: options.country,
    gender: options.gender,
    onSpeakEnd: () => {
      resumeFallbackRef.current();
    },
  });

  const capture = useVoiceCapture({
    language: options.language,
    country: options.country,
    isPaused: options.isBusy || speaker.isSpeaking,
    onTranscriptReady: options.onTranscriptReady,
    onError: options.onError,
  });

  resumeFallbackRef.current = capture.resumeFallbackSpeechIfActive;

  const startLiveSession = useCallback(async () => {
    speaker.stopSpeaking();
    await capture.startCapture();
  }, [capture, speaker]);

  const stopLiveSession = useCallback(() => {
    speaker.stopSpeaking();
    capture.stopCapture();
  }, [capture, speaker]);

  const interruptAndListen = useCallback(() => {
    speaker.stopSpeaking();
    if (!capture.isCaptureActive) {
      void capture.startCapture();
    } else {
      capture.resumeFallbackSpeechIfActive();
    }
  }, [capture, speaker]);

  return {
    isLiveMode: capture.isCaptureActive,
    isListening: capture.isListening,
    isUserSpeaking: capture.isUserSpeaking,
    isTranscribing: capture.isTranscribing,
    livePreviewText: capture.livePreviewText,
    micLevel: capture.micLevel,
    isSpeaking: speaker.isSpeaking,
    startLiveSession,
    stopLiveSession,
    sendBufferedNow: capture.flushCaptureNow,
    speakText: speaker.speakText,
    stopSpeaking: speaker.stopSpeaking,
    interruptAndListen,
  };
}

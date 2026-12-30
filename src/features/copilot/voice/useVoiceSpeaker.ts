import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AssistantCountryCode,
  AssistantVoiceGender,
  InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { AssistantSpeechController } from '@/shared/utils/assistantSpeech';

/**
 * Dedicated hook handling ONLY voice output & playback ("kaise voice me respond kare").
 */
export function useVoiceSpeaker(options: {
  language: InterviewerLangCode;
  country: AssistantCountryCode;
  gender: AssistantVoiceGender;
  onSpeakStart?: () => void;
  onSpeakEnd?: () => void;
}) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const controllerRef = useRef<AssistantSpeechController>(new AssistantSpeechController());
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const stopSpeaking = useCallback(() => {
    controllerRef.current.stop();
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback((text: string) => {
    if (!text.trim()) return;
    setIsSpeaking(true);
    optionsRef.current.onSpeakStart?.();

    void controllerRef.current.speak(
      text,
      {
        language: optionsRef.current.language,
        country: optionsRef.current.country,
        gender: optionsRef.current.gender,
      },
      {
        onStart: () => {
          setIsSpeaking(true);
          optionsRef.current.onSpeakStart?.();
        },
        onEnd: () => {
          setIsSpeaking(false);
          optionsRef.current.onSpeakEnd?.();
        },
      },
    );
  }, []);

  useEffect(() => stopSpeaking, [stopSpeaking]);

  return {
    isSpeaking,
    speakText,
    stopSpeaking,
  };
}

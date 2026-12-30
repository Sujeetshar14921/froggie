export type InterviewerLangCode =
  | 'en-IN'
  | 'en-US'
  | 'hi-IN'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE'
  | 'ta-IN'
  | 'te-IN'
  | 'bn-IN'
  | 'mr-IN'
  | 'ja-JP';

export interface InterviewLanguageMeta {
  code: InterviewerLangCode;
  shortCode: string;
  label: string;
  promptLanguageName: string;
  sampleGreetingHint: string;
}

export const INTERVIEW_LANGUAGES: InterviewLanguageMeta[] = [
  {
    code: 'en-IN',
    shortCode: 'EN-IN',
    label: 'English (India)',
    promptLanguageName: 'English',
    sampleGreetingHint: 'Conducted in clear, natural English.',
  },
  {
    code: 'en-US',
    shortCode: 'EN-US',
    label: 'English (US)',
    promptLanguageName: 'English',
    sampleGreetingHint: 'Conducted in clear, natural US English.',
  },
  {
    code: 'hi-IN',
    shortCode: 'HI',
    label: 'Hindi / हिन्दी',
    promptLanguageName: 'Hindi (हिन्दी, natural conversational tone with accurate English tech terms)',
    sampleGreetingHint: 'AI हिन्दी/Hinglish में सवाल पूछेगा और फीडबैक देगा।',
  },
  {
    code: 'es-ES',
    shortCode: 'ES',
    label: 'Spanish (Español)',
    promptLanguageName: 'Spanish (Español)',
    sampleGreetingHint: 'Entrevista en español natural.',
  },
  {
    code: 'fr-FR',
    shortCode: 'FR',
    label: 'French (Français)',
    promptLanguageName: 'French (Français)',
    sampleGreetingHint: 'Entretien technique en français.',
  },
  {
    code: 'de-DE',
    shortCode: 'DE',
    label: 'German (Deutsch)',
    promptLanguageName: 'German (Deutsch)',
    sampleGreetingHint: 'Technisches Interview auf Deutsch.',
  },
  {
    code: 'ta-IN',
    shortCode: 'TA',
    label: 'Tamil (தமிழ்)',
    promptLanguageName: 'Tamil (தமிழ், keeping programming keywords in English)',
    sampleGreetingHint: 'தமிழில் நேர்காணல் கேள்விகள்.',
  },
  {
    code: 'te-IN',
    shortCode: 'TE',
    label: 'Telugu (తెలుగు)',
    promptLanguageName: 'Telugu (తెలుగు, keeping programming keywords in English)',
    sampleGreetingHint: 'తెలుగులో ఇంటర్వ్యూ ప్రశ్నలు.',
  },
  {
    code: 'bn-IN',
    shortCode: 'BN',
    label: 'Bengali (বাংলা)',
    promptLanguageName: 'Bengali (বাংলা, keeping programming keywords in English)',
    sampleGreetingHint: 'বাংলায় ইন্টারভিউ প্রশ্ন ও ফিডব্যাক।',
  },
  {
    code: 'mr-IN',
    shortCode: 'MR',
    label: 'Marathi (मराठी)',
    promptLanguageName: 'Marathi (मराठी, keeping programming keywords in English)',
    sampleGreetingHint: 'मराठीत मुलाखত প্রশ্ন.',
  },
  {
    code: 'ja-JP',
    shortCode: 'JA',
    label: 'Japanese (日本語)',
    promptLanguageName: 'Japanese (日本語)',
    sampleGreetingHint: '日本語での技術面接。',
  },
];

export function getInterviewLanguageMeta(code: string): InterviewLanguageMeta {
  return (
    INTERVIEW_LANGUAGES.find((l) => l.code === code) ??
    INTERVIEW_LANGUAGES[0]
  );
}

export const AI_LANGUAGE_STORAGE_KEY = 'froggie_ai_language_v1';

export function isValidAiLanguageCode(raw: unknown): raw is InterviewerLangCode {
  return (
    typeof raw === 'string' &&
    INTERVIEW_LANGUAGES.some((item) => item.code === raw)
  );
}

export function getSavedAiLanguage(prefLang?: unknown): InterviewerLangCode {
  if (isValidAiLanguageCode(prefLang)) return prefLang;
  try {
    const stored = localStorage.getItem(AI_LANGUAGE_STORAGE_KEY);
    if (isValidAiLanguageCode(stored)) return stored;
  } catch {
    // Ignore storage read errors
  }
  return 'en-IN';
}

export function saveAiLanguageLocally(code: InterviewerLangCode): void {
  try {
    localStorage.setItem(AI_LANGUAGE_STORAGE_KEY, code);
  } catch {
    // Ignore storage write errors
  }
}

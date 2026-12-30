import { STORAGE_KEYS } from '@/shared/constants/storageKeys';

export type InterviewerLangCode =
  | 'en-IN'
  | 'en-US'
  | 'hinglish'
  | 'hi-IN'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE'
  | 'ta-IN'
  | 'te-IN'
  | 'bn-IN'
  | 'mr-IN'
  | 'ja-JP';

export type AssistantCountryCode =
  | 'IN'
  | 'US'
  | 'GB'
  | 'AU'
  | 'CA'
  | 'IE'
  | 'DE'
  | 'FR'
  | 'ES'
  | 'JP';

export type AssistantVoiceGender = 'female' | 'male';

export interface AssistantCountryMeta {
  code: AssistantCountryCode;
  label: string;
  accentHint: string;
  englishLocale: string;
}

export const ASSISTANT_COUNTRIES: AssistantCountryMeta[] = [
  { code: 'IN', label: 'India (IN)', accentHint: 'Warm Indian accent', englishLocale: 'en-IN' },
  { code: 'US', label: 'United States (US)', accentHint: 'American accent', englishLocale: 'en-US' },
  { code: 'GB', label: 'United Kingdom (UK)', accentHint: 'British accent', englishLocale: 'en-GB' },
  { code: 'AU', label: 'Australia (AU)', accentHint: 'Australian accent', englishLocale: 'en-AU' },
  { code: 'CA', label: 'Canada (CA)', accentHint: 'Canadian accent', englishLocale: 'en-CA' },
  { code: 'IE', label: 'Ireland (IE)', accentHint: 'Irish accent', englishLocale: 'en-IE' },
  { code: 'DE', label: 'Germany (DE)', accentHint: 'German / European English accent', englishLocale: 'en-GB' },
  { code: 'FR', label: 'France (FR)', accentHint: 'French accent', englishLocale: 'en-GB' },
  { code: 'ES', label: 'Spain (ES)', accentHint: 'Spanish accent', englishLocale: 'en-GB' },
  { code: 'JP', label: 'Japan (JP)', accentHint: 'Japanese accent', englishLocale: 'en-US' },
];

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
    code: 'hinglish',
    shortCode: 'HI-EN',
    label: 'Hinglish (Hindi + English)',
    promptLanguageName:
      'Hinglish (natural friendly mix of everyday Hindi + English in easy Roman/Latin words)',
    sampleGreetingHint: 'AI friendly Hinglish mein baat karega — fun, clear aur natural.',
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

export const AI_LANGUAGE_STORAGE_KEY = STORAGE_KEYS.aiLanguage;
export const AI_VOICE_COUNTRY_STORAGE_KEY = STORAGE_KEYS.aiVoiceCountry;
export const AI_VOICE_GENDER_STORAGE_KEY = STORAGE_KEYS.aiVoiceGender;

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

export function isValidAssistantCountryCode(raw: unknown): raw is AssistantCountryCode {
  return (
    typeof raw === 'string' &&
    ASSISTANT_COUNTRIES.some((item) => item.code === raw.toUpperCase())
  );
}

export function getCountryMeta(code?: string): AssistantCountryMeta {
  const upper = (code ?? 'IN').toUpperCase();
  return ASSISTANT_COUNTRIES.find((c) => c.code === upper) ?? ASSISTANT_COUNTRIES[0];
}

export function getSavedAiVoiceCountry(prefCountry?: unknown): AssistantCountryCode {
  if (isValidAssistantCountryCode(prefCountry)) return prefCountry.toUpperCase() as AssistantCountryCode;
  try {
    const stored = localStorage.getItem(AI_VOICE_COUNTRY_STORAGE_KEY);
    if (isValidAssistantCountryCode(stored)) return stored.toUpperCase() as AssistantCountryCode;
  } catch {
    // Ignore storage read errors
  }
  return 'IN';
}

export function saveAiVoiceCountryLocally(code: AssistantCountryCode): void {
  try {
    localStorage.setItem(AI_VOICE_COUNTRY_STORAGE_KEY, code);
  } catch {
    // Ignore storage write errors
  }
}

export function getSavedAiVoiceGender(prefGender?: unknown): AssistantVoiceGender {
  if (prefGender === 'male' || prefGender === 'female') return prefGender;
  try {
    const stored = localStorage.getItem(AI_VOICE_GENDER_STORAGE_KEY);
    if (stored === 'male' || stored === 'female') return stored;
  } catch {
    // Ignore storage read errors
  }
  return 'female';
}

export function saveAiVoiceGenderLocally(gender: AssistantVoiceGender): void {
  try {
    localStorage.setItem(AI_VOICE_GENDER_STORAGE_KEY, gender);
  } catch {
    // Ignore storage write errors
  }
}

export function resolveEffectiveSpeechLocale(
  lang: InterviewerLangCode,
  country: AssistantCountryCode,
): string {
  if (lang === 'en-IN' || lang === 'en-US') {
    return getCountryMeta(country).englishLocale;
  }
  if (lang === 'hinglish') {
    return country === 'IN' ? 'hi-IN' : getCountryMeta(country).englishLocale;
  }
  if (lang === 'es-ES') {
    return country === 'US' ? 'es-US' : 'es-ES';
  }
  if (lang === 'fr-FR') {
    return country === 'CA' ? 'fr-CA' : 'fr-FR';
  }
  return lang;
}

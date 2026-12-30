import {
  getCountryMeta,
  resolveEffectiveSpeechLocale,
  type AssistantCountryCode,
  type AssistantVoiceGender,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';

export interface AssistantSpeechConfig {
  language: InterviewerLangCode;
  country: AssistantCountryCode;
  gender: AssistantVoiceGender;
}

const KNOWN_FEMALE_VOICE_TOKENS = [
  'female', 'woman', 'girl', 'aria', 'jenny', 'michelle', 'ana', 'sonia', 'libby',
  'maisie', 'natasha', 'clara', 'neerja', 'swara', 'kalpana', 'heera', 'zira',
  'hazel', 'susan', 'samantha', 'victoria', 'karen', 'moira', 'tessa', 'veena',
  'lekha', 'aditi', 'raveena', 'kajal', 'ananya', 'shruti', 'pallavi', 'tanishaa',
  'nanami', 'elvira', 'denise', 'katja', 'amala', 'catherine', 'ava', 'allison',
];

const KNOWN_MALE_VOICE_TOKENS = [
  'male', 'man', 'boy', 'guy', 'ryan', 'thomas', 'william', 'liam', 'prabhat',
  'madhur', 'ravi', 'hemant', 'david', 'mark', 'george', 'daniel', 'alex', 'fred',
  'rishi', 'oliver', 'christopher', 'eric', 'andrew', 'brian', 'davis', 'tony',
  'jason', 'keita', 'alvaro', 'henri', 'conrad', 'killian', 'mohit', 'arjun',
];

const PRESERVE_ACRONYMS = new Set([
  'ATS', 'API', 'SDK', 'CLI', 'PDF', 'SQL', 'CSS', 'HTML', 'DOM', 'JWT',
  'OOP', 'HTTP', 'HTTPS', 'URL', 'AI', 'ML', 'LLM', 'LLMS', 'REST', 'JSON',
]);

const NON_LATIN_SCRIPT_REGEX =
  /[\u0900-\u097F\u0980-\u09FF\u0B80-\u0BFF\u0C00-\u0C7F\u3040-\u30FF\u4E00-\u9FFF]/;

/**
 * Cleans markdown, code syntax, underscores, CamelCase, and letter-spelling triggers
 * so browser Text-to-Speech pronounces full natural words instead of spelling "h, e, l, l, o".
 */
export function normalizeTextForSpeech(rawText: string): string {
  let cleaned = rawText
    .replace(/```[\s\S]*?```/g, ' Code snippet shown on screen. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*~>]/g, ' ')
    .replace(/[•→]/g, ', ');

  // Fix spaced single-letter sequences like "h e l l o" -> "hello"
  cleaned = cleaned.replace(/\b((?:[a-z]\s+){2,}[a-z])\b/g, (full) =>
    full.replace(/\s+/g, ''),
  );

  // Make filenames & routes spoken naturally rather than spelled or paused abruptly
  cleaned = cleaned
    .replace(/\bLaTeX\b/gi, 'Lay tek')
    .replace(/\bcover-letter\.tex\b/gi, 'cover letter')
    .replace(/\bresume\.tex\b/gi, 'resume')
    .replace(/\.tex\b/gi, ' dot tex')
    .replace(/\.pdf\b/gi, ' PDF')
    .replace(/\.zip\b/gi, ' zip')
    .replace(/\/([a-z0-9_-]+)/gi, ' $1 ')
    .replace(/_/g, ' ')
    // Split camelCase words cleanly (e.g., "FroggieCopilot" -> "Froggie Copilot")
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    // Lowercase ALL-CAPS ordinary words >= 3 chars (e.g. "HELLO" -> "hello") unless known acronym
    .replace(/\b([A-Z]{3,})\b/g, (word) =>
      PRESERVE_ACRONYMS.has(word) ? word : word.toLowerCase(),
    )
    // Gentle phonetic polish for technical abbreviations so SAPI never trips on them
    .replace(/\bJSON\b/g, 'Jayson')
    .replace(/\bSQL\b/g, 'sequel');

  // Remove emojis/pictographs that some TTS engines spell out awkwardly
  cleaned = cleaned.replace(/[\u{1F300}-\u{1FAFF}]/gu, '');

  return cleaned.replace(/\s+/g, ' ').trim();
}

export function inferVoiceGender(voiceName: string): AssistantVoiceGender | 'neutral' {
  const lower = voiceName.toLowerCase();
  const hasFemale = KNOWN_FEMALE_VOICE_TOKENS.some((tok) =>
    new RegExp(`\\b${tok}\\b`, 'i').test(lower),
  );
  const hasMale = KNOWN_MALE_VOICE_TOKENS.some((tok) =>
    new RegExp(`\\b${tok}\\b`, 'i').test(lower),
  );
  if (hasFemale && !hasMale) return 'female';
  if (hasMale && !hasFemale) return 'male';
  return 'neutral';
}

export function isHighQualityNaturalVoice(voice: Pick<SpeechSynthesisVoice, 'name' | 'localService'>): boolean {
  const lower = voice.name.toLowerCase();
  return (
    lower.includes('natural') ||
    lower.includes('online') ||
    lower.includes('neural') ||
    lower.includes('google') ||
    !voice.localService
  );
}

/**
 * Picks the highest-quality voice matching locale & gender, strongly avoiding legacy
 * offline voices that mispronounce mixed English/Hindi sentences.
 */
export function selectBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  targetLocale: string,
  gender: AssistantVoiceGender,
): { voice: SpeechSynthesisVoice | null; exactGenderMatch: boolean } {
  if (!voices || voices.length === 0) {
    return { voice: null, exactGenderMatch: false };
  }

  const normalizedTarget = targetLocale.toLowerCase();
  const [targetLang, targetRegion = ''] = normalizedTarget.split('-');

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -9999;
  let bestExactGender = false;

  for (const v of voices) {
    const nameLower = v.name.toLowerCase();
    const vLocale = v.lang.toLowerCase().replace('_', '-');
    const [vLang, vRegion = ''] = vLocale.split('-');

    let score = 0;

    if (nameLower.includes('espeak') || nameLower.includes('festival')) {
      score -= 200;
    }
    if (isHighQualityNaturalVoice(v)) {
      score += 65;
    }

    if (vLocale === normalizedTarget) {
      score += 65;
    } else if (vLang === targetLang && targetRegion && vRegion === targetRegion) {
      score += 60;
    } else if (vLang === targetLang) {
      score += 36;
    } else {
      score -= 150;
    }

    const detectedGender = inferVoiceGender(v.name);
    let exactGender = false;
    if (detectedGender === gender) {
      score += 55;
      exactGender = true;
    } else if (detectedGender !== 'neutral') {
      score -= 45;
    }

    if (v.default && vLang === targetLang) {
      score += 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestVoice = v;
      bestExactGender = exactGender;
    }
  }

  return { voice: bestVoice, exactGenderMatch: bestExactGender };
}

export interface SpeechClause {
  text: string;
  locale: string;
}

/**
 * Splits text into short natural clauses and ensures Latin/English clauses NEVER
 * get fed to a non-bilingual regional SAPI voice (which triggers "h, e, l, l, o" spelling).
 */
export function buildSpeechClauses(
  normalizedText: string,
  config: AssistantSpeechConfig,
  voices: SpeechSynthesisVoice[],
): SpeechClause[] {
  if (!normalizedText.trim()) return [];

  const rawSentences = normalizedText
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= 180) {
      chunks.push(sentence);
      continue;
    }
    const subParts = sentence.split(/,\s+/);
    let current = '';
    for (const part of subParts) {
      if ((current + ' ' + part).trim().length > 180 && current) {
        chunks.push(current.trim());
        current = part;
      } else {
        current = current ? `${current}, ${part}` : part;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  const regionalLocale = resolveEffectiveSpeechLocale(config.language, config.country);
  const regionalLangPrefix = regionalLocale.split('-')[0].toLowerCase();
  const englishAccentLocale = getCountryMeta(config.country).englishLocale;
  const hasNaturalRegionalVoice = voices.some((v) => {
    const vLang = v.lang.toLowerCase().replace('_', '-').split('-')[0];
    return vLang === regionalLangPrefix && isHighQualityNaturalVoice(v);
  });

  return chunks.map((clauseText) => {
    const hasNonLatin = NON_LATIN_SCRIPT_REGEX.test(clauseText);
    if (hasNonLatin) {
      return { text: clauseText, locale: regionalLocale };
    }

    // Pure Latin/ASCII sentence (English or Hinglish written in Roman letters)
    if (regionalLangPrefix === 'en') {
      return { text: clauseText, locale: regionalLocale };
    }

    // Only keep non-English regional locale for Latin text if a Neural/Online/Google
    // bilingual voice exists for that exact language; otherwise use country English accent
    // so legacy offline voices never spell words like "h, e, l, l, o".
    if (hasNaturalRegionalVoice) {
      return { text: clauseText, locale: regionalLocale };
    }

    return { text: clauseText, locale: englishAccentLocale };
  });
}

async function ensureVoicesLoaded(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const synth = window.speechSynthesis;
  const initial = synth.getVoices();
  if (initial.length > 0) return initial;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener?.('voiceschanged', finish);
    window.setTimeout(finish, 160);
  });
}

export class AssistantSpeechController {
  private activeRunId = 0;
  private keepAliveTimer: number | null = null;

  stop(): void {
    this.activeRunId += 1;
    this.clearKeepAlive();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private clearKeepAlive(): void {
    if (this.keepAliveTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  async speak(
    rawText: string,
    config: AssistantSpeechConfig,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
    },
  ): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks?.onEnd?.();
      return;
    }

    const normalized = normalizeTextForSpeech(rawText);
    if (!normalized) {
      callbacks?.onEnd?.();
      return;
    }

    this.stop();
    const runId = this.activeRunId;
    const synth = window.speechSynthesis;
    const voices = await ensureVoicesLoaded();
    if (runId !== this.activeRunId) return;

    const clauses = buildSpeechClauses(normalized, config, voices);
    if (clauses.length === 0) {
      callbacks?.onEnd?.();
      return;
    }

    callbacks?.onStart?.();

    // Prevent Chrome's ~15s speechSynthesis stall
    this.keepAliveTimer = window.setInterval(() => {
      if (runId !== this.activeRunId) {
        this.clearKeepAlive();
        return;
      }
      if (synth.speaking && !synth.paused) {
        synth.pause();
        synth.resume();
      }
    }, 10_000);

    const speakNext = (idx: number) => {
      if (runId !== this.activeRunId) return;
      if (idx >= clauses.length) {
        this.clearKeepAlive();
        callbacks?.onEnd?.();
        return;
      }

      const clause = clauses[idx];
      const utt = new SpeechSynthesisUtterance(clause.text);
      utt.lang = clause.locale;

      const { voice, exactGenderMatch } = selectBestSpeechVoice(
        voices,
        clause.locale,
        config.gender,
      );
      if (voice) {
        utt.voice = voice;
        utt.lang = voice.lang || clause.locale;
      }

      // Expressive lively cadence + crisp male/female separation
      utt.rate = config.gender === 'female' ? 1.03 : 0.99;
      if (exactGenderMatch) {
        utt.pitch = config.gender === 'female' ? 1.04 : 0.96;
      } else {
        utt.pitch = config.gender === 'female' ? 1.14 : 0.84;
      }

      let finished = false;
      const onClauseDone = () => {
        if (finished) return;
        finished = true;
        speakNext(idx + 1);
      };

      utt.onend = onClauseDone;
      utt.onerror = onClauseDone;
      synth.speak(utt);
    };

    speakNext(0);
  }
}

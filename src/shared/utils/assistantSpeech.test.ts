import { describe, expect, it } from 'vitest';
import { resolveEffectiveSpeechLocale } from '@/features/interviewer/constants/interviewLanguages';
import {
  buildSpeechClauses,
  normalizeTextForSpeech,
  selectBestSpeechVoice,
} from './assistantSpeech';

function fakeVoice(
  name: string,
  lang: string,
  localService = false,
): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    voiceURI: name,
    default: false,
  };
}

describe('assistantSpeech natural voice & anti-letter-spelling engine', () => {
  it('normalizes spaced letters, ALL-CAPS words, underscores, and LaTeX paths without letter-spelling', () => {
    expect(normalizeTextForSpeech('h e l l o')).toBe('hello');
    expect(normalizeTextForSpeech('HELLO WELCOME BACK')).toBe('hello welcome back');
    expect(normalizeTextForSpeech('Opened Sujeet_Sharma_Resume in /resume for LaTeX ATS check')).toBe(
      'Opened Sujeet Sharma Resume in resume for Lay tek ATS check',
    );
    expect(normalizeTextForSpeech('FroggieCopilot ready for resume.tex')).toBe(
      'Froggie Copilot ready for resume',
    );
  });

  it('routes pure Latin English clauses to country English voice when Hindi voice is legacy offline SAPI', () => {
    const legacyVoices = [
      fakeVoice('Microsoft Hemant - Hindi (India)', 'hi-IN', true),
      fakeVoice('Microsoft Neerja Online (Natural) - English (India)', 'en-IN', false),
    ];

    const clauses = buildSpeechClauses(
      'Hello! Your interview is ready. नमस्ते, चलिए शुरू करते हैं!',
      { language: 'hi-IN', country: 'IN', gender: 'female' },
      legacyVoices,
    );

    expect(clauses.length).toBeGreaterThanOrEqual(2);
    expect(clauses[0].locale).toBe('en-IN');
    expect(clauses[clauses.length - 1].locale).toBe('hi-IN');
  });

  it('selects correct country accent and male vs female natural voice while avoiding espeak', () => {
    const voices = [
      fakeVoice('espeak-ng en-gb', 'en-GB', true),
      fakeVoice('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB', false),
      fakeVoice('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false),
      fakeVoice('Microsoft Jenny Online (Natural) - English (United States)', 'en-US', false),
      fakeVoice('Microsoft Guy Online (Natural) - English (United States)', 'en-US', false),
    ];

    const ukMale = selectBestSpeechVoice(voices, 'en-GB', 'male');
    expect(ukMale.voice?.name).toContain('Ryan');
    expect(ukMale.exactGenderMatch).toBe(true);

    const ukFemale = selectBestSpeechVoice(voices, 'en-GB', 'female');
    expect(ukFemale.voice?.name).toContain('Sonia');
    expect(ukFemale.exactGenderMatch).toBe(true);

    const usMale = selectBestSpeechVoice(voices, 'en-US', 'male');
    expect(usMale.voice?.name).toContain('Guy');

    expect(resolveEffectiveSpeechLocale('en-IN', 'GB')).toBe('en-GB');
    expect(resolveEffectiveSpeechLocale('en-IN', 'AU')).toBe('en-AU');
    expect(resolveEffectiveSpeechLocale('en-IN', 'US')).toBe('en-US');
  });
});

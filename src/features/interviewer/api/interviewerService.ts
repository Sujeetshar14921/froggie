import type {
  EvaluateInterviewTurnRequest,
  EvaluateInterviewTurnResponse,
  GenerateInterviewRequest,
  PreparedInterviewPlan,
} from '@/features/interviewer/types';
import { apiFetchJson } from '@/shared/api/apiClient';

const TEACH_SKIP_PHRASES = [
  "i don't know",
  'i dont know',
  'not sure',
  'no idea',
  'skip',
  'teach me',
  'tell me the answer',
  'explain the answer',
  'help me with this',
  'pata nahi',
  'nahi pata',
  'bata do',
  'samjha do',
  'समझाओ',
  'नहीं पता',
  'no lo sé',
  'no lo se',
  'je ne sais pas',
  'ich weiß nicht',
  'わからない',
];

const NEXT_QUESTION_PHRASES = [
  'next',
  'next question',
  'agla',
  'agla sawal',
  'continue',
  'move on',
  'siguiente',
  'suivant',
  'weiter',
];

export function isAskingForAnswerOrHint(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return false;
  if (lower.length < 4 && (lower === '?' || lower === 'idk')) return true;
  return TEACH_SKIP_PHRASES.some((phrase) => lower.includes(phrase));
}

export function isNextQuestionVoiceCommand(text: string): boolean {
  const lower = text.trim().toLowerCase().replace(/[.!?]+$/, '');
  return NEXT_QUESTION_PHRASES.includes(lower);
}

export async function generateInterviewQuestions(
  req: GenerateInterviewRequest,
): Promise<PreparedInterviewPlan> {
  const res = await apiFetchJson<Partial<PreparedInterviewPlan>>(
    '/ai/interviewer/questions',
    {
      method: 'POST',
      body: {
        resumeTitle: req.resumeTitle,
        resumeCorpus: req.resumeCorpus,
        targetRole: req.targetRole,
        jobDescription: req.jobDescription,
        difficulty: req.difficulty,
        language: req.language,
        languageLabel: req.languageLabel,
        voiceCountry: req.voiceCountry,
        voiceGender: req.voiceGender,
        model: req.model,
      },
    },
  );

  const questions = res.questions ?? [];
  return {
    resumeProfile: res.resumeProfile ?? {
      candidateName: 'Candidate',
      headline: req.targetRole || 'Software Engineer',
      experienceLevel: req.difficulty,
      extractedSkills: [],
      keyProjects: [],
      experienceHighlights: [],
      focusAreas: [],
    },
    openingGreeting:
      res.openingGreeting ||
      "Welcome! I've reviewed your resume carefully. Let's start naturally with your personal introduction.",
    questions,
  };
}

export async function evaluateInterviewTurn(
  req: EvaluateInterviewTurnRequest,
): Promise<EvaluateInterviewTurnResponse> {
  return apiFetchJson<EvaluateInterviewTurnResponse>('/ai/interviewer/evaluate', {
    method: 'POST',
    body: {
      question: req.question,
      candidateAnswer: req.candidateAnswer,
      resumeTitle: req.resumeTitle,
      resumeCorpus: req.resumeCorpus,
      difficulty: req.difficulty,
      wantsTeachOrSkip: req.wantsTeachOrSkip,
      language: req.language,
      languageLabel: req.languageLabel,
      voiceCountry: req.voiceCountry,
      voiceGender: req.voiceGender,
      conversationHistory: req.conversationHistory,
      nextQuestionPrompt: req.nextQuestionPrompt,
      model: req.model,
    },
  });
}

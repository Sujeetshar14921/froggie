import type {
  FixAtsAiRequest,
  FixAtsAiResponse,
  FixLatexAiRequest,
  FixLatexAiResponse,
  GroqModelId,
  GenerateCoverLetterAiRequest,
  GenerateCoverLetterAiResponse,
  TailorResumeAiRequest,
  TailorResumeAiResponse,
} from '../types/ai';
import { fnv1aHash, PersistentCacheStore } from '../utils/cacheManager';
import { apiFetchJson, buildApiUrl, getApiBaseUrl } from './apiClient';

export interface AiBackendConfig {
  isLiveConfigured: boolean;
  provider: 'groq';
  baseUrl: string;
  fixLatexUrl: string;
  fixAtsUrl: string;
  tailorResumeUrl: string;
  coverLetterUrl: string;
}

const DEFAULT_GROQ_MODEL: GroqModelId = 'qwen/qwen3.8-27b';

const latexFixCache = new PersistentCacheStore<FixLatexAiResponse>({
  maxEntries: 25,
  ttlMs: 1000 * 60 * 30,
});

export function getAiBackendConfig(): AiBackendConfig {
  return {
    isLiveConfigured: true,
    provider: 'groq',
    baseUrl: getApiBaseUrl(),
    fixLatexUrl: buildApiUrl('/ai/fix-latex'),
    fixAtsUrl: buildApiUrl('/ai/optimize-ats'),
    tailorResumeUrl: buildApiUrl('/ai/tailor-resume'),
    coverLetterUrl: buildApiUrl('/ai/generate-cover-letter'),
  };
}

export async function requestAiLatexFix(req: FixLatexAiRequest): Promise<FixLatexAiResponse> {
  const model = req.model || DEFAULT_GROQ_MODEL;
  const cacheKey = fnv1aHash(
    `v2:${model}:${req.filePath}:${req.targetLine ?? 0}:${req.issueTitle}:${req.latexSource}`,
  );
  const cached = latexFixCache.get(cacheKey);
  if (cached) {
    return { ...cached, latencyMs: 1 };
  }

  const res = await apiFetchJson<FixLatexAiResponse>('/ai/fix-latex', {
    method: 'POST',
    body: {
      ...req,
      model,
    },
  });
  latexFixCache.set(cacheKey, res);
  return res;
}

export async function requestAiAtsOptimization(
  req: FixAtsAiRequest,
): Promise<FixAtsAiResponse> {
  const model = req.model || DEFAULT_GROQ_MODEL;
  return apiFetchJson<FixAtsAiResponse>('/ai/optimize-ats', {
    method: 'POST',
    body: {
      ...req,
      model,
    },
  });
}

export function buildReferralMessageForJd(
  candidateName: string,
  targetRole: string,
  skillsHighlight: string,
): string {
  const safeName = candidateName.trim() || 'there';
  const role = targetRole.trim() || 'Software Engineer';
  const skills = skillsHighlight.trim() || 'backend systems, APIs, and product engineering';

  return `Hi [Name], I saw your team is hiring for ${role}. Over my recent projects (${skills}), I've shipped production services and would love a quick 2-minute referral chat if you're open to it. Happy to share my tailored 1-page resume! — ${safeName}`;
}

export async function requestAiTailoredResume(
  req: TailorResumeAiRequest,
): Promise<TailorResumeAiResponse> {
  const model = req.model || DEFAULT_GROQ_MODEL;
  return apiFetchJson<TailorResumeAiResponse>('/ai/tailor-resume', {
    method: 'POST',
    body: {
      ...req,
      model,
    },
  });
}

export async function requestAiCoverLetter(
  req: GenerateCoverLetterAiRequest,
): Promise<GenerateCoverLetterAiResponse> {
  const model = req.model || DEFAULT_GROQ_MODEL;
  return apiFetchJson<GenerateCoverLetterAiResponse>('/ai/generate-cover-letter', {
    method: 'POST',
    body: {
      ...req,
      model,
    },
  });
}

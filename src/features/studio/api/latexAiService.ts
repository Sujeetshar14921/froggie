import { apiFetchJson } from '@/shared/api/apiClient';
import { fnv1aHash, PersistentCacheStore } from '@/shared/utils/cacheManager';
import type { FixLatexAiRequest, FixLatexAiResponse, GroqModelId } from '../types/ai';

const DEFAULT_GROQ_MODEL: GroqModelId = 'qwen/qwen3.8-27b';

const latexFixCache = new PersistentCacheStore<FixLatexAiResponse>({
  maxEntries: 25,
  ttlMs: 1000 * 60 * 30,
});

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

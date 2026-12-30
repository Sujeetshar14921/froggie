import {
  apiFetchJson,
  apiUploadFormData,
  buildApiUrl,
  getValidAccessToken,
} from '@/shared/api/apiClient';
import { baseApi, normalizeApiError } from '@/shared/api/baseApi';
import type {
  CopilotChatResponse,
  CopilotClientAction,
  CopilotSessionSummary,
  CopilotStreamEvent,
  CopilotUiContext,
  VoiceTranscriptionResponse,
} from '../types';

export const copilotApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listCopilotSessions: builder.query<{ sessions: CopilotSessionSummary[] }, void>({
      async queryFn() {
        try {
          const data = await apiFetchJson<{ sessions: CopilotSessionSummary[] }>(
            '/api/ai/copilot/sessions',
          );
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to load Copilot sessions.') };
        }
      },
    }),
    reindexCopilotRag: builder.mutation<
      {
        indexedChunks: number;
        knowledgeSynced: number;
        resumesCount: number;
        jobsCount: number;
      },
      void
    >({
      async queryFn() {
        try {
          const data = await apiFetchJson<{
            indexedChunks: number;
            knowledgeSynced: number;
            resumesCount: number;
            jobsCount: number;
          }>('/api/ai/rag/reindex', {
            method: 'POST',
            body: {},
          });
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to sync workspace knowledge.') };
        }
      },
    }),
  }),
});

export const { useListCopilotSessionsQuery, useReindexCopilotRagMutation } = copilotApi;

export async function confirmCopilotPendingActionRequest(params: {
  sessionId?: string;
  toolName: string;
  arguments: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  result: Record<string, unknown>;
  clientActions: CopilotClientAction[];
}> {
  return apiFetchJson('/api/ai/copilot/confirm', {
    method: 'POST',
    body: params,
  });
}

export async function transcribeVoiceClip(
  blob: Blob,
  language?: string,
  prompt?: string,
): Promise<VoiceTranscriptionResponse> {
  const form = new FormData();
  const ext = blob.type.includes('wav')
    ? 'wav'
    : blob.type.includes('ogg')
      ? 'ogg'
      : blob.type.includes('mp4')
        ? 'm4a'
        : 'webm';
  form.append('audio', blob, `voice-command.${ext}`);
  if (language) {
    form.append('language', language);
  }
  if (prompt) {
    form.append('prompt', prompt);
  }
  return apiUploadFormData<VoiceTranscriptionResponse>('/api/ai/transcribe', form);
}

/** Sends a Copilot prompt over SSE and emits real-time events cleanly, with JSON fallback. */
export async function streamCopilotMessage(params: {
  sessionId?: string | null;
  message: string;
  voiceMode?: boolean;
  uiContext?: CopilotUiContext;
  signal?: AbortSignal;
  onEvent: (event: CopilotStreamEvent) => void;
}): Promise<CopilotChatResponse> {
  const token = await getValidAccessToken();
  const body = {
    ...(params.sessionId ? { sessionId: params.sessionId } : {}),
    message: params.message,
    voiceMode: Boolean(params.voiceMode),
    uiContext: params.uiContext,
  };

  const res = await fetch(buildApiUrl('/api/ai/copilot/stream'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: params.signal,
  });

  if (!res.ok) {
    let errMsg = `Copilot request failed (${res.status})`;
    try {
      const json = (await res.json()) as { message?: string };
      if (json?.message) errMsg = json.message;
    } catch {
      // Ignore JSON error parse failure
    }
    throw new Error(errMsg);
  }

  if (!res.body) {
    const fallback = await apiFetchJson<CopilotChatResponse>('/api/ai/copilot', {
      method: 'POST',
      body,
    });
    params.onEvent({ type: 'done', response: fallback });
    return fallback;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResponse: CopilotChatResponse | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const dataLines = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim());
      if (dataLines.length === 0) continue;

      try {
        const event = JSON.parse(dataLines.join('\n')) as CopilotStreamEvent;
        params.onEvent(event);
        if (event.type === 'done') {
          finalResponse = event.response;
        } else if (event.type === 'error') {
          throw new Error(event.message);
        }
      } catch (parseErr) {
        if (parseErr instanceof Error && !parseErr.message.startsWith('Unexpected')) {
          throw parseErr;
        }
      }
    }
  }

  if (!finalResponse) {
    throw new Error('Copilot stream ended before completing a response.');
  }
  return finalResponse;
}

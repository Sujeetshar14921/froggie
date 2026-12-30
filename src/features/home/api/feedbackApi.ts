import { apiFetchJson, ApiHttpError } from '@/shared/api/apiClient';
import { baseApi } from '@/shared/api/baseApi';

function toFeedbackError(err: unknown, fallbackMessage: string) {
  if (err instanceof ApiHttpError) {
    return { status: err.status, message: err.message };
  }
  return {
    status: 500,
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

export const feedbackApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    submitFeedback: builder.mutation<
      { ok: boolean; message: string },
      { rating: number; category: string; name?: string; email?: string; message: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{ ok: boolean; message: string }>(
            '/api/auth/feedback',
            {
              method: 'POST',
              body,
              auth: false,
            },
          );
          return { data };
        } catch (err) {
          return { error: toFeedbackError(err, 'Unable to submit feedback right now.') };
        }
      },
    }),
  }),
});

export const { useSubmitFeedbackMutation } = feedbackApi;

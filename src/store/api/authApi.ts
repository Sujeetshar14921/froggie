import { apiFetchJson, ApiHttpError } from '../../services/apiClient';
import type {
  AuthLoginResponse,
  AuthSignupResponse,
  AuthUser,
  ServerLoginRateLimitStatus,
  UserPreferences,
  UserProfileDetails,
} from '../../types/auth';
import { resumeApi } from './resumeApi';

function toRtkError(err: unknown, fallbackMessage: string) {
  if (err instanceof ApiHttpError) {
    return {
      status: err.status,
      message: err.message,
      code: err.code,
      rateLimit: err.rateLimit,
    };
  }
  return {
    status: 500,
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

export const authApi = resumeApi.injectEndpoints({
  endpoints: (builder) => ({
    getLoginRateLimitStatus: builder.query<ServerLoginRateLimitStatus, string>({
      async queryFn(email) {
        try {
          const data = await apiFetchJson<ServerLoginRateLimitStatus>(
            `/api/auth/login-status?email=${encodeURIComponent(email.trim().toLowerCase())}`,
            { auth: false },
          );
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to check login status.') };
        }
      },
    }),

    loginWithEmail: builder.mutation<
      AuthLoginResponse,
      { email: string; password: string; turnstileToken?: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<AuthLoginResponse>('/api/auth/login', {
            method: 'POST',
            body,
            auth: false,
          });
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to log in.') };
        }
      },
    }),

    getGoogleOAuthUrl: builder.mutation<{ url: string }, { redirect?: string }>({
      async queryFn({ redirect = '/dashboard' }) {
        try {
          const data = await apiFetchJson<{ url: string }>(
            `/api/auth/google/url?redirect=${encodeURIComponent(redirect)}`,
            { auth: false },
          );
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to start Google OAuth.') };
        }
      },
    }),

    exchangeOAuthCallback: builder.mutation<
      AuthLoginResponse,
      { accessToken?: string; refreshToken?: string; expiresAt?: number; code?: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<AuthLoginResponse>('/api/auth/oauth/callback', {
            method: 'POST',
            body,
            auth: false,
          });
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to complete Google sign-in.') };
        }
      },
    }),

    signupWithEmail: builder.mutation<
      AuthSignupResponse,
      { fullName: string; email: string; password: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<AuthSignupResponse>('/api/auth/signup', {
            method: 'POST',
            body,
            auth: false,
          });
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to create account.') };
        }
      },
    }),

    resendConfirmationEmail: builder.mutation<
      { email: string; alreadyConfirmed?: boolean; message: string },
      { email: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{
            email: string;
            alreadyConfirmed?: boolean;
            message: string;
          }>('/api/auth/resend-confirmation', {
            method: 'POST',
            body,
            auth: false,
          });
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to resend confirmation email.') };
        }
      },
    }),

    confirmSignupEmail: builder.mutation<
      { verified: boolean; email: string; message: string },
      { tokenHash?: string; accessToken?: string; code?: string; type?: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{ verified: boolean; email: string; message: string }>(
            '/api/auth/confirm-email',
            {
              method: 'POST',
              body,
              auth: false,
            },
          );
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to verify confirmation link.') };
        }
      },
    }),

    requestPasswordReset: builder.mutation<{ email: string; message: string }, { email: string }>({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{ email: string; message: string }>(
            '/api/auth/forgot-password',
            {
              method: 'POST',
              body,
              auth: false,
            },
          );
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to send reset email.') };
        }
      },
    }),

    confirmPasswordReset: builder.mutation<
      { email: string; message: string },
      { accessToken?: string; tokenHash?: string; newPassword: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{ email: string; message: string }>(
            '/api/auth/reset-password',
            {
              method: 'POST',
              body,
              auth: false,
            },
          );
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to reset password.') };
        }
      },
    }),

    updateUserPreferences: builder.mutation<{ user: AuthUser }, UserPreferences>({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{ user: AuthUser }>('/api/auth/preferences', {
            method: 'PATCH',
            body,
          });
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to save preferences.') };
        }
      },
    }),

    updateUserProfile: builder.mutation<
      { user: AuthUser; message: string },
      { name: string; avatarUrl?: string | null } & UserProfileDetails
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{ user: AuthUser; message: string }>(
            '/api/auth/profile',
            {
              method: 'PATCH',
              body,
            },
          );
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to update profile.') };
        }
      },
    }),

    logoutSession: builder.mutation<{ ok: boolean }, void>({
      async queryFn() {
        try {
          const data = await apiFetchJson<{ ok: boolean }>('/api/auth/logout', {
            method: 'POST',
          });
          return { data };
        } catch {
          return { data: { ok: true } };
        }
      },
    }),

    deleteAccount: builder.mutation<
      { deleted: boolean; email: string; message: string },
      { reason: string; details?: string }
    >({
      async queryFn(body) {
        try {
          const data = await apiFetchJson<{
            deleted: boolean;
            email: string;
            message: string;
          }>('/api/auth/account', {
            method: 'DELETE',
            body,
          });
          return { data };
        } catch (err) {
          return { error: toRtkError(err, 'Unable to delete account right now.') };
        }
      },
    }),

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
          return { error: toRtkError(err, 'Unable to submit feedback right now.') };
        }
      },
    }),
  }),
});

export const {
  useLazyGetLoginRateLimitStatusQuery,
  useLoginWithEmailMutation,
  useGetGoogleOAuthUrlMutation,
  useExchangeOAuthCallbackMutation,
  useSignupWithEmailMutation,
  useResendConfirmationEmailMutation,
  useConfirmSignupEmailMutation,
  useRequestPasswordResetMutation,
  useConfirmPasswordResetMutation,
  useUpdateUserPreferencesMutation,
  useUpdateUserProfileMutation,
  useLogoutSessionMutation,
  useDeleteAccountMutation,
  useSubmitFeedbackMutation,
} = authApi;

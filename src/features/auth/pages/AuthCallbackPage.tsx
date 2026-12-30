import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCardShell } from '@/features/auth/components/AuthCardShell';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Button } from '@/shared/ui/Button';
import { consumePendingExportRedirect } from '@/shared/api/apiClient';
import { useAppDispatch } from '@/app/store';
import { useConfirmSignupEmailMutation, useExchangeOAuthCallbackMutation } from '@/features/auth/api/authApi';
import { setAuthenticatedSession } from '@/features/auth/store/authSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type { AuthLoginResponse } from '@/features/auth/types';

const inflightConfirmCallbacks = new Map<
  string,
  Promise<{ verified: boolean; email: string; message: string }>
>();
const inflightOAuthCallbacks = new Map<string, Promise<AuthLoginResponse>>();

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/dashboard';
  }
  return raw;
}

export function AuthCallbackPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [exchangeOAuth] = useExchangeOAuthCallbackMutation();
  const [confirmSignupEmail] = useConfirmSignupEmailMutation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState(
    'Finalizing secure session and loading your cloud workspace...',
  );

  useEffect(() => {
    let active = true;

    async function completeCallback() {
      const hashStr = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(hashStr);

      const errDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');

      if (errDesc) {
        if (active) setErrorMsg(errDesc);
        return;
      }

      const flowType = hashParams.get('type') || searchParams.get('type');
      if (flowType === 'recovery') {
        navigate(`/forgot-password${window.location.search}${window.location.hash}`, {
          replace: true,
        });
        return;
      }

      const accessToken = hashParams.get('access_token') || undefined;
      const refreshToken = hashParams.get('refresh_token') || undefined;
      const expiresAtRaw = hashParams.get('expires_at');
      const expiresInRaw = hashParams.get('expires_in');
      const parsedExpiresAt = expiresAtRaw ? Number(expiresAtRaw) : NaN;
      const parsedExpiresIn = expiresInRaw ? Number(expiresInRaw) : NaN;
      const expiresAt = Number.isFinite(parsedExpiresAt)
        ? parsedExpiresAt
        : Number.isFinite(parsedExpiresIn)
          ? Math.floor(Date.now() / 1000) + parsedExpiresIn
          : undefined;
      const code = searchParams.get('code') || undefined;
      const tokenHash =
        searchParams.get('token_hash') || hashParams.get('token_hash') || undefined;
      const callbackKey = `${window.location.pathname}${window.location.search}${window.location.hash}`;

      // Branch 1: Email Signup Confirmation Link clicked from user's Gmail/inbox
      if (
        flowType === 'signup' ||
        flowType === 'email' ||
        flowType === 'magiclink' ||
        Boolean(tokenHash)
      ) {
        if (active) setStatusNote('Verifying your email confirmation link...');
        if (!tokenHash && !accessToken && !code) {
          if (active) {
            setErrorMsg('Email verification link is missing a token. Request a fresh link from Login.');
          }
          return;
        }
        try {
          const dedupeKey = `confirm:${callbackKey}`;
          let pendingConfirm = inflightConfirmCallbacks.get(dedupeKey);
          if (!pendingConfirm) {
            pendingConfirm = confirmSignupEmail({
              tokenHash,
              accessToken,
              code,
              type: flowType ?? 'signup',
            })
              .unwrap()
              .then((res) => {
                window.setTimeout(() => inflightConfirmCallbacks.delete(dedupeKey), 10_000);
                return res;
              })
              .catch((err) => {
                inflightConfirmCallbacks.delete(dedupeKey);
                throw err;
              });
            inflightConfirmCallbacks.set(dedupeKey, pendingConfirm);
          }

          const confirmed = await pendingConfirm;
          if (!active) return;

          dispatch(
            showToast({
              message: confirmed.message || 'Email verified! Please log in with your password.',
              variant: 'success',
            }),
          );
          navigate(
            `/login?verified=1&email=${encodeURIComponent(confirmed.email)}`,
            { replace: true },
          );
        } catch (err) {
          if (active) {
            setErrorMsg(
              typeof err === 'object' && err !== null && 'message' in err
                ? String((err as { message: unknown }).message)
                : 'Email confirmation link could not be verified.',
            );
          }
        }
        return;
      }

      // Branch 2: Direct Google OAuth Login Callback
      if (!accessToken && !code) {
        if (active) {
          setErrorMsg('No Google OAuth token or authorization code was returned.');
        }
        return;
      }

      try {
        const dedupeKey = `oauth:${callbackKey}`;
        let pendingExchange = inflightOAuthCallbacks.get(dedupeKey);
        if (!pendingExchange) {
          pendingExchange = exchangeOAuth({
            accessToken,
            refreshToken,
            expiresAt,
            code,
          })
            .unwrap()
            .then((res) => {
              window.setTimeout(() => inflightOAuthCallbacks.delete(dedupeKey), 10_000);
              return res;
            })
            .catch((err) => {
              inflightOAuthCallbacks.delete(dedupeKey);
              throw err;
            });
          inflightOAuthCallbacks.set(dedupeKey, pendingExchange);
        }

        const res = await pendingExchange;
        if (!active) return;

        dispatch(
          setAuthenticatedSession({
            user: res.user,
            session: res.session,
            rememberMe: true,
          }),
        );
        dispatch(showToast({ message: `Signed in as ${res.user.name}`, variant: 'success' }));

        const pending = consumePendingExportRedirect();
        const nextPath = sanitizeNextPath(searchParams.get('next'));
        if (pending) {
          const targetUrl = new URL(pending.returnTo, window.location.origin);
          targetUrl.searchParams.set('pendingExport', pending.format);
          navigate(`${targetUrl.pathname}${targetUrl.search}`, { replace: true });
        } else {
          navigate(nextPath, { replace: true });
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            typeof err === 'object' && err !== null && 'message' in err
              ? String((err as { message: unknown }).message)
              : 'Google sign-in could not be verified.',
          );
        }
      }
    }

    void completeCallback();
    return () => {
      active = false;
    };
  }, [confirmSignupEmail, dispatch, exchangeOAuth, navigate, searchParams]);

  return (
    <AuthCardShell
      title="Completing Verification"
      subtitle="Securing your Froggie account session"
      footer={
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Need another option?{' '}
          <Link to="/login" className="text-light-primary dark:text-dark-primary font-medium hover:underline">
            Return to login
          </Link>
        </p>
      }
    >
      {errorMsg ? (
        <div className="flex flex-col gap-gutter-md">
          <AlertBanner
            variant="error"
            icon="error"
            title="Authentication failed"
            description={errorMsg}
          />
          <Button variant="primary" icon="login" onClick={() => navigate('/login', { replace: true })}>
            Back to Log In
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-gutter-md py-gutter-md text-center">
          <span className="material-symbols-outlined animate-spin text-display-sm text-light-primary dark:text-dark-primary">
            progress_activity
          </span>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {statusNote}
          </p>
        </div>
      )}
    </AuthCardShell>
  );
}

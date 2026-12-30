import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCardShell } from '@/features/auth/components/AuthCardShell';
import { GoogleAuthButton } from '@/features/auth/components/GoogleAuthButton';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Button } from '@/shared/ui/Button';
import { FieldWrapper, TextInput } from '@/shared/ui/FormField';
import { consumePendingExportRedirect } from '@/shared/api/apiClient';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useGetGoogleOAuthUrlMutation, useLazyGetLoginRateLimitStatusQuery, useLoginWithEmailMutation, useResendConfirmationEmailMutation } from '@/features/auth/api/authApi';
import { setAuthenticatedSession } from '@/features/auth/store/authSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type { LoginFormValues, ServerLoginRateLimitStatus } from '@/features/auth/types';
import { formatLockoutDuration } from '@/features/auth/utils/loginRateLimit';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback'?: () => void;
        },
      ) => string;
      reset?: (widgetId?: string) => void;
    };
  }
}

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/dashboard';
  }
  return raw;
}

export function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const safeRedirect = getSafeRedirect(searchParams.get('redirect'));

  const [loginWithEmail, { isLoading }] = useLoginWithEmailMutation();
  const [resendConfirmation, { isLoading: isResending }] = useResendConfirmationEmailMutation();
  const [getGoogleOAuthUrl, { isLoading: isGoogleLoading }] = useGetGoogleOAuthUrlMutation();
  const [fetchRateLimit] = useLazyGetLoginRateLimitStatusQuery();

  const isEmailVerifiedRedirect = searchParams.get('verified') === '1';
  const prefilledEmail = searchParams.get('email')?.trim().toLowerCase() ?? '';

  const [serverError, setServerError] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendSuccessMsg, setResendSuccessMsg] = useState<string | null>(null);
  const [rateLimit, setRateLimit] = useState<ServerLoginRateLimitStatus | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);

  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    const hashStr = window.location.hash;
    const hasAuthHash =
      hashStr.includes('access_token=') ||
      hashStr.includes('error=') ||
      hashStr.includes('error_description=');
    const hasAuthQuery = Boolean(
      searchParams.get('token_hash') ||
        searchParams.get('code') ||
        searchParams.get('error') ||
        searchParams.get('error_description'),
    );
    if (hasAuthHash || hasAuthQuery) {
      navigate(`/auth/callback${window.location.search}${hashStr}`, { replace: true });
    }
  }, [navigate, searchParams]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<LoginFormValues>({
    defaultValues: {
      email: prefilledEmail,
      password: '',
      rememberMe: true,
    },
  });

  const watchedEmail = watch('email');

  useEffect(() => {
    const clean = (watchedEmail ?? '').trim().toLowerCase();
    const timer = window.setTimeout(() => {
      void fetchRateLimit(clean)
        .unwrap()
        .then((status) => setRateLimit(status))
        .catch(() => {
          // Non-blocking status check
        });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [fetchRateLimit, watchedEmail]);

  useEffect(() => {
    if (!rateLimit?.isBlocked || rateLimit.remainingMs <= 0) return undefined;

    const timer = window.setInterval(() => {
      setRateLimit((prev) => {
        if (!prev || !prev.isBlocked) return prev;
        const nextRemaining = Math.max(0, prev.remainingMs - 1000);
        if (nextRemaining === 0) {
          return {
            ...prev,
            isBlocked: false,
            remainingMs: 0,
            retryAfterSeconds: 0,
            failedAttempts: 0,
            remainingAttempts: 7,
          };
        }
        return {
          ...prev,
          remainingMs: nextRemaining,
          retryAfterSeconds: Math.ceil(nextRemaining / 1000),
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [rateLimit?.isBlocked, rateLimit?.lockedUntil]);

  useEffect(() => {
    const siteKey = rateLimit?.turnstileSiteKey;
    if (!rateLimit?.requiresTurnstile || !siteKey || !turnstileRef.current) {
      return;
    }

    const renderWidget = () => {
      if (!window.turnstile || !turnstileRef.current || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
        sitekey: siteKey,
        callback: (token) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
      });
    };

    if (window.turnstile) {
      renderWidget();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile"]',
    );
    if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = renderWidget;
    document.head.appendChild(script);
  }, [rateLimit?.requiresTurnstile, rateLimit?.turnstileSiteKey]);

  if (isAuthenticated) {
    return <Navigate to={safeRedirect} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setUnconfirmedEmail(null);
    setResendSuccessMsg(null);
    if (rateLimit?.isBlocked) {
      setServerError(
        `Login locked for ${formatLockoutDuration(rateLimit.remainingMs)} after repeated failed attempts.`,
      );
      return;
    }

    const cleanEmail = values.email.trim().toLowerCase();
    try {
      const res = await loginWithEmail({
        email: cleanEmail,
        password: values.password,
        ...(turnstileToken ? { turnstileToken } : {}),
      }).unwrap();

      dispatch(
        setAuthenticatedSession({
          user: res.user,
          session: res.session,
          rememberMe: values.rememberMe,
        }),
      );
      dispatch(showToast({ message: `Welcome back, ${res.user.name}!`, variant: 'success' }));

      const pending = consumePendingExportRedirect();
      if (pending) {
        const targetUrl = new URL(pending.returnTo, window.location.origin);
        targetUrl.searchParams.set('pendingExport', pending.format);
        navigate(`${targetUrl.pathname}${targetUrl.search}`, { replace: true });
      } else {
        navigate(safeRedirect, { replace: true });
      }
    } catch (err) {
      const errObj = err as {
        code?: string;
        message?: string;
        rateLimit?: ServerLoginRateLimitStatus;
      };
      if (errObj.code === 'EMAIL_NOT_CONFIRMED') {
        setUnconfirmedEmail(cleanEmail);
        setServerError(
          errObj.message ||
            'Please confirm your Gmail/email address before logging in with password.',
        );
        return;
      }
      if (errObj.rateLimit) {
        setRateLimit(errObj.rateLimit);
      }
      if (window.turnstile && widgetIdRef.current) {
        window.turnstile.reset?.(widgetIdRef.current);
        setTurnstileToken('');
      }
      setServerError(errObj.message || 'Invalid email or password.');
    }
  };

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail) return;
    setResendSuccessMsg(null);
    try {
      const res = await resendConfirmation({ email: unconfirmedEmail }).unwrap();
      setResendSuccessMsg(res.message);
      if (res.alreadyConfirmed) {
        setUnconfirmedEmail(null);
        setServerError(null);
      }
      dispatch(showToast({ message: 'Confirmation link sent to your email!', variant: 'success' }));
    } catch (err) {
      setServerError(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to resend confirmation email.',
      );
    }
  };

  const handleGoogleLogin = async () => {
    setServerError(null);
    try {
      const { url } = await getGoogleOAuthUrl({ redirect: safeRedirect }).unwrap();
      window.location.assign(url);
    } catch (err) {
      setServerError(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to initialize Google sign-in.',
      );
    }
  };

  const isLocked = Boolean(rateLimit?.isBlocked);

  return (
    <AuthCardShell
      title="Welcome back"
      subtitle="Enter your verified credentials or continue directly with Google."
      activeTab="login"
      redirectQuery={safeRedirect !== '/dashboard' ? safeRedirect : undefined}
      footer={
        <p>
          Don&apos;t have an account yet?{' '}
          <Link
            to={`/signup?redirect=${encodeURIComponent(safeRedirect)}`}
            className="text-light-primary dark:text-dark-primary font-semibold hover:underline"
          >
            Create one free
          </Link>
        </p>
      }
    >
      {/* Direct Google Login */}
      <GoogleAuthButton loading={isGoogleLoading} onClick={handleGoogleLogin} />

      {/* Divider matching reference aesthetic */}
      <div className="relative flex items-center py-0.5">
        <div className="flex-1 border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65" />
        <span className="px-3 font-label text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline">
          or continue with email
        </span>
        <div className="flex-1 border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65" />
      </div>

      {isLocked && rateLimit && (
        <AlertBanner
          variant="error"
          icon="lock_clock"
          title="Login temporarily blocked (3-hour rate limit)"
          description={`Too many failed attempts (>7). Try again in ${formatLockoutDuration(rateLimit.remainingMs)} or reset your password.`}
        />
      )}

      {!isLocked && rateLimit && rateLimit.failedAttempts > 0 && (
        <AlertBanner
          variant="warning"
          icon="shield"
          title={`${rateLimit.failedAttempts} of 7 failed attempts recorded`}
          description={
            rateLimit.remainingAttempts > 0
              ? `${rateLimit.remainingAttempts} ${rateLimit.remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining before a 3-hour lockout.`
              : 'Threshold reached: next wrong password triggers a 3-hour lockout.'
          }
        />
      )}

      {isEmailVerifiedRedirect && (
        <AlertBanner
          variant="success"
          icon="verified"
          title="Email confirmed!"
          description="Your email address is verified. Enter your password below to log in."
        />
      )}

      {resendSuccessMsg && (
        <AlertBanner
          variant="success"
          icon="mark_email_read"
          title="Confirmation link sent"
          description={resendSuccessMsg}
        />
      )}

      {serverError && !isLocked && (
        <AlertBanner
          variant={unconfirmedEmail ? 'warning' : 'error'}
          icon={unconfirmedEmail ? 'mark_email_unread' : 'error'}
          title={unconfirmedEmail ? 'Confirm your email first' : undefined}
          description={serverError}
          action={
            unconfirmedEmail ? (
              <Button
                variant="outline"
                size="sm"
                icon="forward_to_inbox"
                disabled={isResending}
                onClick={() => void handleResendConfirmation()}
              >
                {isResending ? 'Sending...' : 'Resend Email'}
              </Button>
            ) : undefined
          }
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3.5" noValidate>
        <FieldWrapper label="Email Address" error={errors.email?.message}>
          <TextInput
            type="email"
            autoComplete="email"
            leftIcon="mail"
            placeholder="you@example.com"
            hasError={Boolean(errors.email)}
            disabled={isLocked}
            defaultValue={prefilledEmail}
            {...register('email', {
              required: 'Email address is required.',
              pattern: {
                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                message: 'Enter a valid email address.',
              },
            })}
          />
        </FieldWrapper>

        <FieldWrapper
          label="Password"
          error={errors.password?.message}
          headerAction={
            <Link
              to="/forgot-password"
              className="font-label text-label-sm font-medium text-light-primary dark:text-dark-primary hover:underline"
            >
              Forgot password?
            </Link>
          }
        >
          <TextInput
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            leftIcon="lock"
            placeholder="••••••••"
            hasError={Boolean(errors.password)}
            disabled={isLocked}
            rightAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            }
            {...register('password', {
              required: 'Password is required.',
              minLength: {
                value: 6,
                message: 'Password must be at least 6 characters.',
              },
            })}
          />
        </FieldWrapper>

        {rateLimit?.requiresTurnstile && rateLimit.turnstileSiteKey && (
          <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-3 bg-light-surface-container-low dark:bg-dark-surface-container flex flex-col gap-1.5">
            <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Bot protection check required after repeated failures
            </span>
            <div ref={turnstileRef} />
          </div>
        )}

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            disabled={isLocked}
            {...register('rememberMe')}
            className="w-4 h-4 accent-light-primary dark:accent-dark-primary rounded"
          />
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Keep me signed in on this device
          </span>
        </label>

        <Button
          type="submit"
          variant="primary"
          iconRight="arrow_forward"
          disabled={isLoading || isLocked}
          className="w-full py-2.5 rounded-lg font-semibold shadow-sm"
        >
          {isLocked ? 'Login Blocked (3-Hour Lockout)' : isLoading ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>
    </AuthCardShell>
  );
}

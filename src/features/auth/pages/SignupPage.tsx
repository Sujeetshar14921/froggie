import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCardShell } from '@/features/auth/components/AuthCardShell';
import { GoogleAuthButton } from '@/features/auth/components/GoogleAuthButton';
import { AlertBanner } from '@/shared/ui/AlertBanner';
import { Button } from '@/shared/ui/Button';
import { FieldWrapper, TextInput } from '@/shared/ui/FormField';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { useGetGoogleOAuthUrlMutation, useResendConfirmationEmailMutation, useSignupWithEmailMutation } from '@/features/auth/api/authApi';
import { setAuthenticatedSession } from '@/features/auth/store/authSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type { SignupFormValues } from '@/features/auth/types';

function getSafeRedirect(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return '/dashboard';
  }
  return raw;
}

export function SignupPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const safeRedirect = getSafeRedirect(searchParams.get('redirect'));

  const [signupWithEmail, { isLoading }] = useSignupWithEmailMutation();
  const [resendConfirmation, { isLoading: isResending }] = useResendConfirmationEmailMutation();
  const [getGoogleOAuthUrl, { isLoading: isGoogleLoading }] = useGetGoogleOAuthUrlMutation();

  const [serverError, setServerError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<SignupFormValues>({
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to={safeRedirect} replace />;
  }

  const passwordVal = watch('password');

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    setVerificationNotice(null);
    const cleanEmail = values.email.trim().toLowerCase();
    try {
      const res = await signupWithEmail({
        fullName: values.fullName.trim(),
        email: cleanEmail,
        password: values.password,
      }).unwrap();

      if (res.requiresEmailVerification || !res.session) {
        setSubmittedEmail(cleanEmail);
        setVerificationNotice(
          res.message ||
            `Confirmation email sent to ${cleanEmail}. Verify your Gmail/inbox link before logging in with password.`,
        );
        return;
      }

      dispatch(
        setAuthenticatedSession({
          user: res.user,
          session: res.session,
          rememberMe: true,
        }),
      );
      dispatch(showToast({ message: `Welcome to Froggie, ${res.user.name}!`, variant: 'success' }));
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      setServerError(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to create account.',
      );
    }
  };

  const handleResend = async () => {
    if (!submittedEmail) return;
    setServerError(null);
    try {
      const res = await resendConfirmation({ email: submittedEmail }).unwrap();
      setVerificationNotice(res.message);
      dispatch(showToast({ message: 'Confirmation link re-sent to your email!', variant: 'success' }));
    } catch (err) {
      setServerError(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to resend confirmation email right now.',
      );
    }
  };

  const handleGoogleSignup = async () => {
    setServerError(null);
    try {
      const { url } = await getGoogleOAuthUrl({ redirect: safeRedirect }).unwrap();
      window.location.assign(url);
    } catch (err) {
      setServerError(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to initialize Google sign-up.',
      );
    }
  };

  return (
    <AuthCardShell
      title="Create account"
      subtitle="Verify your Gmail/email to activate password login, or sign in directly with Google."
      activeTab="signup"
      redirectQuery={safeRedirect !== '/dashboard' ? safeRedirect : undefined}
      footer={
        <p>
          Already have an account?{' '}
          <Link
            to={`/login?redirect=${encodeURIComponent(safeRedirect)}`}
            className="text-light-primary dark:text-dark-primary font-semibold hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      {serverError && <AlertBanner variant="error" icon="error" description={serverError} />}

      {verificationNotice ? (
        <div className="flex flex-col gap-3.5">
          <AlertBanner
            variant="warning"
            icon="mark_email_read"
            title="Confirm your email in Gmail / Inbox"
            description={verificationNotice}
          />
          <Button
            variant="primary"
            iconRight="arrow_forward"
            className="w-full py-2.5 rounded-lg font-semibold"
            onClick={() =>
              navigate(
                `/login?email=${encodeURIComponent(submittedEmail)}&redirect=${encodeURIComponent(safeRedirect)}`,
              )
            }
          >
            Go to Sign In (After Confirming)
          </Button>
          <Button
            variant="outline"
            icon="forward_to_inbox"
            disabled={isResending}
            className="w-full py-2.5 rounded-lg"
            onClick={() => void handleResend()}
          >
            {isResending ? 'Resending...' : 'Resend Confirmation Email'}
          </Button>
          <GoogleAuthButton
            loading={isGoogleLoading}
            label="Or Continue Directly with Google"
            onClick={handleGoogleSignup}
          />
        </div>
      ) : (
        <>
          <GoogleAuthButton loading={isGoogleLoading} onClick={handleGoogleSignup} />

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65" />
            <span className="px-3 font-label text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline">
              or sign up with email
            </span>
            <div className="flex-1 border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65" />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3.5" noValidate>
            <FieldWrapper label="Full Name" error={errors.fullName?.message}>
              <TextInput
                type="text"
                autoComplete="name"
                leftIcon="person"
                placeholder="Your Full Name"
                hasError={Boolean(errors.fullName)}
                {...register('fullName', {
                  required: 'Full name is required.',
                  minLength: { value: 2, message: 'Enter at least 2 characters.' },
                })}
              />
            </FieldWrapper>

            <FieldWrapper
              label="Gmail / Email Address"
              error={errors.email?.message}
              helperText="Confirmation link will be sent here before password login is unlocked"
            >
              <TextInput
                type="email"
                autoComplete="email"
                leftIcon="mail"
                placeholder="you@gmail.com"
                hasError={Boolean(errors.email)}
                {...register('email', {
                  required: 'Email address is required.',
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: 'Enter a valid email address.',
                  },
                })}
              />
            </FieldWrapper>

            <FieldWrapper label="Password" error={errors.password?.message}>
              <TextInput
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                leftIcon="lock"
                placeholder="Minimum 8 characters"
                hasError={Boolean(errors.password)}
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
                    value: 8,
                    message: 'Password must be at least 8 characters.',
                  },
                })}
              />
            </FieldWrapper>

            <FieldWrapper label="Confirm Password" error={errors.confirmPassword?.message}>
              <TextInput
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                leftIcon="verified_user"
                placeholder="Re-enter password"
                hasError={Boolean(errors.confirmPassword)}
                {...register('confirmPassword', {
                  required: 'Confirm your password.',
                  validate: (val) => val === passwordVal || 'Passwords do not match.',
                })}
              />
            </FieldWrapper>

            <Button
              type="submit"
              variant="primary"
              iconRight="arrow_forward"
              disabled={isLoading}
              className="w-full py-2.5 rounded-lg font-semibold shadow-sm"
            >
              {isLoading ? 'Sending confirmation...' : 'Sign Up & Send Confirmation'}
            </Button>
          </form>
        </>
      )}
    </AuthCardShell>
  );
}

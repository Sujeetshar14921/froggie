import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCardShell } from '../components/auth/AuthCardShell';
import { AlertBanner } from '../components/common/AlertBanner';
import { Button } from '../components/common/Button';
import { FieldWrapper, TextInput } from '../components/common/FormField';
import { useAppDispatch, useAppSelector } from '../store';
import {
  useConfirmPasswordResetMutation,
  useRequestPasswordResetMutation,
} from '../store/api/authApi';
import { setPendingResetEmail } from '../store/slices/authSlice';
import { showToast } from '../store/slices/editorUiSlice';
import type { ForgotPasswordEmailValues, ResetPasswordValues } from '../types/auth';

export function ForgotPasswordPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const pendingEmail = useAppSelector((state) => state.auth.pendingResetEmail);

  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [targetEmail, setTargetEmail] = useState<string>(pendingEmail ?? '');
  const [recoveryAccessToken, setRecoveryAccessToken] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [requestReset, { isLoading: isRequesting }] = useRequestPasswordResetMutation();
  const [confirmReset, { isLoading: isConfirming }] = useConfirmPasswordResetMutation();

  const emailForm = useForm<ForgotPasswordEmailValues>({
    defaultValues: { email: pendingEmail ?? '' },
  });

  const resetForm = useForm<ResetPasswordValues>({
    defaultValues: { code: '', newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    const hashStr = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const hashParams = new URLSearchParams(hashStr);
    const searchParams = new URLSearchParams(window.location.search);
    const errDesc =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (errDesc) {
      setErrorMessage(errDesc);
      return;
    }
    const accessToken = hashParams.get('access_token');
    const type = hashParams.get('type');
    if (accessToken && (!type || type === 'recovery')) {
      setRecoveryAccessToken(accessToken);
      setStep('reset');
      setInfoMessage('Recovery link verified. Enter your new password below.');
    }
  }, []);

  const handleRequestEmail = async (values: ForgotPasswordEmailValues) => {
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const normalized = values.email.trim().toLowerCase();
      const res = await requestReset({ email: normalized }).unwrap();
      setTargetEmail(normalized);
      dispatch(setPendingResetEmail(normalized));
      setInfoMessage(res.message);
      setStep('reset');
    } catch (err) {
      setErrorMessage(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to send OTP email.',
      );
    }
  };

  const handleResendOtp = async () => {
    const emailToSend = (targetEmail || pendingEmail || emailForm.getValues('email')).trim().toLowerCase();
    if (!emailToSend) return;
    setErrorMessage(null);
    try {
      const res = await requestReset({ email: emailToSend }).unwrap();
      setInfoMessage(res.message);
      dispatch(showToast({ message: 'OTP re-sent to your email.', variant: 'success' }));
    } catch (err) {
      setErrorMessage(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to resend OTP right now.',
      );
    }
  };

  const handleConfirmReset = async (values: ResetPasswordValues) => {
    setErrorMessage(null);
    try {
      const resolvedEmail = (targetEmail || pendingEmail || emailForm.getValues('email')).trim().toLowerCase();
      const res = await confirmReset({
        ...(recoveryAccessToken
          ? { accessToken: recoveryAccessToken }
          : {
              email: resolvedEmail,
              code: values.code.trim(),
            }),
        newPassword: values.newPassword,
      }).unwrap();

      dispatch(setPendingResetEmail(null));
      dispatch(showToast({ message: res.message, variant: 'success' }));
      navigate('/login', { replace: true });
    } catch (err) {
      setErrorMessage(
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to reset password.',
      );
    }
  };

  const newPass = resetForm.watch('newPassword');
  const displayEmail = targetEmail || pendingEmail || 'your inbox';

  return (
    <AuthCardShell
      title={step === 'email' ? 'Reset password with OTP' : 'Verify OTP & set password'}
      subtitle={
        step === 'email'
          ? 'Enter your registered email address to receive a 6-digit password reset OTP.'
          : recoveryAccessToken
            ? 'Your recovery link is active — choose a strong new password.'
            : `Enter the 6-digit OTP sent to ${displayEmail}.`
      }
      footer={
        <p>
          Remembered your password?{' '}
          <Link
            to="/login"
            className="text-light-primary dark:text-dark-primary font-semibold hover:underline"
          >
            Back to Sign In
          </Link>
        </p>
      }
    >
      {errorMessage && <AlertBanner variant="error" icon="error" description={errorMessage} />}
      {infoMessage && (
        <AlertBanner
          variant={recoveryAccessToken ? 'success' : 'warning'}
          icon={recoveryAccessToken ? 'verified' : 'mark_email_read'}
          description={infoMessage}
        />
      )}

      {step === 'email' ? (
        <form
          onSubmit={emailForm.handleSubmit(handleRequestEmail)}
          className="flex flex-col gap-3.5"
          noValidate
        >
          <FieldWrapper label="Email Address" error={emailForm.formState.errors.email?.message}>
            <TextInput
              type="email"
              autoComplete="email"
              leftIcon="mail"
              placeholder="you@example.com"
              hasError={Boolean(emailForm.formState.errors.email)}
              {...emailForm.register('email', {
                required: 'Enter your registered email address.',
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: 'Enter a valid email address.',
                },
              })}
            />
          </FieldWrapper>

          <Button
            type="submit"
            variant="primary"
            iconRight="arrow_forward"
            disabled={isRequesting}
            className="w-full py-2.5 rounded-lg font-semibold shadow-sm"
          >
            {isRequesting ? 'Sending OTP...' : 'Send 6-Digit OTP'}
          </Button>
        </form>
      ) : (
        <form
          onSubmit={resetForm.handleSubmit(handleConfirmReset)}
          className="flex flex-col gap-3.5"
          noValidate
        >
          {!recoveryAccessToken && (
            <FieldWrapper
              label="6-Digit Email OTP"
              error={resetForm.formState.errors.code?.message}
              helperText="Enter the OTP sent to your email (or click the backup link in the email)."
            >
              <TextInput
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                leftIcon="key"
                placeholder="Enter 6-digit OTP"
                hasError={Boolean(resetForm.formState.errors.code)}
                {...resetForm.register('code', {
                  required: 'Enter the OTP sent to your email.',
                  minLength: { value: 4, message: 'Enter at least 4 characters.' },
                })}
              />
            </FieldWrapper>
          )}

          <FieldWrapper
            label="New Password"
            error={resetForm.formState.errors.newPassword?.message}
          >
            <TextInput
              type={showNewPassword ? 'text' : 'password'}
              autoComplete="new-password"
              leftIcon="lock"
              placeholder="Minimum 8 characters"
              hasError={Boolean(resetForm.formState.errors.newPassword)}
              rightAdornment={
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="text-light-outline dark:text-dark-outline hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {showNewPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              }
              {...resetForm.register('newPassword', {
                required: 'New password is required.',
                minLength: {
                  value: 8,
                  message: 'Password must be at least 8 characters.',
                },
              })}
            />
          </FieldWrapper>

          <FieldWrapper
            label="Confirm New Password"
            error={resetForm.formState.errors.confirmPassword?.message}
          >
            <TextInput
              type={showNewPassword ? 'text' : 'password'}
              autoComplete="new-password"
              leftIcon="verified_user"
              placeholder="Repeat new password"
              hasError={Boolean(resetForm.formState.errors.confirmPassword)}
              {...resetForm.register('confirmPassword', {
                required: 'Confirm your new password.',
                validate: (val) => val === newPass || 'Passwords do not match.',
              })}
            />
          </FieldWrapper>

          <div className="flex flex-col gap-2.5 pt-1">
            <Button
              type="submit"
              variant="primary"
              iconRight="arrow_forward"
              disabled={isConfirming}
              className="w-full py-2.5 rounded-lg font-semibold shadow-sm"
            >
              {isConfirming ? 'Updating password...' : 'Update Password'}
            </Button>
            {!recoveryAccessToken && (
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  icon="forward_to_inbox"
                  disabled={isRequesting}
                  className="w-full py-2.5 rounded-lg"
                  onClick={() => void handleResendOtp()}
                >
                  {isRequesting ? 'Sending...' : 'Resend OTP'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  icon="arrow_back"
                  className="w-full py-2.5 rounded-lg"
                  onClick={() => {
                    setStep('email');
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                >
                  Change Email
                </Button>
              </div>
            )}
          </div>
        </form>
      )}
    </AuthCardShell>
  );
}

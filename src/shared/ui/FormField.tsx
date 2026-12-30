import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

interface FieldWrapperProps {
  label: string;
  error?: string;
  helperText?: string;
  headerAction?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function FieldWrapper({
  label,
  error,
  helperText,
  headerAction,
  className,
  children,
}: FieldWrapperProps) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-center justify-between gap-gutter-xs">
        <span className="font-label text-label-md font-medium text-light-on-surface dark:text-dark-on-surface">
          {label}
        </span>
        {headerAction}
      </div>
      {children}
      {error ? (
        <span
          role="alert"
          className="font-body text-body-sm text-light-error dark:text-dark-error"
        >
          {error}
        </span>
      ) : helperText ? (
        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {helperText}
        </span>
      ) : null}
    </label>
  );
}

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leftIcon?: string;
  rightAdornment?: ReactNode;
}

export function TextInput({
  hasError,
  leftIcon,
  rightAdornment,
  className,
  ...props
}: TextInputProps) {
  const inputNode = (
    <input
      aria-invalid={hasError ? 'true' : undefined}
      className={cn(
        'w-full rounded-lg border bg-light-surface-container-low/75 dark:bg-dark-surface-container py-2.5 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 transition-colors duration-state-change',
        leftIcon ? 'pl-10' : 'px-3.5',
        rightAdornment ? 'pr-10' : 'pr-3.5',
        hasError
          ? 'border-light-error dark:border-dark-error focus:border-light-error focus:ring-light-error/25'
          : 'border-light-outline-variant/85 dark:border-dark-outline-variant focus:border-light-primary dark:focus:border-dark-primary focus:ring-light-primary/20 dark:focus:ring-dark-primary/20',
        className,
      )}
      {...props}
    />
  );

  if (!leftIcon && !rightAdornment) {
    return inputNode;
  }

  return (
    <div className="relative">
      {leftIcon ? (
        <span
          className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          {leftIcon}
        </span>
      ) : null}
      {inputNode}
      {rightAdornment ? (
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">
          {rightAdornment}
        </div>
      ) : null}
    </div>
  );
}

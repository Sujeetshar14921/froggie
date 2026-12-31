import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'icon' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: string;
  iconRight?: string;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary hover:opacity-95',
  secondary:
    'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container hover:opacity-95',
  outline:
    'border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary',
  ghost:
    'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
  icon: 'w-9 h-9 sm:w-8 sm:h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
  danger:
    'bg-light-error text-light-on-error dark:bg-dark-error dark:text-dark-on-error hover:opacity-95',
};

const SIZE_CLASSES: Record<'sm' | 'md', string> = {
  sm: 'min-h-[36px] sm:min-h-0 px-gutter-sm py-1.5 sm:py-gutter-xs text-label-md',
  md: 'min-h-[40px] sm:min-h-0 px-gutter-md py-2 sm:py-gutter-xs text-label-lg',
};

export function Button({
  variant = 'outline',
  size = 'md',
  icon,
  iconRight,
  className,
  disabled,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-gutter-xs rounded font-label whitespace-nowrap shrink-0 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary',
        VARIANT_CLASSES[variant],
        variant !== 'icon' && SIZE_CLASSES[size],
        disabled && 'opacity-50 cursor-not-allowed',
        className,
      )}
      {...rest}
    >
      {icon ? (
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
      {iconRight ? (
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          {iconRight}
        </span>
      ) : null}
    </button>
  );
}

import type { ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'neutral';

interface BadgeProps {
  variant?: BadgeVariant;
  icon?: string;
  children: ReactNode;
  className?: string;
  role?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  success:
    'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container',
  warning: 'bg-warning-container text-on-warning-container',
  error:
    'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container',
  neutral:
    'bg-light-surface-container-high text-light-on-surface dark:bg-dark-surface-container-high dark:text-dark-on-surface',
};

export function Badge({
  variant = 'neutral',
  icon,
  children,
  className,
  role,
}: BadgeProps) {
  return (
    <span
      role={role}
      className={cn(
        'inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0',
        BADGE_CLASSES[variant],
        className,
      )}
    >
      {icon ? (
        <span className="material-symbols-outlined text-label-md" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}

import type { ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

interface AlertBannerProps {
  variant: 'warning' | 'error' | 'success';
  icon: string;
  title?: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

const ALERT_CLASSES = {
  warning: 'bg-warning-container text-on-warning-container border-warning',
  error:
    'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error',
  success:
    'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 border-emerald-500/50',
};

export function AlertBanner({
  variant,
  icon,
  title,
  description,
  action,
  className,
}: AlertBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start sm:items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-md border',
        ALERT_CLASSES[variant],
        className,
      )}
    >
      <div className="flex items-start gap-gutter-sm min-w-0">
        <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
          {icon}
        </span>
        <div className="min-w-0">
          {title ? <div className="font-label text-label-lg">{title}</div> : null}
          <div className="font-body text-body-sm">{description}</div>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

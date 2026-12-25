import { Button } from './Button';

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-lg border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
      <div className="w-12 h-12 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex items-center justify-center text-light-primary dark:text-dark-primary">
        <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div>
        <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
          {title}
        </h3>
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-gutter-xs max-w-md">
          {description}
        </p>
      </div>
      <Button variant="primary" icon="add" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}

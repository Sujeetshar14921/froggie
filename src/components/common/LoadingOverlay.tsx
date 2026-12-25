interface LoadingOverlayProps {
  message: string;
}

export function LoadingOverlay({ message }: LoadingOverlayProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-20 bg-light-surface/80 dark:bg-dark-surface/80 flex flex-col items-center justify-center gap-gutter-md"
    >
      <div className="w-8 h-8 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin" />
      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
        {message}
      </span>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface animate-pulse">
      <div className="h-14 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-lg flex items-center justify-between">
        <div className="w-48 h-6 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
        <div className="w-56 h-7 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high" />
      </div>
      <div className="flex-1 flex p-gutter-lg gap-gutter-lg">
        <div className="hidden lg:block w-60 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low" />
        <div className="flex-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low" />
        <div className="hidden lg:block w-[44%] rounded-lg bg-light-surface-container dark:bg-dark-surface-container" />
      </div>
    </div>
  );
}

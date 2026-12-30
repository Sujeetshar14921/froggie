import {
  useEffect,
  useRef,
  useState,
} from 'react';

export const MIN_LOADING_DURATION_MS = 0;

interface LoadingOverlayProps {
  message: string;
}

function SpinnerLoader({ message }: { message?: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        aria-hidden="true"
        className="w-8 h-8 rounded-full border-[2.5px] border-light-primary/25 dark:border-dark-primary/25 border-t-light-primary dark:border-t-dark-primary animate-spin"
      />
      {message ? (
        <span className="font-label text-label-md font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {message}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Holds loading state for at least `minDurationMs` once activated to avoid brief flickers.
 */
export function useMinimumLoading(
  isLoading: boolean,
  minDurationMs = MIN_LOADING_DURATION_MS,
): boolean {
  const [holding, setHolding] = useState(isLoading);
  const startedAtRef = useRef<number | null>(isLoading ? Date.now() : null);

  useEffect(() => {
    if (isLoading) {
      if (startedAtRef.current === null) {
        startedAtRef.current = Date.now();
      }
      setHolding(true);
      return;
    }

    if (startedAtRef.current === null) {
      setHolding(false);
      return;
    }

    const remaining = minDurationMs - (Date.now() - startedAtRef.current);
    if (remaining <= 0) {
      startedAtRef.current = null;
      setHolding(false);
      return;
    }

    const timer = window.setTimeout(() => {
      startedAtRef.current = null;
      setHolding(false);
    }, remaining);

    return () => window.clearTimeout(timer);
  }, [isLoading, minDurationMs]);

  return isLoading || holding;
}

export function LoadingOverlay({ message }: LoadingOverlayProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-20 bg-light-surface/85 dark:bg-dark-surface/85 backdrop-blur-sm flex items-center justify-center"
    >
      <SpinnerLoader message={message} />
    </div>
  );
}

export function WorkspaceSkeleton({
  message = 'Loading workspace...',
  fullscreen = true,
}: {
  message?: string;
  fullscreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        fullscreen ? 'min-h-screen' : 'min-h-[240px] h-full w-full rounded-xl'
      } flex items-center justify-center bg-light-surface dark:bg-dark-surface`}
    >
      <SpinnerLoader message={message} />
    </div>
  );
}

export function MinimalSpinnerFallback({ fullscreen = true }: { fullscreen?: boolean }) {
  return (
    <div
      role="status"
      aria-label="Loading view"
      className={
        fullscreen
          ? 'flex-1 min-h-[60vh] flex items-center justify-center bg-light-surface dark:bg-dark-surface'
          : 'min-h-[240px] h-full w-full rounded-xl flex items-center justify-center bg-light-surface-container-low/60 dark:bg-dark-surface-container-low/60'
      }
    >
      <SpinnerLoader />
    </div>
  );
}

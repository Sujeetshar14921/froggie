import {
  useEffect,
  useRef,
  useState,
} from 'react';
import { FrogMascot } from './FrogMascot';

export const MIN_LOADING_DURATION_MS = 2000;

interface LoadingOverlayProps {
  message: string;
}

function FrogLoader({ message }: LoadingOverlayProps) {
  return (
    <div className="flex flex-col items-center gap-3">
      <FrogMascot className="w-44" />
      <span className="font-label text-label-lg font-semibold text-light-on-surface dark:text-dark-on-surface">
        {message}
      </span>
    </div>
  );
}

/**
 * Ensures main Froggie loader stays visible for at least `minDurationMs` (default 2s)
 * once activated so the mascot animation completes without flickering.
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
      <FrogLoader message={message} />
    </div>
  );
}

export function WorkspaceSkeleton({
  message = 'Aapka workspace khul raha hai...',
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
      <FrogLoader message={message} />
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
      <div className="w-7 h-7 rounded-full border-2 border-light-primary dark:border-dark-primary border-t-transparent animate-spin" />
    </div>
  );
}

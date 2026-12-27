import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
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
 * Ensures any loading indicator stays visible for at least `minDurationMs` (default 2s)
 * once it activates, so the jumping mascot animation plays smoothly without flickering.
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

function FallbackMountSignal({ onMount }: { onMount: () => void }) {
  useEffect(() => {
    onMount();
  }, [onMount]);
  return null;
}

export function MinDurationSuspense({
  minDurationMs = MIN_LOADING_DURATION_MS,
  fullscreen = true,
  children,
}: {
  minDurationMs?: number;
  fullscreen?: boolean;
  children: ReactNode;
}) {
  const [holdVisible, setHoldVisible] = useState(false);
  const timerRef = useRef<number | null>(null);

  const handleFallbackMount = useCallback(() => {
    setHoldVisible(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHoldVisible(false);
    }, minDurationMs);
  }, [minDurationMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <div className={fullscreen ? 'relative flex-1 flex flex-col min-h-0' : 'relative min-h-[240px]'}>
      <Suspense
        fallback={
          <>
            <FallbackMountSignal onMount={handleFallbackMount} />
            <WorkspaceSkeleton fullscreen={fullscreen} />
          </>
        }
      >
        {children}
      </Suspense>

      {holdVisible ? (
        <div
          className={
            fullscreen
              ? 'fixed inset-0 z-40'
              : 'absolute inset-0 z-30 flex items-center justify-center bg-light-surface dark:bg-dark-surface'
          }
        >
          <WorkspaceSkeleton fullscreen={fullscreen} />
        </div>
      ) : null}
    </div>
  );
}

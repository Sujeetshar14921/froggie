import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

export type FloatingCornerAnchor = 'bottom-right' | 'top-right';
export type FloatingHorizontalSide = 'left' | 'right';
export type FloatingVerticalAnchor = 'top' | 'bottom';

export interface FloatingEdgeOffsets {
  /** Distance in pixels from the horizontal `side` edge (or right edge by default). */
  x: number;
  /** Distance in pixels from the vertical `verticalAnchor` edge. */
  y: number;
  side?: FloatingHorizontalSide;
  verticalAnchor?: FloatingVerticalAnchor;
}

export interface ViewportAndElementDims {
  elementWidth: number;
  elementHeight: number;
  viewportWidth: number;
  viewportHeight: number;
}

const DEFAULT_MARGIN_PX = 12;
const DRAG_THRESHOLD_PX = 5;

export function clampFloatingOffsets(
  offsets: FloatingEdgeOffsets,
  dims: ViewportAndElementDims,
  margin = DEFAULT_MARGIN_PX,
): FloatingEdgeOffsets {
  const maxX = Math.max(margin, dims.viewportWidth - dims.elementWidth - margin);
  const maxY = Math.max(margin, dims.viewportHeight - dims.elementHeight - margin);
  return {
    ...offsets,
    x: Math.round(Math.min(maxX, Math.max(margin, offsets.x))),
    y: Math.round(Math.min(maxY, Math.max(margin, offsets.y))),
  };
}

/**
 * Snaps a dropped floating box cleanly to the nearest left or right viewport border
 * (AssistiveTouch / floating orb behavior) so it never sits blocking the middle.
 */
export function snapCoordsToHorizontalEdge(
  coords: { left: number; top: number },
  dims: ViewportAndElementDims,
  options?: {
    margin?: number;
    allowVerticalFlip?: boolean;
    defaultVerticalAnchor?: FloatingVerticalAnchor;
  },
): Required<FloatingEdgeOffsets> {
  const margin = options?.margin ?? DEFAULT_MARGIN_PX;
  const centerX = coords.left + dims.elementWidth / 2;
  const centerY = coords.top + dims.elementHeight / 2;

  const side: FloatingHorizontalSide =
    centerX < dims.viewportWidth / 2 ? 'left' : 'right';

  const verticalAnchor: FloatingVerticalAnchor = options?.allowVerticalFlip
    ? centerY < dims.viewportHeight / 2
      ? 'top'
      : 'bottom'
    : options?.defaultVerticalAnchor ?? 'bottom';

  const rawY =
    verticalAnchor === 'top'
      ? coords.top
      : dims.viewportHeight - (coords.top + dims.elementHeight);
  const maxY = Math.max(margin, dims.viewportHeight - dims.elementHeight - margin);

  return {
    side,
    verticalAnchor,
    x: margin,
    y: Math.round(Math.min(maxY, Math.max(margin, rawY))),
  };
}

function getViewportDims(): { viewportWidth: number; viewportHeight: number } {
  if (typeof window === 'undefined') {
    return { viewportWidth: 1280, viewportHeight: 800 };
  }
  return { viewportWidth: window.innerWidth, viewportHeight: window.innerHeight };
}

function loadSavedOffsets(storageKey: string): FloatingEdgeOffsets | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FloatingEdgeOffsets>;
    if (
      typeof parsed?.x === 'number' &&
      Number.isFinite(parsed.x) &&
      typeof parsed?.y === 'number' &&
      Number.isFinite(parsed.y)
    ) {
      return {
        x: parsed.x,
        y: parsed.y,
        ...(parsed.side === 'left' || parsed.side === 'right' ? { side: parsed.side } : {}),
        ...(parsed.verticalAnchor === 'top' || parsed.verticalAnchor === 'bottom'
          ? { verticalAnchor: parsed.verticalAnchor }
          : {}),
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function persistOffsets(storageKey: string, value: FloatingEdgeOffsets | null): void {
  try {
    if (!value) {
      localStorage.removeItem(storageKey);
    } else {
      localStorage.setItem(storageKey, JSON.stringify(value));
    }
  } catch {
    // Ignore storage write errors
  }
}

interface UseFloatingDragOptions {
  anchor: FloatingCornerAnchor;
  storageKey: string;
  margin?: number;
  /** When true, dropping always snaps cleanly to the nearest left or right viewport border. */
  snapToHorizontalEdge?: boolean;
}

/**
 * Reusable drag-and-drop positioning hook for fixed floating HUDs & circular assistant orbs.
 * Supports free placement or magnetic side-edge snapping, viewport clamping, click vs drag (>5px),
 * and localStorage persistence.
 */
export function useFloatingDragPosition({
  anchor,
  storageKey,
  margin = DEFAULT_MARGIN_PX,
  snapToHorizontalEdge = false,
}: UseFloatingDragOptions) {
  const defaultVerticalAnchor: FloatingVerticalAnchor =
    anchor === 'bottom-right' ? 'bottom' : 'top';

  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<FloatingEdgeOffsets | null>(() => {
    const saved = loadSavedOffsets(storageKey);
    if (!saved) return null;
    if (snapToHorizontalEdge) {
      return {
        side: saved.side ?? 'right',
        verticalAnchor: saved.verticalAnchor ?? defaultVerticalAnchor,
        x: margin,
        y: saved.y,
      };
    }
    return saved;
  });
  const [liveDragCoords, setLiveDragCoords] = useState<{ left: number; top: number } | null>(null);
  const [visualClampedY, setVisualClampedY] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const positionRef = useRef<FloatingEdgeOffsets | null>(position);
  const liveCoordsRef = useRef<{ left: number; top: number } | null>(liveDragCoords);
  const suppressNextClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  positionRef.current = position;
  liveCoordsRef.current = liveDragCoords;

  const reclampToViewport = useCallback(() => {
    const current = positionRef.current;
    const el = containerRef.current;
    if (!current || !el || liveCoordsRef.current) return;

    const rect = el.getBoundingClientRect();
    const { viewportWidth, viewportHeight } = getViewportDims();

    if (snapToHorizontalEdge) {
      const maxY = Math.max(margin, viewportHeight - rect.height - margin);
      const safeY = Math.round(Math.min(maxY, Math.max(margin, current.y)));
      setVisualClampedY(safeY !== current.y ? safeY : null);
      return;
    }

    const next = clampFloatingOffsets(
      current,
      {
        elementWidth: rect.width,
        elementHeight: rect.height,
        viewportWidth,
        viewportHeight,
      },
      margin,
    );
    if (next.x !== current.x || next.y !== current.y) {
      positionRef.current = next;
      setPosition(next);
      persistOffsets(storageKey, next);
    }
  }, [margin, snapToHorizontalEdge, storageKey]);

  useEffect(() => {
    reclampToViewport();
    const onResize = () => reclampToViewport();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cleanupDragRef.current?.();
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
      }
    };
  }, [reclampToViewport]);

  const startDrag = useCallback(
    (
      event: React.PointerEvent,
      options?: { allowInteractiveRoot?: boolean },
    ) => {
      if (event.button !== 0) return;
      const targetEl = event.target as HTMLElement | null;
      if (
        !options?.allowInteractiveRoot &&
        targetEl?.closest('button, a, input, textarea, select, [role="separator"]')
      ) {
        return;
      }

      const el = containerRef.current;
      if (!el) return;

      cleanupDragRef.current?.();

      const rect = el.getBoundingClientRect();
      const startLeft = rect.left;
      const startTop = rect.top;
      const startClientX = event.clientX;
      const startClientY = event.clientY;
      let hasExceededThreshold = false;
      const prevUserSelect = document.body.style.userSelect;
      const prevCursor = document.body.style.cursor;

      const onPointerMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startClientX;
        const dy = moveEvent.clientY - startClientY;

        if (!hasExceededThreshold) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
          hasExceededThreshold = true;
          document.body.style.userSelect = 'none';
          document.body.style.cursor = 'grabbing';
          setIsDragging(true);
        }

        const latestRect = containerRef.current?.getBoundingClientRect() ?? rect;
        const { viewportWidth, viewportHeight } = getViewportDims();
        const maxLeft = Math.max(margin, viewportWidth - latestRect.width - margin);
        const maxTop = Math.max(margin, viewportHeight - latestRect.height - margin);
        const nextCoords = {
          left: Math.round(Math.min(maxLeft, Math.max(margin, startLeft + dx))),
          top: Math.round(Math.min(maxTop, Math.max(margin, startTop + dy))),
        };
        liveCoordsRef.current = nextCoords;
        setLiveDragCoords(nextCoords);
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
        if (hasExceededThreshold) {
          document.body.style.userSelect = prevUserSelect;
          document.body.style.cursor = prevCursor;
          setIsDragging(false);
        }
        cleanupDragRef.current = null;
      };

      function onPointerEnd() {
        cleanup();
        if (hasExceededThreshold) {
          suppressNextClickRef.current = true;
          if (suppressResetTimerRef.current !== null) {
            window.clearTimeout(suppressResetTimerRef.current);
          }
          suppressResetTimerRef.current = window.setTimeout(() => {
            suppressNextClickRef.current = false;
            suppressResetTimerRef.current = null;
          }, 120);

          const dropped = liveCoordsRef.current;
          const latestRect = containerRef.current?.getBoundingClientRect() ?? rect;
          const { viewportWidth, viewportHeight } = getViewportDims();

          if (dropped) {
            let finalState: FloatingEdgeOffsets;
            if (snapToHorizontalEdge) {
              finalState = snapCoordsToHorizontalEdge(
                dropped,
                {
                  elementWidth: latestRect.width,
                  elementHeight: latestRect.height,
                  viewportWidth,
                  viewportHeight,
                },
                {
                  margin,
                  allowVerticalFlip: anchor === 'bottom-right',
                  defaultVerticalAnchor,
                },
              );
            } else {
              finalState = clampFloatingOffsets(
                {
                  side: 'right',
                  verticalAnchor: defaultVerticalAnchor,
                  x: viewportWidth - dropped.left - latestRect.width,
                  y:
                    defaultVerticalAnchor === 'bottom'
                      ? viewportHeight - dropped.top - latestRect.height
                      : dropped.top,
                },
                {
                  elementWidth: latestRect.width,
                  elementHeight: latestRect.height,
                  viewportWidth,
                  viewportHeight,
                },
                margin,
              );
            }
            liveCoordsRef.current = null;
            setLiveDragCoords(null);
            setVisualClampedY(null);
            positionRef.current = finalState;
            setPosition(finalState);
            persistOffsets(storageKey, finalState);
          }
        }
      }

      cleanupDragRef.current = cleanup;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
    },
    [anchor, defaultVerticalAnchor, margin, snapToHorizontalEdge, storageKey],
  );

  const suppressClickIfDragged = useCallback((event: React.MouseEvent) => {
    if (!suppressNextClickRef.current) return;
    suppressNextClickRef.current = false;
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
    }
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const resetPosition = useCallback(() => {
    liveCoordsRef.current = null;
    setLiveDragCoords(null);
    setVisualClampedY(null);
    positionRef.current = null;
    setPosition(null);
    persistOffsets(storageKey, null);
  }, [storageKey]);

  const activeSide: FloatingHorizontalSide = position?.side ?? 'right';
  const activeVerticalAnchor: FloatingVerticalAnchor =
    position?.verticalAnchor ?? defaultVerticalAnchor;

  let style: React.CSSProperties | undefined;
  if (liveDragCoords) {
    style = {
      left: `${liveDragCoords.left}px`,
      top: `${liveDragCoords.top}px`,
      right: 'auto',
      bottom: 'auto',
    };
  } else if (position) {
    const resolvedY = visualClampedY ?? position.y;
    style = {
      ...(activeSide === 'left'
        ? { left: `${position.x}px`, right: 'auto' }
        : { right: `${position.x}px`, left: 'auto' }),
      ...(activeVerticalAnchor === 'top'
        ? { top: `${resolvedY}px`, bottom: 'auto' }
        : { bottom: `${resolvedY}px`, top: 'auto' }),
    };
  }

  return {
    containerRef,
    position,
    side: activeSide,
    verticalAnchor: activeVerticalAnchor,
    style,
    isDragging,
    startDrag,
    suppressClickIfDragged,
    resetPosition,
    reclampToViewport,
  };
}

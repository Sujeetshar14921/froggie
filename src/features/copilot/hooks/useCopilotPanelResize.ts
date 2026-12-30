import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';

export interface CopilotPanelSize {
  width: number;
  height: number;
}

export type CopilotResizeAxis =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export const DEFAULT_COPILOT_PANEL_SIZE: CopilotPanelSize = { width: 410, height: 640 };
export const MIN_COPILOT_PANEL_SIZE: CopilotPanelSize = { width: 340, height: 380 };
export const EXPANDED_COPILOT_PANEL_SIZE: CopilotPanelSize = { width: 720, height: 780 };

export function clampCopilotPanelSize(
  size: CopilotPanelSize,
  viewport: { width: number; height: number },
): CopilotPanelSize {
  const maxWidth = Math.max(MIN_COPILOT_PANEL_SIZE.width, viewport.width - 24);
  const maxHeight = Math.max(MIN_COPILOT_PANEL_SIZE.height, viewport.height - 88);
  return {
    width: Math.round(Math.min(maxWidth, Math.max(MIN_COPILOT_PANEL_SIZE.width, size.width))),
    height: Math.round(Math.min(maxHeight, Math.max(MIN_COPILOT_PANEL_SIZE.height, size.height))),
  };
}

function getViewportBounds(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function loadSavedPanelSize(): CopilotPanelSize {
  const viewport = getViewportBounds();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.copilotPanelSize);
    if (!raw) return clampCopilotPanelSize(DEFAULT_COPILOT_PANEL_SIZE, viewport);
    const parsed = JSON.parse(raw) as Partial<CopilotPanelSize>;
    if (
      typeof parsed?.width === 'number' &&
      Number.isFinite(parsed.width) &&
      typeof parsed?.height === 'number' &&
      Number.isFinite(parsed.height)
    ) {
      return clampCopilotPanelSize({ width: parsed.width, height: parsed.height }, viewport);
    }
  } catch {
    // Ignore storage read errors
  }
  return clampCopilotPanelSize(DEFAULT_COPILOT_PANEL_SIZE, viewport);
}

function persistPanelSize(size: CopilotPanelSize): void {
  try {
    localStorage.setItem(STORAGE_KEYS.copilotPanelSize, JSON.stringify(size));
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Manages persisted, viewport-clamped drag stretching from the left/top/top-left
 * edges of the bottom-right anchored Froggie Copilot panel.
 */
export function useCopilotPanelResize() {
  const [size, setSize] = useState<CopilotPanelSize>(loadSavedPanelSize);
  const [isResizing, setIsResizing] = useState(false);
  const sizeRef = useRef<CopilotPanelSize>(size);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  sizeRef.current = size;

  useEffect(() => {
    const onWindowResize = () => {
      const next = clampCopilotPanelSize(sizeRef.current, getViewportBounds());
      sizeRef.current = next;
      setSize(next);
    };
    window.addEventListener('resize', onWindowResize);
    return () => {
      window.removeEventListener('resize', onWindowResize);
      cleanupDragRef.current?.();
    };
  }, []);

  const startResize = useCallback((axis: CopilotResizeAxis, event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    cleanupDragRef.current?.();

    const startX = event.clientX;
    const startY = event.clientY;
    const initial = sizeRef.current;
    const cursor =
      axis === 'left' || axis === 'right'
        ? 'ew-resize'
        : axis === 'top' || axis === 'bottom'
          ? 'ns-resize'
          : axis === 'top-left' || axis === 'bottom-right'
            ? 'nwse-resize'
            : 'nesw-resize';

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = cursor;
    setIsResizing(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaW =
        axis === 'left' || axis === 'top-left' || axis === 'bottom-left'
          ? startX - moveEvent.clientX
          : axis === 'right' || axis === 'top-right' || axis === 'bottom-right'
            ? moveEvent.clientX - startX
            : 0;
      const deltaH =
        axis === 'top' || axis === 'top-left' || axis === 'top-right'
          ? startY - moveEvent.clientY
          : axis === 'bottom' || axis === 'bottom-left' || axis === 'bottom-right'
            ? moveEvent.clientY - startY
            : 0;
      const next = clampCopilotPanelSize(
        { width: initial.width + deltaW, height: initial.height + deltaH },
        getViewportBounds(),
      );
      sizeRef.current = next;
      setSize(next);
    };

    function cleanup() {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      setIsResizing(false);
      cleanupDragRef.current = null;
    }

    function onPointerEnd() {
      cleanup();
      persistPanelSize(sizeRef.current);
    }

    cleanupDragRef.current = cleanup;
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
  }, []);

  const isExpanded = size.width >= 560 || size.height >= 710;

  const toggleExpanded = useCallback(() => {
    const target = isExpanded ? DEFAULT_COPILOT_PANEL_SIZE : EXPANDED_COPILOT_PANEL_SIZE;
    const next = clampCopilotPanelSize(target, getViewportBounds());
    sizeRef.current = next;
    setSize(next);
    persistPanelSize(next);
  }, [isExpanded]);

  const resetSize = useCallback(() => {
    const next = clampCopilotPanelSize(DEFAULT_COPILOT_PANEL_SIZE, getViewportBounds());
    sizeRef.current = next;
    setSize(next);
    persistPanelSize(next);
  }, []);

  return {
    size,
    isResizing,
    isExpanded,
    startResize,
    toggleExpanded,
    resetSize,
  };
}

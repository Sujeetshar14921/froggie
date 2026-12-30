import { useEffect, useState, type RefObject } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { setPreviewPaneWidthPct } from '@/features/studio/store/editorUiSlice';

interface SplitDividerProps {
  workspaceRef: RefObject<HTMLDivElement | null>;
}

export function SplitDivider({ workspaceRef }: SplitDividerProps) {
  const dispatch = useAppDispatch();
  const previewPaneWidthPct = useAppSelector((state) => state.editorUi.previewPaneWidthPct);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;

    const handleMouseMove = (event: MouseEvent) => {
      if (!workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rightPct = ((rect.right - event.clientX) / rect.width) * 100;
      dispatch(setPreviewPaneWidthPct(Math.round(rightPct)));
    };

    const handleMouseUp = () => setDragging(false);

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragging, workspaceRef, dispatch]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      dispatch(setPreviewPaneWidthPct(previewPaneWidthPct + 2));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      dispatch(setPreviewPaneWidthPct(previewPaneWidthPct - 2));
    }
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize editor and preview"
      aria-valuemin={30}
      aria-valuemax={62}
      aria-valuenow={previewPaneWidthPct}
      tabIndex={0}
      onMouseDown={() => setDragging(true)}
      onKeyDown={handleKeyDown}
      className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize bg-light-outline-variant/40 dark:bg-dark-outline-variant/40 hover:bg-light-primary dark:hover:bg-dark-primary transition-colors duration-state-change items-center justify-center focus:outline-none focus:bg-light-primary"
    >
      <div className="w-0.5 h-8 rounded-full bg-light-outline dark:bg-dark-outline" />
    </div>
  );
}

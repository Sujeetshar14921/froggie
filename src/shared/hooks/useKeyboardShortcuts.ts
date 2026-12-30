import { useEffect } from 'react';

interface KeyboardShortcutOptions {
  isLatexMode: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onCompileLatex: () => void;
}

export function useKeyboardShortcuts({
  isLatexMode,
  onUndo,
  onRedo,
  onCompileLatex,
}: KeyboardShortcutOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;

      if (isLatexMode && event.key === 'Enter') {
        event.preventDefault();
        onCompileLatex();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isTextInput) return;

      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        onUndo();
      } else if (
        event.key.toLowerCase() === 'y' ||
        (event.key.toLowerCase() === 'z' && event.shiftKey)
      ) {
        event.preventDefault();
        onRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLatexMode, onUndo, onRedo, onCompileLatex]);
}

import { useEffect, useState } from 'react';
import { A4_WIDTH_PT } from '../../utils/resumeLayout';

/** Fits an A4 page to its container. The callback ref survives the container being remounted. */
export function usePageScale(zoom: number, thumbnail = false) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!node) return;
    const update = () => setWidth(node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  const desired = zoom / 100;
  let scale = desired;
  if (width > 0) {
    const fit = Math.max(0.2, (width - (thumbnail ? 0 : 12)) / A4_WIDTH_PT);
    if (thumbnail) scale = fit;
    else scale = width < 500 ? Math.min(fit, desired) : Math.min(1, fit) * desired;
  }
  return [setNode, scale] as const;
}

/** Turns true once web fonts load, so page breaks can be measured again. */
export function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void document.fonts?.ready.then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}
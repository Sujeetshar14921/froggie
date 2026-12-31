import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { apiFetchArrayBuffer } from '@/shared/api/apiClient';
import { applyPdfRuntimePolyfills, resolvePdfWorkerUrl } from '@/shared/utils/polyfills';

applyPdfRuntimePolyfills();
pdfjsLib.GlobalWorkerOptions.workerSrc = resolvePdfWorkerUrl(pdfWorkerUrl);

const MAX_THUMBNAIL_CONCURRENT_FETCHES = 2;
let activeThumbnailFetches = 0;
const thumbnailFetchQueue: Array<() => void> = [];

async function withThumbnailFetchSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeThumbnailFetches >= MAX_THUMBNAIL_CONCURRENT_FETCHES) {
    await new Promise<void>((resolve) => {
      thumbnailFetchQueue.push(resolve);
    });
  }
  activeThumbnailFetches += 1;
  try {
    return await task();
  } finally {
    activeThumbnailFetches -= 1;
    const next = thumbnailFetchQueue.shift();
    if (next) next();
  }
}

const MAX_PDF_URL_CACHE_ENTRIES = 100;
const pdfBytesCache = new Map<string, Uint8Array>();

function getCachedPdfBytes(url: string): Uint8Array | undefined {
  const cached = pdfBytesCache.get(url);
  if (!cached) return undefined;
  pdfBytesCache.delete(url);
  pdfBytesCache.set(url, cached);
  return cached;
}

function storeCachedPdfBytes(url: string, bytes: Uint8Array): void {
  if (pdfBytesCache.has(url)) {
    pdfBytesCache.delete(url);
  } else if (pdfBytesCache.size >= MAX_PDF_URL_CACHE_ENTRIES) {
    const oldestKey = pdfBytesCache.keys().next().value;
    if (oldestKey) pdfBytesCache.delete(oldestKey);
  }
  pdfBytesCache.set(url, bytes);
}

interface PdfLinkHotspot {
  id: string;
  href: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

interface RenderedPageState {
  pageNumber: number;
  aspectRatio: number;
  links: PdfLinkHotspot[];
}

interface LatexPdfViewerProps {
  pdfBase64?: string | null;
  pdfUrl?: string;
  zoom?: number;
  invertColors?: boolean;
  thumbnail?: boolean;
  maxPages?: number;
  onPageCountChange?: (count: number) => void;
  onError?: (message?: string) => void;
  className?: string;
}

const DEFAULT_A4_RATIO = 841.89 / 595.28;

function sanitizePdfHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(?:https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  displayWidthPx: number;
  thumbnail: boolean;
  onLinksExtracted: (pageNum: number, aspectRatio: number, links: PdfLinkHotspot[]) => void;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  displayWidthPx,
  thumbnail,
  onLinksExtracted,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const aspectRatio = baseViewport.height / Math.max(1, baseViewport.width);
        const cssScale = Math.max(0.25, displayWidthPx / Math.max(1, baseViewport.width));
        const dpr = thumbnail ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale: cssScale * dpr });
        const displayViewport = page.getViewport({ scale: cssScale });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        renderTask = page.render({
          canvas,
          viewport,
        });
        await renderTask.promise;
        if (cancelled) return;

        let extractedLinks: PdfLinkHotspot[] = [];
        if (!thumbnail) {
          const annotations = await page.getAnnotations({ intent: 'display' });
          if (cancelled) return;
          const dw = Math.max(1, displayViewport.width);
          const dh = Math.max(1, displayViewport.height);

          extractedLinks = (annotations as Array<Record<string, unknown>>)
            .filter((annot) => annot.subtype === 'Link' && Array.isArray(annot.rect))
            .map((annot, idx) => {
              const safeHref = sanitizePdfHref(annot.url ?? annot.unsafeUrl);
              if (!safeHref) return null;
              const rectCoords = annot.rect as number[];
              if (rectCoords.length < 4) return null;
              const p1 = displayViewport.convertToViewportPoint(rectCoords[0], rectCoords[1]);
              const p2 = displayViewport.convertToViewportPoint(rectCoords[2], rectCoords[3]);
              const x1 = Math.min(Number(p1[0]), Number(p2[0]));
              const x2 = Math.max(Number(p1[0]), Number(p2[0]));
              const y1 = Math.min(Number(p1[1]), Number(p2[1]));
              const y2 = Math.max(Number(p1[1]), Number(p2[1]));
              return {
                id: `${pageNumber}-${idx}`,
                href: safeHref,
                leftPct: (x1 / dw) * 100,
                topPct: (y1 / dh) * 100,
                widthPct: Math.max(1, ((x2 - x1) / dw) * 100),
                heightPct: Math.max(1, ((y2 - y1) / dh) * 100),
              };
            })
            .filter((item): item is PdfLinkHotspot => item !== null);
        }

        onLinksExtracted(pageNumber, aspectRatio, extractedLinks);
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, displayWidthPx, thumbnail, onLinksExtracted]);

  return (
    <canvas
      ref={canvasRef}
      className={thumbnail ? 'block w-full h-full object-contain object-top' : 'block w-full h-auto'}
    />
  );
}

export const LatexPdfViewer = memo(function LatexPdfViewer({
  pdfBase64,
  pdfUrl,
  zoom = 90,
  invertColors = false,
  thumbnail = false,
  maxPages,
  onPageCountChange,
  onError,
  className = '',
}: LatexPdfViewerProps) {
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(thumbnail ? 360 : 620);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pagesMeta, setPagesMeta] = useState<RenderedPageState[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const onErrorRef = useRef(onError);
  const onPageCountChangeRef = useRef(onPageCountChange);
  onErrorRef.current = onError;
  onPageCountChangeRef.current = onPageCountChange;

  useEffect(() => {
    if (!containerEl) return;
    const measure = () => {
      const nextWidth = Math.floor(containerEl.clientWidth);
      if (nextWidth > 0) setContainerWidth(nextWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [containerEl]);

  const decodedBytes = useMemo(() => {
    if (!pdfBase64) return null;
    try {
      return base64ToUint8Array(pdfBase64);
    } catch {
      return null;
    }
  }, [pdfBase64]);

  useEffect(() => {
    if (!decodedBytes && !pdfUrl) {
      setPdfDoc(null);
      setPagesMeta([]);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    const abortController = new AbortController();

    const loadPdf = async () => {
      setLoadError(null);
      setPdfDoc(null);
      setPagesMeta([]);
      try {
        if (decodedBytes) {
          activeTask = pdfjsLib.getDocument({ data: decodedBytes.slice() });
        } else if (pdfUrl) {
          let bytes = getCachedPdfBytes(pdfUrl);
          if (!bytes) {
            const buffer = thumbnail
              ? await withThumbnailFetchSlot(() => apiFetchArrayBuffer(pdfUrl, abortController.signal))
              : await apiFetchArrayBuffer(pdfUrl, abortController.signal);
            if (cancelled) return;
            bytes = new Uint8Array(buffer);
            storeCachedPdfBytes(pdfUrl, bytes);
          }
          activeTask = pdfjsLib.getDocument({ data: bytes.slice() });
        }
        if (!activeTask) return;
        const doc = await activeTask.promise;
        if (cancelled) {
          void activeTask.destroy();
          return;
        }
        setPdfDoc(doc);
        const total = doc.numPages;
        onPageCountChangeRef.current?.(total);
        const renderCount = maxPages ? Math.min(total, maxPages) : total;
        setPagesMeta(
          Array.from({ length: renderCount }, (_, idx) => ({
            pageNumber: idx + 1,
            aspectRatio: DEFAULT_A4_RATIO,
            links: [],
          })),
        );
      } catch (err) {
        if (cancelled || abortController.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Unable to render compiled PDF.';
        setPdfDoc(null);
        setPagesMeta([]);
        setLoadError(msg);
        onErrorRef.current?.(msg);
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      abortController.abort();
      void activeTask?.destroy();
    };
  }, [decodedBytes, pdfUrl, maxPages, thumbnail]);

  const handlePageRendered = useCallback(
    (pageNum: number, aspectRatio: number, links: PdfLinkHotspot[]) => {
      setPagesMeta((prev) =>
        prev.map((item) =>
          item.pageNumber === pageNum ? { ...item, aspectRatio, links } : item,
        ),
      );
    },
    [],
  );

  // Target crisp A4 CSS width (~794px at 96dpi) scaled by user zoom while fitting small panes cleanly
  const displayWidthPx = useMemo(() => {
    if (thumbnail) {
      return Math.max(360, containerWidth);
    }
    const fitWidth = Math.max(220, containerWidth - 8);
    const baseWidth = Math.min(794, fitWidth);
    return Math.max(200, Math.round(baseWidth * (zoom / 100)));
  }, [containerWidth, zoom, thumbnail]);

  if (loadError) {
    return (
      <div
        ref={setContainerEl}
        className={`w-full flex flex-col items-center justify-center p-6 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant ${className}`}
      >
        <span className="material-symbols-outlined text-[28px] opacity-60 mb-2" aria-hidden="true">
          picture_as_pdf
        </span>
        <p className="font-body text-body-sm">{loadError}</p>
      </div>
    );
  }

  if (!pdfDoc) {
    return (
      <div
        ref={setContainerEl}
        className={
          thumbnail
            ? `w-full h-full bg-white ${className}`
            : `w-full min-h-[360px] flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant ${className}`
        }
      >
        {!thumbnail ? (
          <div className="flex flex-col items-center gap-2 text-center p-6">
            <span className="material-symbols-outlined text-[32px] opacity-55" aria-hidden="true">
              picture_as_pdf
            </span>
            <span className="font-body text-body-sm">
              Press Compile (Ctrl+Enter) to generate TeX PDF preview
            </span>
          </div>
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-slate-50/90 animate-pulse p-4 text-center">
            <span className="material-symbols-outlined text-[24px] text-slate-400" aria-hidden="true">
              picture_as_pdf
            </span>
            <span className="font-label text-[10px] text-slate-500">Rendering preview...</span>
          </div>
        )}
      </div>
    );
  }

  if (thumbnail) {
    const first = pagesMeta[0];
    return (
      <div ref={setContainerEl} className={`relative w-full h-full overflow-hidden bg-white ${className}`}>
        {first ? (
          <PdfPageCanvas
            pdfDoc={pdfDoc}
            pageNumber={first.pageNumber}
            displayWidthPx={displayWidthPx}
            thumbnail
            onLinksExtracted={handlePageRendered}
          />
        ) : null}
      </div>
    );
  }

  const totalCount = pdfDoc.numPages;

  return (
    <div
      ref={setContainerEl}
      className={`w-full flex flex-col items-center gap-gutter-xl select-text ${className}`}
    >
      {pagesMeta.map((pageState) => (
        <div key={pageState.pageNumber} className="flex flex-col items-center gap-gutter-xs max-w-full">
          <div
            style={{
              width: `${displayWidthPx}px`,
              aspectRatio: `${1 / pageState.aspectRatio}`,
              ...(invertColors ? { filter: 'invert(0.92) hue-rotate(180deg)' } : undefined),
            }}
            className="relative max-w-full bg-white shadow-sheet rounded-[2px] overflow-hidden border border-black/5"
          >
            <PdfPageCanvas
              pdfDoc={pdfDoc}
              pageNumber={pageState.pageNumber}
              displayWidthPx={displayWidthPx}
              thumbnail={false}
              onLinksExtracted={handlePageRendered}
            />

            {pageState.links.length > 0 ? (
              <div className="pointer-events-none absolute inset-0 z-10">
                {pageState.links.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.href}
                    aria-label={link.href}
                    style={{
                      left: `${link.leftPct}%`,
                      top: `${link.topPct}%`,
                      width: `${link.widthPct}%`,
                      height: `${link.heightPct}%`,
                    }}
                    className="pointer-events-auto absolute block rounded-[2px] transition-colors hover:bg-emerald-500/15 hover:ring-1 hover:ring-emerald-600/45"
                  />
                ))}
              </div>
            ) : null}
          </div>

          <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Page {pageState.pageNumber} of {totalCount}
          </div>
        </div>
      ))}
    </div>
  );
});

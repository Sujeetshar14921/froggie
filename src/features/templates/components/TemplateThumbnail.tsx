import { memo, useCallback, useEffect, useState } from 'react';
import { buildApiUrl, getApiBaseUrl } from '@/shared/api/apiClient';
import type { ServerTemplateItem } from '@/features/studio/types/resume';
import { LatexPdfViewer } from '@/features/studio/components/LatexPdfViewer';

function isExplicitRemoteThumbnail(url: string | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed);
}

function useNearViewport() {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    node?.setAttribute('inert', '');
    if (!node || seen) return;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setSeen(true),
      { rootMargin: '250px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, seen]);

  return [setNode, seen] as const;
}

const MAX_PREVIEW_RETRIES = 2;

function isNetworkFetchError(message: string | null): boolean {
  if (!message) return false;
  return /^(?:failed to fetch|load failed|networkerror|the internet connection appears|err_connection)/i.test(
    message.trim(),
  );
}

export const TemplateThumbnail = memo(function TemplateThumbnail({
  tpl,
  refreshNonce = 0,
}: {
  tpl: ServerTemplateItem;
  refreshNonce?: number;
}) {
  const [ref, visible] = useNearViewport();
  const [remoteThumbFailed, setRemoteThumbFailed] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [waitingRetry, setWaitingRetry] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);

  useEffect(() => {
    setRemoteThumbFailed(false);
    setRetryAttempt(0);
    setWaitingRetry(false);
    setCompileError(null);
  }, [tpl.id, tpl.thumbnailUrl, tpl.updatedAt, refreshNonce]);

  useEffect(() => {
    if (!waitingRetry) return;
    const delayMs = 900 * (retryAttempt + 1);
    const timer = window.setTimeout(() => {
      setWaitingRetry(false);
      setRetryAttempt((n) => n + 1);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [waitingRetry, retryAttempt]);

  const handlePdfError = useCallback(
    (message?: string) => {
      if (retryAttempt < MAX_PREVIEW_RETRIES) {
        setWaitingRetry(true);
        return;
      }
      setCompileError(message || 'LaTeX PDF preview could not compile.');
    },
    [retryAttempt],
  );

  const remoteThumb =
    !remoteThumbFailed && isExplicitRemoteThumbnail(tpl.thumbnailUrl) ? tpl.thumbnailUrl : null;

  const versionTag = encodeURIComponent(tpl.updatedAt || tpl.entryFile || 'seed');
  const previewPdfUrl = buildApiUrl(
    `/api/templates/${encodeURIComponent(tpl.id)}/preview.pdf?v=${versionTag}${refreshNonce > 0 ? `&n=${refreshNonce}` : ''}${retryAttempt > 0 ? `&r=${retryAttempt}` : ''}`,
  );
  const isNetworkDown = isNetworkFetchError(compileError);

  const apiBase = getApiBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '');
  const isLocalBackend = /^https?:\/\/(?:localhost|127\.0\.0\.1)\b/i.test(apiBase);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none relative h-full w-full select-none overflow-hidden bg-white"
    >
      {visible ? (
        remoteThumb ? (
          <img
            src={remoteThumb}
            alt={tpl.name}
            loading="lazy"
            onError={() => setRemoteThumbFailed(true)}
            className="w-full h-full object-contain object-top bg-white"
          />
        ) : waitingRetry ? (
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-white p-4 text-center">
            <span
              className="material-symbols-outlined animate-spin text-[22px] text-emerald-600"
              aria-hidden="true"
            >
              progress_activity
            </span>
            <span className="font-label text-[10px] text-slate-500">
              Compiling real LaTeX PDF...
            </span>
          </div>
        ) : compileError ? (
          <div
            className={
              isNetworkDown
                ? 'h-full w-full flex flex-col items-center justify-center gap-1.5 bg-amber-50/70 p-4 text-center text-amber-800'
                : 'h-full w-full flex flex-col items-center justify-center gap-1.5 bg-rose-50/60 p-4 text-center text-rose-700'
            }
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              {isNetworkDown ? 'cloud_off' : 'error_outline'}
            </span>
            <span className="font-label text-[11px] font-semibold">
              {isNetworkDown ? 'Backend Server Unreachable' : 'LaTeX Compile Error'}
            </span>
            <span className="font-body text-[10px] line-clamp-3 opacity-90">
              {isNetworkDown
                ? isLocalBackend
                  ? `Start froggie-backend (${apiBase}) and click Refresh DB to load real PDF.`
                  : 'Preview server busy, restarting, or timed out — click Refresh DB to retry.'
                : compileError}
            </span>
          </div>
        ) : (
          <LatexPdfViewer
            thumbnail
            maxPages={1}
            pdfUrl={previewPdfUrl}
            onError={handlePdfError}
          />
        )
      ) : null}
    </div>
  );
});

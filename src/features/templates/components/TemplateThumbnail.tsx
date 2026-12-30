import { memo, useEffect, useState } from 'react';
import { buildApiUrl } from '@/shared/api/apiClient';
import type { ServerTemplateItem } from '@/features/studio/types/resume';
import { LatexPdfViewer } from '@/features/studio/components/LatexPdfViewer';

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

export const TemplateThumbnail = memo(function TemplateThumbnail({
  tpl,
}: {
  tpl: ServerTemplateItem;
}) {
  const [ref, visible] = useNearViewport();
  const [staticIdx, setStaticIdx] = useState(0);
  const [pdfFailed, setPdfFailed] = useState(false);

  useEffect(() => {
    setStaticIdx(0);
    setPdfFailed(false);
  }, [tpl.id, tpl.thumbnailUrl]);

  const staticCandidates = [
    ...(tpl.thumbnailUrl ? [tpl.thumbnailUrl] : []),
    `/template-thumbs/${encodeURIComponent(tpl.id)}.png`,
  ];
  const uniqueStatics = Array.from(new Set(staticCandidates));
  const currentStatic = staticIdx < uniqueStatics.length ? uniqueStatics[staticIdx] : null;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none relative h-full w-full select-none overflow-hidden bg-white"
    >
      {visible ? (
        currentStatic ? (
          <img
            src={currentStatic}
            alt={tpl.name}
            loading="lazy"
            onError={() => setStaticIdx((i) => i + 1)}
            className="w-full h-full object-cover object-top"
          />
        ) : !pdfFailed ? (
          <LatexPdfViewer
            thumbnail
            maxPages={1}
            pdfUrl={buildApiUrl(`/templates/${encodeURIComponent(tpl.id)}/preview.pdf`)}
            onError={() => setPdfFailed(true)}
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-3 text-center bg-slate-50 text-slate-600 gap-1.5">
            <span
              className="material-symbols-outlined text-[24px]"
              style={{ color: tpl.accentHex || '#059669' }}
            >
              description
            </span>
            <span className="font-label text-[11px] font-medium line-clamp-2">{tpl.name}</span>
          </div>
        )
      ) : null}
    </div>
  );
});

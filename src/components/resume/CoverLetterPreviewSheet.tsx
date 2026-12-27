import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { getTemplateMeta, getTemplateStyleFlags } from '../../constants/templates';
import type { ProjectFile, ResumeFormValues, TemplateId, TemplateMeta } from '../../types/resume';
import {
  buildProjectImageMap,
  resolveAvatarPhotoUrl,
  resolveProjectImageAssetUrl,
} from '../../utils/latexProject';
import { parseLatexInlineRuns, runsToPlainText, type LatexInlineRun } from '../../utils/latexRichText';
import {
  parseLatexToStructuredDoc,
  type LatexSectionBlockItem,
} from '../../utils/latexStructure';
import { A4_HEIGHT_PT, A4_WIDTH_PT } from '../../utils/resumeLayout';
import { useFontsReady, usePageScale } from './usePageScale';

const BLOCK_GAP = 10;

interface CoverLetterPreviewSheetProps {
  latexSource: string;
  data: ResumeFormValues;
  projectFiles?: ProjectFile[];
  template: TemplateId;
  templateMeta?: TemplateMeta;
  zoom?: number;
  onPageCountChange?: (count: number) => void;
  thumbnail?: boolean;
}

interface ParsedCoverLetter {
  senderName: string;
  senderRole: string;
  contactItems: string[];
  recipientLines: string[];
  salutation: string;
  paragraphs: string[];
  sections: Array<{ heading: string; lines: string[] }>;
  closing: string;
  signature: string;
  contactRuns: LatexInlineRun[][];
  blocks: Array<{ heading?: string; items: LatexSectionBlockItem[] }>;
}

function renderCoverInlineRuns(
  runs: LatexInlineRun[] | undefined,
  fallbackText: string | undefined,
  linkHex: string,
): ReactNode {
  if (!runs || runs.length === 0) return fallbackText ?? '';
  const nodes: ReactNode[] = [];
  let i = 0;
  while (i < runs.length) {
    const cur = runs[i];
    if (cur.href) {
      const targetHref = cur.href;
      const group: LatexInlineRun[] = [cur];
      let j = i + 1;
      while (j < runs.length && runs[j].href === targetHref) {
        group.push(runs[j]);
        j += 1;
      }
      nodes.push(
        <a
          key={`cl-a-${i}`}
          href={targetHref}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:opacity-75"
          style={{ color: cur.color ?? linkHex }}
        >
          {group.map((r, gi) => (
            <span
              key={gi}
              style={{
                fontWeight: r.bold ? 700 : undefined,
                fontStyle: r.italic ? 'italic' : undefined,
                fontFamily: r.mono ? 'ui-monospace, monospace' : undefined,
              }}
            >
              {r.text}
            </span>
          ))}
        </a>,
      );
      i = j;
    } else {
      const spanStyle: CSSProperties = {
        fontWeight: cur.bold ? 700 : undefined,
        fontStyle: cur.italic ? 'italic' : undefined,
        textDecorationLine: cur.underline ? 'underline' : undefined,
        fontFamily: cur.mono ? 'ui-monospace, monospace' : undefined,
        fontVariant: cur.smallCaps ? 'small-caps' : undefined,
        color: cur.color,
      };
      nodes.push(
        <span key={i} style={spanStyle}>
          {cur.text}
        </span>,
      );
      i += 1;
    }
  }
  return nodes;
}

export function parseCoverLetterSource(latexSource: string, data: ResumeFormValues): ParsedCoverLetter {
  const structured = parseLatexToStructuredDoc(latexSource);
  const headerLines = structured.headerLines;

  let senderName = data.personal.fullName?.trim() || 'Your Name';
  if (headerLines[0]?.text && headerLines[0].text !== 'Your Name') {
    senderName = headerLines[0].text;
  }

  let senderRole = data.personal.headline?.trim() || '';
  const contactRuns: LatexInlineRun[][] = [];

  for (let i = 1; i < headerLines.length; i += 1) {
    const hl = headerLines[i];
    const hasContactToken =
      hl.runs.some((r) => Boolean(r.href)) ||
      hl.text.includes('@') ||
      hl.text.includes('|') ||
      /\d{5,}/.test(hl.text);
    if (!senderRole && !hasContactToken && hl.text.length <= 80) {
      senderRole = hl.text;
    } else if (hl.runs.length > 0) {
      contactRuns.push(hl.runs);
    }
  }

  if (contactRuns.length === 0) {
    const fallbackItems: LatexInlineRun[] = [];
    const pushSep = () => {
      if (fallbackItems.length > 0) fallbackItems.push({ text: '  •  ' });
    };
    if (data.personal.email?.trim()) {
      fallbackItems.push({
        text: data.personal.email.trim(),
        href: `mailto:${data.personal.email.trim()}`,
      });
    }
    if (data.personal.phone?.trim()) {
      pushSep();
      fallbackItems.push({ text: data.personal.phone.trim() });
    }
    if (data.personal.location?.trim()) {
      pushSep();
      fallbackItems.push({ text: data.personal.location.trim() });
    }
    for (const l of data.links) {
      if (!l.url?.trim()) continue;
      pushSep();
      fallbackItems.push({
        text: l.label?.trim() || l.url.trim(),
        href: l.url.trim(),
      });
    }
    if (fallbackItems.length > 0) contactRuns.push(fallbackItems);
  }

  const allSections = structured.isTwoColumn
    ? [...structured.leftSections, ...structured.rightSections]
    : structured.singleSections;

  const recipientLines: string[] = [];
  let salutation = 'Dear Hiring Manager,';
  const paragraphs: string[] = [];
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let closing = 'Sincerely,';
  let signature = senderName;
  let seenSal = false;
  let seenClose = false;

  for (const sec of allSections) {
    const plainLines: string[] = [];
    for (const item of sec.items) {
      if (item.kind === 'bullets') {
        item.bullets.forEach((b) => plainLines.push(`• ${b}`));
      } else if (item.kind === 'key-value') {
        plainLines.push(`${item.label} ${item.value}`);
      } else if (item.kind === 'paragraph' && item.text.trim()) {
        const txt = item.text.trim();
        if (sec.heading) {
          plainLines.push(txt);
        } else if (
          !seenSal &&
          recipientLines.length < 3 &&
          /^(Hiring|Engineering|Product|Design|Decision|Cloud|Applied|Payments|Core|Executive|Team|[A-Z][a-z]+\s+\d{1,2},\s+\d{4})/.test(txt)
        ) {
          recipientLines.push(txt);
        } else if (/^(?:Dear\s+|Hello\s+|To\s+Whom)/i.test(txt)) {
          seenSal = true;
          salutation = txt;
        } else if (/^(?:Sincerely|Warm regards|Best regards|Kind regards|Respectfully),?$/i.test(txt)) {
          seenClose = true;
          closing = txt.endsWith(',') ? txt : `${txt},`;
        } else if (seenClose) {
          signature = txt;
        } else {
          paragraphs.push(txt);
        }
      }
    }
    if (sec.heading) {
      sections.push({ heading: sec.heading, lines: plainLines });
    }
  }

  const contactItems =
    contactRuns.length > 0
      ? contactRuns.flatMap((runs) => runsToPlainText(runs).split(/\s*[•|]\s*/)).filter(Boolean)
      : [data.personal.email, data.personal.phone, data.personal.location]
        .map((x) => x.trim())
        .filter(Boolean);

  return {
    senderName,
    senderRole,
    contactItems: contactItems.length > 0 ? contactItems : ['you@example.com', '+91-98765-43210'],
    recipientLines,
    salutation,
    paragraphs,
    sections,
    closing,
    signature,
    contactRuns,
    blocks: allSections.map((sec) => ({
      heading: sec.heading || undefined,
      items: sec.items,
    })),
  };
}

export const CoverLetterPreviewSheet = memo(function CoverLetterPreviewSheet({
  latexSource,
  data,
  projectFiles = [],
  template,
  templateMeta: propMeta,
  zoom = 95,
  onPageCountChange,
  thumbnail = false,
}: CoverLetterPreviewSheetProps) {
  const [containerRef, scale] = usePageScale(zoom, thumbnail);
  useFontsReady(); // re-renders, and so re-measures, once fonts load
  const measureRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<number[][]>([]);

  const imageMap = useMemo(() => buildProjectImageMap(projectFiles), [projectFiles]);
  const effectiveAvatarUrl = useMemo(
    () => resolveAvatarPhotoUrl(projectFiles, data.personal.photoUrl),
    [projectFiles, data.personal.photoUrl],
  );

  const meta = propMeta ?? getTemplateMeta(template);
  const {
    isMinimal,
    isDarkSidebar,
    isHeaderBanner,
    isPlum,
    isTwoColLayout,
    isEmeraldStripe,
  } = getTemplateStyleFlags(template, meta);

  const parsed = useMemo(
    () => parseCoverLetterSource(latexSource, data),
    [latexSource, data],
  );

  const scaledW = Math.round(A4_WIDTH_PT * scale);
  const scaledH = Math.round(A4_HEIGHT_PT * scale);
  const accent = meta.accentHex || '#171D16';
  const linkColor = accent !== '#171D16' ? accent : '#1D4ED8';
  const secondary = meta.secondaryHex || `${accent}14`;

  const fontFamily = isMinimal
    ? 'Inter, ui-sans-serif, system-ui, sans-serif'
    : 'Georgia, Cambria, "Times New Roman", serif';

  const renderAvatar = (onDark: boolean) => {
    if (!meta.supportsPhoto) return null;
    const shapeClass = isPlum ? 'rounded-xl' : 'rounded-full';
    if (effectiveAvatarUrl) {
      return (
        <img
          src={effectiveAvatarUrl}
          alt={parsed.senderName}
          className={`w-16 h-16 ${shapeClass} object-cover border-2 shrink-0`}
          style={{ borderColor: onDark ? '#FFFFFF' : accent }}
        />
      );
    }
    return (
      <div
        className={`w-16 h-16 ${shapeClass} border-2 flex items-center justify-center shrink-0`}
        style={{
          borderColor: onDark ? 'rgba(255,255,255,0.8)' : accent,
          backgroundColor: onDark ? 'rgba(255,255,255,0.14)' : secondary,
          color: onDark ? '#FFFFFF' : accent,
        }}
      >
        <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
          person
        </span>
      </div>
    );
  };

  const renderCoverItem = (item: LatexSectionBlockItem, idx: number): ReactNode => {
    switch (item.kind) {
      case 'pagebreak':
        return null;
      case 'spacer':
        return <div key={idx} style={{ height: `${item.heightPt}px` }} aria-hidden="true" />;
      case 'rule':
        return <hr key={idx} style={{ borderColor: `${accent}40` }} className="my-1" />;
      case 'subsection':
        return (
          <h4 key={idx} className="font-bold text-[10.5pt] mt-1" style={{ color: accent }}>
            {renderCoverInlineRuns(item.runs, item.title, linkColor)}
          </h4>
        );
      case 'table':
        return (
          <table key={idx} className="w-full border-collapse text-[10pt] my-1">
            <tbody>
              {item.rows.map((row, ri) => (
                <tr
                  key={ri}
                  style={{
                    borderTop: row.topRule ? '1px solid #CBD5E1' : undefined,
                    borderBottom: row.bottomRule ? '1px solid #CBD5E1' : undefined,
                  }}
                >
                  {row.cells.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`py-0.5 px-1 ${cell.align === 'center'
                          ? 'text-center'
                          : cell.align === 'right'
                            ? 'text-right'
                            : 'text-left'
                        }`}
                    >
                      {renderCoverInlineRuns(cell.runs, cell.text, linkColor)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      case 'bullets': {
        const Tag = item.numbered ? 'ol' : 'ul';
        return (
          <Tag key={idx} className={`${item.numbered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1 text-[10.3pt] text-slate-700`}>
            {item.bullets.map((b, bi) => (
              <li key={bi}>{renderCoverInlineRuns(item.bulletRuns?.[bi], b, linkColor)}</li>
            ))}
          </Tag>
        );
      }
      case 'key-value':
        return (
          <div key={idx} className="text-[10.3pt] text-slate-700">
            <strong>{renderCoverInlineRuns(item.labelRuns, item.label, linkColor)}</strong>{' '}
            {renderCoverInlineRuns(item.valueRuns, item.value, linkColor)}
          </div>
        );
      case 'heading2col':
        return (
          <div key={idx} className="flex justify-between gap-2 text-[10.3pt] font-semibold text-slate-800">
            <span>{renderCoverInlineRuns(item.leftRuns, item.leftText, linkColor)}</span>
            <span className="shrink-0 font-normal">
              {renderCoverInlineRuns(item.rightRuns, item.rightText, linkColor)}
            </span>
          </div>
        );
      case 'subheading4':
        return (
          <div key={idx} className="text-[10.3pt] text-slate-800">
            <div className="flex justify-between gap-2 font-semibold">
              <span>{renderCoverInlineRuns(item.topLeftRuns, item.topLeft, linkColor)}</span>
              <span className="shrink-0 font-normal">
                {renderCoverInlineRuns(item.topRightRuns, item.topRight, linkColor)}
              </span>
            </div>
          </div>
        );
      case 'columns':
        return (
          <div
            key={idx}
            className="grid gap-3 my-1"
            style={{ gridTemplateColumns: item.ratios.map((r) => `${Math.round(r * 100)}%`).join(' ') }}
          >
            {item.columns.map((col, ci) => (
              <div key={ci} className="space-y-1">
                {col.map((sub, si) => renderCoverItem(sub, si))}
              </div>
            ))}
          </div>
        );
      case 'image': {
        const resolvedSrc = resolveProjectImageAssetUrl(item.srcPath, imageMap, effectiveAvatarUrl);
        const justifyClass =
          item.align === 'center'
            ? 'justify-center'
            : item.align === 'right'
              ? 'justify-end'
              : 'justify-start';
        const widthPct = `${Math.round((item.widthFraction ?? 0.28) * 100)}%`;
        return (
          <div key={idx} className={`my-1.5 flex ${justifyClass}`}>
            {resolvedSrc ? (
              <img
                src={resolvedSrc}
                alt={item.srcPath}
                style={{ width: widthPct }}
                className="max-h-36 object-contain rounded-sm"
              />
            ) : (
              <div
                style={{ width: widthPct }}
                className="px-2 py-1.5 rounded border border-dashed border-slate-300 text-slate-500 text-center text-[9pt] italic"
              >
                Image asset: {item.srcPath}
              </div>
            )}
          </div>
        );
      }
      case 'paragraph': {
        const plain = item.text ?? '';
        if (!plain) return null;
        const isSalutation = /^(?:Dear\s|Hello\s|To\s+Whom)/i.test(plain);
        return (
          <p
            key={idx}
            className={`${item.align === 'center'
                ? 'text-center'
                : item.align === 'right'
                  ? 'text-right'
                  : 'text-left'
              } ${item.boxed ? 'px-3 py-2 rounded border border-slate-200 bg-slate-50' : ''}`}
            style={{
              fontWeight: item.bold || isSalutation ? 600 : 400,
              fontStyle: item.italic ? 'italic' : 'normal',
              color: isSalutation && accent !== '#171D16' ? accent : '#1E293B',
            }}
          >
            {renderCoverInlineRuns(item.runs, plain, linkColor)}
          </p>
        );
      }
    }
  };

  // Flat list of body units, so that page breaks can fall between them.
  const units: Array<{ node: ReactNode; breakBefore?: boolean }> = [];
  let pendingBreak = false;
  const addUnit = (node: ReactNode) => {
    units.push({ node, breakBefore: pendingBreak });
    pendingBreak = false;
  };
  parsed.blocks.forEach((sec, sIdx) => {
    if (sec.heading) {
      addUnit(
        <h3
          className="text-[10.5pt] font-bold uppercase tracking-wide border-b pb-1"
          style={{ color: accent, borderColor: `${accent}35` }}
        >
          {sec.heading}
        </h3>,
      );
    }
    sec.items.forEach((item, iIdx) => {
      if (item.kind === 'pagebreak') pendingBreak = true;
      else addUnit(renderCoverItem(item, sIdx * 1000 + iIdx));
    });
  });
  if (units.length === 0) {
    addUnit(renderCoverInlineRuns(parseLatexInlineRuns(latexSource), latexSource, linkColor));
  }

  const bodyClass = 'flex flex-col text-[10.6pt] leading-[1.55] text-slate-800';
  const padX = isTwoColLayout ? 40 : 44;
  const padY = isTwoColLayout ? 40 : 32;
  const bodyWidth = (isTwoColLayout ? (A4_WIDTH_PT * 8) / 12 : A4_WIDTH_PT) - padX * 2;

  useLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;
    const headerH = isTwoColLayout ? 0 : (headerRef.current?.offsetHeight ?? 0);
    const next: number[][] = [[]];
    let used = 0;
    Array.from(root.children).forEach((el, i) => {
      const height = (el as HTMLElement).offsetHeight;
      const limit = A4_HEIGHT_PT - padY * 2 - (next.length === 1 ? headerH : 0);
      const current = next[next.length - 1];
      if (current.length > 0 && (units[i]?.breakBefore || used + height > limit)) {
        next.push([i]);
        used = height + BLOCK_GAP;
      } else {
        current.push(i);
        used += height + BLOCK_GAP;
      }
    });
    setPages((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });

  const pageList = pages.length > 0 ? pages : [units.map((_, i) => i)];
  const pageCount = pageList.length;

  useEffect(() => {
    onPageCountChange?.(pageCount);
  }, [pageCount, onPageCountChange]);

  const renderBody = (indexes: number[]) => (
    <div className={bodyClass} style={{ gap: BLOCK_GAP }}>
      {indexes.map((i) => (units[i] ? <div key={i}>{units[i].node}</div> : null))}
    </div>
  );

  const renderPage = (indexes: number[], pageIndex: number) => (
    <div
      key={pageIndex}
      className="relative shrink-0 rounded-sm shadow-lg ring-1 ring-black/10 bg-white overflow-hidden"
      style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
    >
      <div
        style={{
          width: `${A4_WIDTH_PT}px`,
          height: `${A4_HEIGHT_PT}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontFamily,
        }}
        className="bg-white text-slate-900 flex flex-col"
      >
        {isTwoColLayout ? (
          <div className="grid grid-cols-12 h-full">
            <aside
              className="col-span-4 p-8 flex flex-col gap-6"
              style={{
                backgroundColor: isDarkSidebar ? accent : secondary,
                color: isDarkSidebar ? '#FFFFFF' : '#0F172A',
                borderRight: !isDarkSidebar ? `1px solid ${accent}25` : undefined,
              }}
            >
              {pageIndex === 0 ? (
                <>
                  {meta.supportsPhoto ? (
                    <div className="flex justify-center pt-2">{renderAvatar(isDarkSidebar)}</div>
                  ) : null}
                  <div>
                    <h1 className="text-[16pt] font-bold leading-tight">{parsed.senderName}</h1>
                    {parsed.senderRole ? (
                      <p
                        className="mt-1 text-[9.5pt]"
                        style={{ color: isDarkSidebar ? 'rgba(255,255,255,0.85)' : accent }}
                      >
                        {parsed.senderRole}
                      </p>
                    ) : null}
                  </div>
                  <div
                    className="border-t pt-4 space-y-2 text-[9pt]"
                    style={{ borderColor: isDarkSidebar ? 'rgba(255,255,255,0.2)' : `${accent}25` }}
                  >
                    <div className="text-[8pt] font-bold uppercase tracking-wider opacity-75">
                      Contact
                    </div>
                    {parsed.contactRuns.map((runs, idx) => (
                      <div key={idx} className="break-all opacity-95">
                        {renderCoverInlineRuns(runs, '', isDarkSidebar ? '#FFFFFF' : linkColor)}
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </aside>
            <main className="col-span-8 p-10 overflow-hidden">{renderBody(indexes)}</main>
          </div>
        ) : (
          <div className="flex flex-col h-full">
            {pageIndex === 0 ? (
              <div ref={headerRef} className="shrink-0">
                {isEmeraldStripe ? (
                  <div className="h-2.5 w-full shrink-0" style={{ backgroundColor: accent }} />
                ) : null}

                {isHeaderBanner ? (
                  <header
                    className="px-11 py-8 text-white flex items-center justify-between gap-6"
                    style={{ backgroundColor: accent }}
                  >
                    <div className="min-w-0">
                      <h1 className="text-[20pt] font-bold leading-tight">{parsed.senderName}</h1>
                      {parsed.senderRole ? (
                        <p className="text-[10.5pt] text-white/85 mt-1">{parsed.senderRole}</p>
                      ) : null}
                      {parsed.contactRuns.map((runs, idx) => (
                        <p key={idx} className="text-[9pt] text-white/90 mt-1.5">
                          {renderCoverInlineRuns(runs, '', '#FFFFFF')}
                        </p>
                      ))}
                    </div>
                    {renderAvatar(true)}
                  </header>
                ) : (
                  <header
                    className="px-11 pt-9 pb-5 border-b flex items-center justify-between gap-6"
                    style={{
                      backgroundColor: isPlum ? secondary : undefined,
                      borderColor: accent !== '#171D16' ? `${accent}45` : '#CBD5E1',
                    }}
                  >
                    <div className="min-w-0">
                      <h1
                        className="text-[20pt] font-bold leading-tight"
                        style={{ color: accent }}
                      >
                        {parsed.senderName}
                      </h1>
                      {parsed.senderRole ? (
                        <p className="text-[10.5pt] text-slate-600 mt-0.5">{parsed.senderRole}</p>
                      ) : null}
                      {parsed.contactRuns.map((runs, idx) => (
                        <p key={idx} className="text-[9pt] text-slate-600 mt-1.5">
                          {renderCoverInlineRuns(runs, '', linkColor)}
                        </p>
                      ))}
                    </div>
                    {renderAvatar(false)}
                  </header>
                )}

              </div>
            ) : null}

            <main className="flex-1 px-11 py-8 overflow-hidden">{renderBody(indexes)}</main>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center gap-5">
      <div
        ref={measureRef}
        aria-hidden="true"
        className={`fixed top-0 opacity-0 pointer-events-none ${bodyClass}`}
        style={{ left: -99999, width: bodyWidth, fontFamily }}
      >
        {units.map((unit, i) => (
          <div key={i}>{unit.node}</div>
        ))}
      </div>
      {(thumbnail ? pageList.slice(0, 1) : pageList).map(renderPage)}
    </div>
  );
});
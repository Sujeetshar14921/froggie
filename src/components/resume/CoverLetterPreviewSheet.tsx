import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { getTemplateMeta, getTemplateStyleFlags } from '../../constants/templates';
import type { ResumeFormValues, TemplateId, TemplateMeta } from '../../types/resume';
import { A4_HEIGHT_PT, A4_WIDTH_PT } from '../../utils/resumeLayout';

interface CoverLetterPreviewSheetProps {
  latexSource: string;
  data: ResumeFormValues;
  template: TemplateId;
  templateMeta?: TemplateMeta;
  zoom?: number;
  onPageCountChange?: (count: number) => void;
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
}

function cleanTexFragment(raw: string): string {
  return raw
    .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, '$1')
    .replace(/\\(?:textbf|textit|emph|textsc|large|Large|LARGE|small|footnotesize)\{([^}]*)\}/g, '$1')
    .replace(/\\textbar\{\}/g, ' | ')
    .replace(/\$\|\$/g, ' | ')
    .replace(/---/g, ' — ')
    .replace(/--/g, ' – ')
    .replace(/\\([&%$#_{}])/g, '$1')
    .replace(/\\\\/g, '')
    .replace(/\\hrule/g, '')
    .replace(/\\[a-zA-Z]+(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCoverLetterSource(latexSource: string, data: ResumeFormValues): ParsedCoverLetter {
  const normalized = latexSource.replace(/\r\n?/g, '\n');
  const docBodyMatch = normalized.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  const body = docBodyMatch ? docBodyMatch[1] : normalized;

  const withoutHeader = body
    .replace(/\\begin\{(?:flushleft|center|minipage)\}(?:\[[^\]]*\])?(?:\{[^}]*\})?[\s\S]*?\\end\{(?:flushleft|center|minipage)\}/g, '\n')
    .replace(/\\hrule/g, '\n');

  const senderMatch = body.match(/\\(?:LARGE|Large|huge|textbf)\{([^}]+)\}/);
  const parsedSender = senderMatch ? cleanTexFragment(senderMatch[1]) : '';
  const senderName =
    parsedSender && parsedSender !== 'Your Name'
      ? parsedSender
      : data.personal.fullName?.trim() || parsedSender || 'Your Name';

  const senderRole = data.personal.headline?.trim() || '';
  const contactItems = [
    data.personal.email,
    data.personal.phone,
    data.personal.location,
  ]
    .map((x) => x.trim())
    .filter(Boolean);

  const lines = withoutHeader.split('\n');
  const recipientLines: string[] = [];
  let salutation = 'Dear Hiring Manager,';
  const paragraphs: string[] = [];
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let closing = 'Sincerely,';
  let signature = senderName;

  let currentSection: { heading: string; lines: string[] } | null = null;
  let currentPara: string[] = [];
  let seenSalutation = false;
  let seenClosing = false;

  const flushParagraph = () => {
    if (currentPara.length === 0) return;
    const joined = cleanTexFragment(currentPara.join(' '));
    currentPara = [];
    if (!joined) return;
    if (currentSection) {
      currentSection.lines.push(joined);
    } else if (!seenSalutation && recipientLines.length < 3 && /^(Hiring|Engineering|Product|Design|Decision|Cloud|Applied|Payments|Core|Executive|Team|[A-Z][a-z]+\s+\d{1,2},\s+\d{4})/.test(joined)) {
      recipientLines.push(joined);
    } else if (/^(?:Dear\s+[^,\n]{2,64}|Hello\s+[^,\n]{2,64}|To\s+Whom\s+It\s+May\s+Concern)/i.test(joined)) {
      seenSalutation = true;
      salutation = joined;
    } else if (/^(?:Sincerely|Warm regards|Best regards|Kind regards|Respectfully),?$/i.test(joined)) {
      seenClosing = true;
      closing = joined.endsWith(',') ? joined : `${joined},`;
    } else if (seenClosing) {
      signature = joined;
    } else {
      paragraphs.push(joined);
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('%')) {
      flushParagraph();
      continue;
    }
    if (/^\\begin\{(?:itemize|enumerate)\}|^\\end\{(?:itemize|enumerate)\}/.test(trimmed)) {
      flushParagraph();
      continue;
    }
    const secMatch = trimmed.match(/\\(?:section\*?|subsection\*?)\{([^}]*)\}/);
    if (secMatch) {
      flushParagraph();
      currentSection = { heading: cleanTexFragment(secMatch[1]), lines: [] };
      sections.push(currentSection);
      continue;
    }
    if (trimmed.startsWith('\\item')) {
      flushParagraph();
      const itemText = cleanTexFragment(trimmed.replace(/^\\item\s*/, ''));
      if (itemText) {
        if (currentSection) currentSection.lines.push(`• ${itemText}`);
        else paragraphs.push(`• ${itemText}`);
      }
      continue;
    }
    if (/^(?:Dear\s+|Hello\s+|To\s+Whom)/i.test(trimmed)) {
      flushParagraph();
      seenSalutation = true;
      salutation = cleanTexFragment(trimmed);
      continue;
    }
    if (/^(?:Sincerely|Warm regards|Best regards|Kind regards|Respectfully),/i.test(trimmed)) {
      flushParagraph();
      seenClosing = true;
      closing = cleanTexFragment(trimmed);
      continue;
    }
    currentPara.push(trimmed);
    if (trimmed.endsWith('\\\\')) {
      flushParagraph();
    }
  }
  flushParagraph();

  return {
    senderName,
    senderRole,
    contactItems:
      contactItems.length > 0
        ? contactItems
        : ['you@example.com', '+91-98765-43210'],
    recipientLines,
    salutation,
    paragraphs,
    sections,
    closing,
    signature,
  };
}

export const CoverLetterPreviewSheet = memo(function CoverLetterPreviewSheet({
  latexSource,
  data,
  template,
  templateMeta: propMeta,
  zoom = 95,
  onPageCountChange,
}: CoverLetterPreviewSheetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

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

  useEffect(() => {
    onPageCountChange?.(1);
  }, [onPageCountChange]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const updateWidth = () => setContainerWidth(node.clientWidth);
    updateWidth();
    const obs = new ResizeObserver(updateWidth);
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  const scale = useMemo(() => {
    const desired = zoom / 100;
    if (containerWidth <= 40) return desired;
    const maxFit = (containerWidth - 16) / A4_WIDTH_PT;
    return Math.min(desired, maxFit);
  }, [zoom, containerWidth]);

  const scaledW = Math.round(A4_WIDTH_PT * scale);
  const scaledH = Math.round(A4_HEIGHT_PT * scale);
  const accent = meta.accentHex || '#171D16';
  const secondary = meta.secondaryHex || `${accent}14`;

  const renderAvatar = (onDark: boolean) => {
    if (!meta.supportsPhoto) return null;
    const shapeClass = isPlum ? 'rounded-xl' : 'rounded-full';
    if (data.personal.photoUrl) {
      return (
        <img
          src={data.personal.photoUrl}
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

  const renderBodyContent = () => (
    <div className="flex flex-col gap-3.5 text-[11pt] leading-[1.58] text-slate-800">
      {parsed.recipientLines.length > 0 ? (
        <div className="text-[9.8pt] text-slate-500 leading-snug border-b border-slate-100 pb-3">
          {parsed.recipientLines.map((line, i) => (
            <div key={i} className={i === 0 ? 'font-semibold text-slate-700' : ''}>
              {line}
            </div>
          ))}
        </div>
      ) : null}

      <p className="font-semibold text-slate-900" style={{ color: accent !== '#171D16' ? accent : undefined }}>
        {parsed.salutation}
      </p>

      {parsed.paragraphs.map((p, idx) => (
        <p key={idx} className="text-slate-700">
          {p}
        </p>
      ))}

      {parsed.sections.map((sec, sIdx) => (
        <div key={`${sec.heading}:${sIdx}`} className="pt-1">
          <h3
            className="text-[10.5pt] font-bold uppercase tracking-wide border-b pb-1 mb-2"
            style={{ color: accent, borderColor: `${accent}35` }}
          >
            {sec.heading}
          </h3>
          <div className="space-y-1.5 text-[10.3pt] text-slate-700">
            {sec.lines.map((l, lIdx) => (
              <p key={lIdx}>{l}</p>
            ))}
          </div>
        </div>
      ))}

      <div className="pt-4">
        <p className="text-slate-700">{parsed.closing}</p>
        <p className="mt-3 font-bold text-slate-900 text-[11.5pt]" style={{ color: accent }}>
          {parsed.signature}
        </p>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center">
      <div
        className="relative rounded-sm shadow-lg ring-1 ring-black/10 bg-white overflow-hidden"
        style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
      >
        <div
          style={{
            width: `${A4_WIDTH_PT}px`,
            height: `${A4_HEIGHT_PT}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            fontFamily: isMinimal
              ? 'Inter, ui-sans-serif, system-ui, sans-serif'
              : 'Georgia, Cambria, "Times New Roman", serif',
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
                <div className="border-t pt-4 space-y-2 text-[9pt]" style={{ borderColor: isDarkSidebar ? 'rgba(255,255,255,0.2)' : `${accent}25` }}>
                  <div className="text-[8pt] font-bold uppercase tracking-wider opacity-75">
                    Contact
                  </div>
                  {parsed.contactItems.map((c, idx) => (
                    <div key={idx} className="break-all opacity-90">
                      {c}
                    </div>
                  ))}
                </div>
              </aside>
              <main className="col-span-8 p-10">{renderBodyContent()}</main>
            </div>
          ) : (
            <div className="flex flex-col h-full">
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
                    <p className="text-[9pt] text-white/80 mt-2">
                      {parsed.contactItems.join('  •  ')}
                    </p>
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
                    <p className="text-[9pt] text-slate-500 mt-2">
                      {parsed.contactItems.join('  •  ')}
                    </p>
                  </div>
                  {renderAvatar(false)}
                </header>
              )}

              <main className="flex-1 px-11 py-8">{renderBodyContent()}</main>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { getTemplateMeta, getTemplateStyleFlags } from '../../constants/templates';
import type {
  BuiltinSectionId,
  ResumeFormValues,
  SectionId,
  TemplateId,
  TemplateMeta,
} from '../../types/resume';
import { cn } from '../../utils/cn';
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  buildDocumentBlocks,
  getA4PageMetrics,
  paginateBlocksByHeights,
  type ResumeLayoutBlock,
} from '../../utils/resumeLayout';
import { getSectionDisplayLabel } from '../../utils/sectionStatus';

interface A4PreviewSheetProps {
  data: ResumeFormValues;
  sectionOrder: SectionId[];
  sectionLabels?: Partial<Record<BuiltinSectionId, string>>;
  template: TemplateId;
  templateMeta?: TemplateMeta;
  zoom?: number;
  onPageCountChange?: (count: number) => void;
}

function AvatarBadge({
  photoUrl,
  fullName,
  shape = 'circle',
  borderHex,
  secondaryHex,
  darkBg = false,
}: {
  photoUrl?: string;
  fullName: string;
  shape?: 'circle' | 'rounded';
  borderHex: string;
  secondaryHex?: string;
  darkBg?: boolean;
}) {
  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-xl';

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={fullName}
        className={cn('w-16 h-16 object-cover shrink-0 border-2', shapeClass)}
        style={{ borderColor: darkBg ? '#FFFFFF' : borderHex }}
      />
    );
  }

  return (
    <div
      className={cn('w-16 h-16 shrink-0 flex items-center justify-center border-2', shapeClass)}
      style={{
        borderColor: darkBg ? 'rgba(255,255,255,0.85)' : borderHex,
        backgroundColor: darkBg ? 'rgba(255,255,255,0.16)' : secondaryHex || `${borderHex}14`,
        color: darkBg ? '#FFFFFF' : borderHex,
      }}
    >
      <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
        person
      </span>
    </div>
  );
}

interface PaginationState {
  signature: string;
  singlePages: ResumeLayoutBlock[][];
  leftPages: ResumeLayoutBlock[][];
  rightPages: ResumeLayoutBlock[][];
}

function buildPageSignature(
  single: ResumeLayoutBlock[][],
  left: ResumeLayoutBlock[][],
  right: ResumeLayoutBlock[][],
): string {
  const ser = (pages: ResumeLayoutBlock[][]) =>
    pages.map((p) => p.map((b) => b.key).join(',')).join('|');
  return `${ser(single)}::${ser(left)}::${ser(right)}`;
}

export const A4PreviewSheet = memo(function A4PreviewSheet({
  data,
  sectionOrder,
  sectionLabels = {},
  template,
  templateMeta: propMeta,
  zoom = 95,
  onPageCountChange,
}: A4PreviewSheetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const meta = propMeta ?? getTemplateMeta(template);
  const metrics = useMemo(() => getA4PageMetrics(template), [template]);
  const accent = meta.accentHex || '#171D16';
  const secondary = meta.secondaryHex || `${accent}14`;

  const {
    personal,
    links,
    summary,
    education,
    experience,
    projects,
    skills,
    certifications,
    achievements,
    custom,
  } = data;

  const docContext = useMemo(() => ({ sectionLabels, data }), [sectionLabels, data]);

  const {
    isCompact,
    isMinimal,
    isSerif,
    isDarkSidebar,
    isHeaderBanner,
    isPlum,
    isSlatePhoto,
    isEmeraldStripe,
  } = getTemplateStyleFlags(template, meta);

  const isFullBleedSingleHeader = isHeaderBanner || isPlum || isSlatePhoto || isEmeraldStripe;
  const pageFontFamily = isSerif
    ? 'Georgia, Cambria, "Times New Roman", serif'
    : 'Inter, ui-sans-serif, system-ui, sans-serif';

  const linkText = links.map((l) => l.label).filter(Boolean).join('  •  ');
  const contactJoined = [personal.email, personal.phone, personal.location, linkText]
    .filter(Boolean)
    .join('  •  ');

  const { isTwoCol, singleBlocks, leftBlocks, rightBlocks } = useMemo(
    () => buildDocumentBlocks({ template, sectionOrder, data }),
    [template, sectionOrder, data],
  );

  const singleBodyBlocks = useMemo(
    () => (isFullBleedSingleHeader ? singleBlocks.filter((b) => b.kind !== 'header') : singleBlocks),
    [isFullBleedSingleHeader, singleBlocks],
  );

  const [pagination, setPagination] = useState<PaginationState>(() => ({
    signature: '',
    singlePages: [singleBodyBlocks],
    leftPages: [leftBlocks],
    rightPages: [rightBlocks],
  }));

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const updateWidth = () => {
      setContainerWidth(node.clientWidth);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const twoColLeftMeasureWidth = Math.max(120, metrics.leftColWidth - 40);
  const twoColRightMeasureWidth = Math.max(240, metrics.rightColWidth - 48);
  const twoColInnerHeight = A4_HEIGHT_PT - 48;

  useLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;

    const heights: Record<string, number> = {};
    const nodes = root.querySelectorAll<HTMLElement>('[data-measure-key]');
    nodes.forEach((el) => {
      const key = el.dataset.measureKey;
      if (!key) return;
      const styles = window.getComputedStyle(el);
      const marginBottom = parseFloat(styles.marginBottom || '0') || 0;
      const marginTop = parseFloat(styles.marginTop || '0') || 0;
      heights[key] = Math.ceil(el.getBoundingClientRect().height + marginBottom + marginTop);
    });

    const headerMeasure = root.querySelector<HTMLElement>('[data-measure-full-header]');
    const fullHeaderH = headerMeasure
      ? Math.ceil(headerMeasure.getBoundingClientRect().height)
      : 0;

    const firstSingleMaxH = isFullBleedSingleHeader
      ? Math.max(180, A4_HEIGHT_PT - fullHeaderH - 18 - metrics.margin)
      : metrics.innerHeight;

    const singlePages = isTwoCol
      ? [[]]
      : paginateBlocksByHeights(
          singleBodyBlocks,
          heights,
          metrics.innerHeight,
          18,
          firstSingleMaxH,
        );
    const leftPages = isTwoCol
      ? paginateBlocksByHeights(leftBlocks, heights, twoColInnerHeight)
      : [[]];
    const rightPages = isTwoCol
      ? paginateBlocksByHeights(rightBlocks, heights, twoColInnerHeight)
      : [[]];

    const signature = buildPageSignature(singlePages, leftPages, rightPages);
    setPagination((prev) =>
      prev.signature === signature
        ? prev
        : { signature, singlePages, leftPages, rightPages },
    );
  }, [
    isTwoCol,
    isFullBleedSingleHeader,
    singleBodyBlocks,
    leftBlocks,
    rightBlocks,
    metrics.innerHeight,
    metrics.margin,
    twoColInnerHeight,
    template,
    data,
    sectionOrder,
    sectionLabels,
  ]);

  const pageCount = isTwoCol
    ? Math.max(1, pagination.leftPages.length, pagination.rightPages.length)
    : Math.max(1, pagination.singlePages.length);

  useEffect(() => {
    onPageCountChange?.(pageCount);
  }, [pageCount, onPageCountChange]);

  const effectiveScale = useMemo(() => {
    if (containerWidth <= 0) return zoom / 100;
    const fitScale = Math.max(0.32, (containerWidth - 12) / A4_WIDTH_PT);
    if (containerWidth < 500) {
      return Math.min(fitScale, zoom / 100);
    }
    return Math.min(1, fitScale) * (zoom / 100);
  }, [containerWidth, zoom]);

  const renderSectionHeading = (
    secId: SectionId,
    options?: { headingHex?: string; onDark?: boolean; continued?: boolean },
  ) => {
    const title = getSectionDisplayLabel(secId, docContext);
    const headingColor = options?.onDark ? '#FFFFFF' : options?.headingHex ?? accent;
    const borderColor = options?.onDark ? 'rgba(255,255,255,0.32)' : `${headingColor}45`;

    return (
      <h2
        className={cn(
          'font-bold uppercase tracking-wider pb-[3px] mb-[5px]',
          template === 'finance-consulting' ? 'border-b-2' : 'border-b',
          isCompact ? 'text-[9.5px]' : 'text-[10.5px]',
        )}
        style={{ color: headingColor, borderColor }}
      >
        {title}
        {options?.continued ? (
          <span className="ml-1.5 text-[8px] font-medium lowercase opacity-75">(cont.)</span>
        ) : null}
      </h2>
    );
  };

  const renderFullBleedSingleHeader = () => {
    if (isHeaderBanner) {
      return (
        <header
          className="px-9 py-5 text-white flex items-center justify-between gap-4 shrink-0"
          style={{ backgroundColor: accent }}
        >
          <div className="min-w-0">
            <h1 className="text-[19.5px] font-bold tracking-tight leading-tight">
              {personal.fullName || 'Your Name'}
            </h1>
            {personal.headline ? (
              <p className="text-[10px] text-white/90 mt-1">{personal.headline}</p>
            ) : null}
            <p className="text-[8.8px] text-white/85 mt-1.5 break-words">{contactJoined}</p>
          </div>
          {meta.supportsPhoto ? (
            <AvatarBadge
              photoUrl={personal.photoUrl}
              fullName={personal.fullName}
              borderHex="#FFFFFF"
              darkBg
            />
          ) : null}
        </header>
      );
    }

    if (isPlum || isSlatePhoto) {
      return (
        <header
          className="px-9 py-5 border-b flex items-center justify-between gap-4 shrink-0"
          style={{
            backgroundColor: secondary,
            borderColor: `${accent}40`,
            borderLeft: isPlum ? `5px solid ${accent}` : undefined,
          }}
        >
          <div className="min-w-0">
            <h1
              className="text-[19.5px] font-bold tracking-tight leading-tight"
              style={{ color: accent }}
            >
              {personal.fullName || 'Your Name'}
            </h1>
            {personal.headline ? (
              <p className="text-[10px] text-slate-600 mt-1">{personal.headline}</p>
            ) : null}
            <p className="text-[8.8px] text-slate-500 mt-1.5 break-words">{contactJoined}</p>
          </div>
          {meta.supportsPhoto ? (
            <AvatarBadge
              photoUrl={personal.photoUrl}
              fullName={personal.fullName}
              shape={isPlum ? 'rounded' : 'circle'}
              borderHex={accent}
              secondaryHex="#FFFFFF"
            />
          ) : null}
        </header>
      );
    }

    // Colored top stripe (emerald-header, crimson-engineering, amber-gold-executive, violet-ai-research)
    return (
      <div className="w-full shrink-0">
        <div className="h-[9px] w-full" style={{ backgroundColor: accent }} />
        <header
          className="px-9 pt-4 pb-3.5 border-b"
          style={{
            backgroundColor: secondary,
            borderColor: `${accent}35`,
          }}
        >
          <h1
            className="text-[19.5px] font-bold tracking-tight leading-tight"
            style={{ color: accent }}
          >
            {personal.fullName || 'Your Name'}
          </h1>
          {personal.headline ? (
            <p className="text-[10px] text-slate-700 mt-0.5">{personal.headline}</p>
          ) : null}
          <p className="text-[8.8px] text-slate-600 mt-1 break-words">{contactJoined}</p>
        </header>
      </div>
    );
  };

  const renderStandardSingleHeader = () => {
    const hasTintedSurface = template === 'minimal' || template === 'fresher-clean';
    return (
      <header
        className={cn(
          'pb-2.5 mb-3',
          template === 'finance-consulting' ? 'border-b-2' : 'border-b',
          isCompact ? 'pb-1.5 mb-2' : 'pb-2.5 mb-3',
          isMinimal || template === 'fresher-clean' ? 'text-left' : 'text-center',
          hasTintedSurface && 'p-3 rounded-[4px]',
        )}
        style={{
          borderColor: template === 'finance-consulting' ? accent : `${accent}45`,
          backgroundColor: hasTintedSurface ? secondary : undefined,
        }}
      >
        <h1
          className={cn(
            'font-bold tracking-tight leading-tight',
            isCompact ? 'text-[16px]' : 'text-[19px]',
          )}
          style={{ color: accent }}
        >
          {personal.fullName || 'Your Name'}
        </h1>
        {personal.headline ? (
          <p className="text-[9.8px] text-slate-600 mt-0.5">{personal.headline}</p>
        ) : null}
        <p className="text-[8.8px] text-slate-500 mt-1 break-words">{contactJoined}</p>
      </header>
    );
  };

  const renderBlock = (
    block: ResumeLayoutBlock,
    blockIndexOnPage: number,
    options?: { headingHex?: string; onDark?: boolean },
  ) => {
    const bodyTextSize = isCompact ? 'text-[9px]' : 'text-[9.5px]';
    const smallTextSize = isCompact ? 'text-[8.5px]' : 'text-[9px]';
    const mutedClass = options?.onDark ? 'text-white/85' : 'text-slate-600';

    if (block.kind === 'header') {
      return (
        <div key={block.key} data-measure-key={block.key}>
          {renderStandardSingleHeader()}
        </div>
      );
    }

    if (block.kind === 'sidebar-header') {
      return (
        <div key={block.key} data-measure-key={block.key} className="mb-4">
          {meta.supportsPhoto ? (
            <div className="flex justify-center mb-3.5 pt-1">
              <AvatarBadge
                photoUrl={personal.photoUrl}
                fullName={personal.fullName}
                borderHex={accent}
                secondaryHex="#FFFFFF"
                darkBg={isDarkSidebar}
              />
            </div>
          ) : null}
          <div className="text-[8.5px] leading-[1.45] flex flex-col gap-1 break-words">
            <h2
              className="text-[9.5px] font-bold uppercase tracking-wider border-b pb-1 mb-1"
              style={{
                borderColor: isDarkSidebar ? 'rgba(255,255,255,0.32)' : `${accent}40`,
                color: isDarkSidebar ? '#FFFFFF' : accent,
              }}
            >
              Contact
            </h2>
            {personal.email ? <span className={mutedClass}>{personal.email}</span> : null}
            {personal.phone ? <span className={mutedClass}>{personal.phone}</span> : null}
            {personal.location ? <span className={mutedClass}>{personal.location}</span> : null}
            {links.map((l, idx) => (
              <span key={idx} className={mutedClass}>
                {l.label}
              </span>
            ))}
          </div>
        </div>
      );
    }

    if (block.kind === 'main-header') {
      return (
        <div key={block.key} data-measure-key={block.key}>
          <header className="mb-3.5 pb-2.5 border-b-2" style={{ borderColor: `${accent}45` }}>
            <h1
              className="text-[19.5px] font-bold tracking-tight leading-tight"
              style={{ color: accent }}
            >
              {personal.fullName || 'Your Name'}
            </h1>
            {personal.headline ? (
              <p className="text-[10px] text-slate-600 mt-0.5">{personal.headline}</p>
            ) : null}
          </header>
        </div>
      );
    }

    if (block.kind === 'section-full') {
      if (block.secId === 'summary') {
        return (
          <div key={block.key} data-measure-key={block.key} className="mb-3">
            {renderSectionHeading('summary', options)}
            <p className={cn(bodyTextSize, 'leading-[1.42]', options?.onDark ? 'text-white/95' : 'text-slate-700')}>
              {summary}
            </p>
          </div>
        );
      }

      if (block.secId === 'skills') {
        return (
          <div key={block.key} data-measure-key={block.key} className="mb-3">
            {renderSectionHeading('skills', options)}
            <div className={cn(smallTextSize, 'leading-[1.42] space-y-0.5', mutedClass)}>
              {skills.languages ? (
                <div>
                  <strong className={options?.onDark ? 'text-white' : 'text-slate-900'}>
                    Languages:
                  </strong>{' '}
                  {skills.languages}
                </div>
              ) : null}
              {skills.frameworks ? (
                <div>
                  <strong className={options?.onDark ? 'text-white' : 'text-slate-900'}>
                    Frameworks:
                  </strong>{' '}
                  {skills.frameworks}
                </div>
              ) : null}
              {skills.tools ? (
                <div>
                  <strong className={options?.onDark ? 'text-white' : 'text-slate-900'}>
                    Tools:
                  </strong>{' '}
                  {skills.tools}
                </div>
              ) : null}
            </div>
          </div>
        );
      }

      const customItem = custom.find((c) => `custom:${c.id}` === block.secId);
      if (!customItem) return null;
      return (
        <div key={block.key} data-measure-key={block.key} className="mb-3">
          {renderSectionHeading(block.secId, options)}
          <p className={cn(bodyTextSize, 'leading-[1.42] whitespace-pre-line', mutedClass)}>
            {customItem.items}
          </p>
        </div>
      );
    }

    if (block.kind === 'custom-line') {
      const showHeading = block.isFirstInSection || blockIndexOnPage === 0;
      return (
        <div
          key={block.key}
          data-measure-key={block.key}
          className={block.isBullet ? 'mb-1' : 'mb-1.5'}
        >
          {showHeading
            ? renderSectionHeading(block.secId, {
                ...options,
                continued: !block.isFirstInSection && blockIndexOnPage === 0,
              })
            : null}
          {block.isBullet ? (
            <div className={cn('pl-2.5 flex items-start gap-1.5 leading-[1.38]', smallTextSize, mutedClass)}>
              <span aria-hidden="true">•</span>
              <span>{block.text.replace(/^[•-]\s*/, '')}</span>
            </div>
          ) : (
            <p className={cn(bodyTextSize, 'font-semibold leading-[1.38]')}>{block.text}</p>
          )}
        </div>
      );
    }

    const showHeading = block.isFirstInSection || blockIndexOnPage === 0;
    const headingNode = showHeading
      ? renderSectionHeading(block.secId, {
          ...options,
          continued: !block.isFirstInSection && blockIndexOnPage === 0,
        })
      : null;

    switch (block.secId) {
      case 'education': {
        const edu = education[block.itemIndex];
        if (!edu) return null;
        return (
          <div key={block.key} data-measure-key={block.key} className="mb-2.5">
            {headingNode}
            <div className={cn('flex justify-between font-semibold gap-2', bodyTextSize)}>
              <span>{edu.school}</span>
              <span className={cn('shrink-0 font-normal', mutedClass)}>{edu.period}</span>
            </div>
            <div className={cn('flex justify-between gap-2 mt-0.5', smallTextSize, mutedClass)}>
              <span>{edu.degree}</span>
              {edu.gpa ? <span className="shrink-0">GPA: {edu.gpa}</span> : null}
            </div>
          </div>
        );
      }

      case 'experience': {
        const exp = experience[block.itemIndex];
        if (!exp) return null;
        const bulletLines = exp.bullets
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        return (
          <div key={block.key} data-measure-key={block.key} className="mb-2.5">
            {headingNode}
            <div className={cn('flex justify-between font-semibold gap-2', bodyTextSize)}>
              <span className="text-slate-900">
                {exp.role}
                {exp.company ? ` — ${exp.company}` : ''}
              </span>
              <span className="shrink-0 font-normal text-slate-500">{exp.period}</span>
            </div>
            {bulletLines.length > 0 ? (
              <ul className={cn('list-disc pl-4 leading-[1.38] mt-1 text-slate-700', smallTextSize)}>
                {bulletLines.map((b, bIdx) => (
                  <li key={bIdx}>{b}</li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      }

      case 'projects': {
        const proj = projects[block.itemIndex];
        if (!proj) return null;
        const bulletLines = proj.bullets
          ? proj.bullets
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
          : [];
        return (
          <div key={block.key} data-measure-key={block.key} className="mb-2.5">
            {headingNode}
            <div className={cn('flex justify-between font-semibold gap-2', bodyTextSize)}>
              <span className="text-slate-900">{proj.name}</span>
              <span className="font-normal text-slate-500 shrink-0">{proj.stack}</span>
            </div>
            {bulletLines.length > 1 ? (
              <ul className={cn('list-disc pl-4 leading-[1.38] mt-1 text-slate-700', smallTextSize)}>
                {bulletLines.map((b, bIdx) => (
                  <li key={bIdx}>{b}</li>
                ))}
              </ul>
            ) : proj.bullets ? (
              <p className={cn('leading-[1.38] mt-0.5 text-slate-700', smallTextSize)}>
                {proj.bullets}
              </p>
            ) : null}
          </div>
        );
      }

      case 'certifications': {
        const cert = certifications[block.itemIndex];
        if (!cert) return null;
        return (
          <div key={block.key} data-measure-key={block.key} className={cn('mb-1.5', smallTextSize, mutedClass)}>
            {headingNode}
            <strong className={options?.onDark ? 'text-white' : 'text-slate-900'}>
              {cert.name}
            </strong>
            {cert.issuer ? ` — ${cert.issuer}` : ''}
            {cert.year ? ` (${cert.year})` : ''}
          </div>
        );
      }

      case 'achievements': {
        const ach = achievements[block.itemIndex];
        if (!ach) return null;
        return (
          <div key={block.key} data-measure-key={block.key} className={cn('mb-1.5', smallTextSize, mutedClass)}>
            {headingNode}
            <strong className={options?.onDark ? 'text-white' : 'text-slate-900'}>
              {ach.title}
            </strong>
            {ach.detail ? ` — ${ach.detail}` : ''}
          </div>
        );
      }

      default:
        return null;
    }
  };

  const renderPageFrame = (pageIndex: number) => {
    const outerStyle: CSSProperties = {
      width: `${Math.round(A4_WIDTH_PT * effectiveScale)}px`,
      height: `${Math.round(A4_HEIGHT_PT * effectiveScale)}px`,
    };

    const usesZeroOuterPad = isTwoCol || (isFullBleedSingleHeader && pageIndex === 0);

    const pageSurfaceStyle: CSSProperties = {
      width: `${A4_WIDTH_PT}px`,
      height: `${A4_HEIGHT_PT}px`,
      padding: usesZeroOuterPad ? 0 : `${metrics.margin}px`,
      transform: `scale(${effectiveScale})`,
      transformOrigin: 'top left',
      fontFamily: pageFontFamily,
    };

    const leftPageBlocks = pagination.leftPages[pageIndex] ?? [];
    const rightPageBlocks = pagination.rightPages[pageIndex] ?? [];
    const singlePageBlocks = pagination.singlePages[pageIndex] ?? [];

    return (
      <div key={pageIndex} className="flex flex-col items-center gap-1.5 shrink-0">
        <div style={outerStyle} className="relative shrink-0">
          <article
            data-a4-page={pageIndex + 1}
            className="a4-paper bg-white text-slate-900 rounded-sm overflow-hidden box-border flex flex-col"
            style={pageSurfaceStyle}
          >
            {isTwoCol ? (
              leftPageBlocks.length > 0 ? (
                <div
                  className="h-full grid items-stretch"
                  style={{
                    gridTemplateColumns: `${metrics.leftColWidth}px ${metrics.rightColWidth}px`,
                  }}
                >
                  <aside
                    className="px-5 py-6 flex flex-col overflow-hidden"
                    style={{
                      backgroundColor: isDarkSidebar ? accent : secondary,
                      color: isDarkSidebar ? '#FFFFFF' : '#0F172A',
                      borderRight: !isDarkSidebar ? `1px solid ${accent}28` : undefined,
                    }}
                  >
                    {leftPageBlocks.map((block, idx) =>
                      renderBlock(block, idx, {
                        onDark: isDarkSidebar,
                        headingHex: accent,
                      }),
                    )}
                  </aside>
                  <div className="min-w-0 px-6 py-6 flex flex-col">
                    {rightPageBlocks.map((block, idx) => renderBlock(block, idx))}
                  </div>
                </div>
              ) : (
                <div className="w-full h-full px-8 py-6 flex flex-col">
                  {rightPageBlocks.map((block, idx) => renderBlock(block, idx))}
                </div>
              )
            ) : isFullBleedSingleHeader && pageIndex === 0 ? (
              <div className="w-full h-full flex flex-col">
                {renderFullBleedSingleHeader()}
                <div
                  className="flex-1 flex flex-col"
                  style={{ padding: `16px ${metrics.margin}px ${metrics.margin}px` }}
                >
                  {singlePageBlocks.map((block, idx) => renderBlock(block, idx))}
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col">
                {singlePageBlocks.map((block, idx) => renderBlock(block, idx))}
              </div>
            )}
          </article>
        </div>

        <span className="print:hidden font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          Page {pageIndex + 1} of {pageCount}
        </span>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      id="a4-sheet"
      className="w-full flex flex-col items-center gap-5"
    >
      {/* Offscreen fixed-width measurer for deterministic A4 page breaks */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="fixed top-0 pointer-events-none opacity-0 bg-white text-slate-900 box-border"
        style={{ left: '-99999px', width: `${A4_WIDTH_PT}px`, fontFamily: pageFontFamily }}
      >
        {isTwoCol ? (
          <>
            <div style={{ width: `${twoColLeftMeasureWidth}px` }}>
              {leftBlocks.map((b, i) =>
                renderBlock(b, i, { onDark: isDarkSidebar, headingHex: accent }),
              )}
            </div>
            <div style={{ width: `${twoColRightMeasureWidth}px` }}>
              {rightBlocks.map((b, i) => renderBlock(b, i))}
            </div>
          </>
        ) : (
          <>
            {isFullBleedSingleHeader ? (
              <div data-measure-full-header style={{ width: `${A4_WIDTH_PT}px` }}>
                {renderFullBleedSingleHeader()}
              </div>
            ) : null}
            <div style={{ width: `${metrics.innerWidth}px` }}>
              {singleBodyBlocks.map((b, i) => renderBlock(b, i))}
            </div>
          </>
        )}
      </div>

      {Array.from({ length: pageCount }, (_, pageIdx) => renderPageFrame(pageIdx))}
    </div>
  );
});

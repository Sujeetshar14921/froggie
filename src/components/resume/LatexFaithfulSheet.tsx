import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { ProjectFile, TemplateId, TemplateMeta } from '../../types/resume';
import {
  buildProjectImageMap,
  isAvatarImagePath,
  resolveAvatarPhotoUrl,
  resolveProjectImageAssetUrl,
} from '../../utils/latexProject';
import type { LatexInlineIcon, LatexInlineRun } from '../../utils/latexRichText';
import {
  adaptStructuredDocForTemplate,
  parseLatexToStructuredDoc,
  type LatexSectionBlockItem,
  type LatexStructuredSection,
  type LatexStyleConfig,
} from '../../utils/latexStructure';
import { A4_HEIGHT_PT, A4_WIDTH_PT, paginateBlocksByHeights } from '../../utils/resumeLayout';
import { useFontsReady, usePageScale } from './usePageScale';

export interface LatexFaithfulTemplateTheme {
  template: TemplateId;
  meta: TemplateMeta;
}

interface LatexFaithfulSheetProps {
  latexSource: string;
  projectFiles?: ProjectFile[];
  photoUrl?: string;
  templateTheme?: LatexFaithfulTemplateTheme;
  zoom?: number;
  onPageCountChange?: (count: number) => void;
  thumbnail?: boolean;
}

interface FaithfulBlock {
  key: string;
  kind: 'header' | 'sidebar-header' | 'main-header' | 'item';
  sectionHeading?: string;
  sectionId?: string;
  isFirstInSection?: boolean;
  listStartNum?: number;
  splitRole?: 'single' | 'first' | 'middle' | 'last';
  item?: LatexSectionBlockItem;
}

const ICON_TO_MATERIAL: Record<LatexInlineIcon, string> = {
  phone: 'call',
  email: 'mail',
  linkedin: 'work',
  github: 'code',
  globe: 'language',
  location: 'location_on',
  calendar: 'calendar_today',
  link: 'link',
};

function AvatarBadgeImg({
  src,
  shape = 'circle',
  borderHex,
  secondaryHex,
  onDark = false,
}: {
  src: string | null;
  shape?: 'circle' | 'rounded';
  borderHex: string;
  secondaryHex: string;
  onDark?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-xl';
  if (src && !failed) {
    return (
      <img
        src={src}
        alt="Portrait"
        onError={() => setFailed(true)}
        className={`w-16 h-16 object-cover shrink-0 border-2 bg-white/15 ${shapeClass}`}
        style={{ borderColor: onDark ? '#FFFFFF' : borderHex }}
      />
    );
  }

  return (
    <div
      className={`w-16 h-16 shrink-0 border-2 flex items-center justify-center ${shapeClass}`}
      style={{
        borderColor: onDark ? 'rgba(255,255,255,0.85)' : borderHex,
        backgroundColor: onDark ? 'rgba(255,255,255,0.16)' : secondaryHex,
        color: onDark ? '#FFFFFF' : borderHex,
      }}
    >
      <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
        person
      </span>
    </div>
  );
}

function renderRunSpan(
  run: LatexInlineRun,
  idx: number,
  style: LatexStyleConfig,
  onDark = false,
): ReactNode {
  const resolvedColor = onDark
    ? '#FFFFFF'
    : run.color ?? (run.href ? style.linkHex : undefined);

  const inlineStyle: CSSProperties = {
    fontWeight: run.bold ? 700 : undefined,
    fontStyle: run.italic ? 'italic' : undefined,
    textDecorationLine: run.underline || run.href ? 'underline' : undefined,
    textUnderlineOffset: run.underline || run.href ? '2px' : undefined,
    fontFamily: run.mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
    fontVariant: run.smallCaps ? 'small-caps' : undefined,
    fontSize:
      run.scale === 'sm'
        ? '0.88em'
        : run.scale === 'lg'
          ? '1.16em'
          : run.scale === 'xl'
            ? '1.4em'
            : undefined,
    color: resolvedColor,
  };

  if (run.icon) {
    return (
      <span
        key={idx}
        className="material-symbols-outlined align-middle mr-0.5 select-none"
        style={{ ...inlineStyle, fontSize: '1.05em', lineHeight: 1 }}
        aria-hidden="true"
      >
        {ICON_TO_MATERIAL[run.icon]}
      </span>
    );
  }

  const hasCustomStyle =
    run.bold ||
    run.italic ||
    run.underline ||
    run.mono ||
    run.smallCaps ||
    run.scale ||
    resolvedColor !== undefined;

  if (!hasCustomStyle) {
    return <span key={idx}>{run.text}</span>;
  }

  return (
    <span key={idx} style={inlineStyle}>
      {run.text}
    </span>
  );
}

function renderInlineRuns(
  runs: LatexInlineRun[] | undefined,
  fallbackText: string | undefined,
  style: LatexStyleConfig,
  onDark = false,
): ReactNode {
  if (!runs || runs.length === 0) {
    return fallbackText ?? '';
  }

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
          key={`link-${i}`}
          href={targetHref}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:opacity-80 transition-opacity"
          style={{
            color: onDark ? '#FFFFFF' : cur.color ?? style.linkHex,
            textDecorationLine: 'underline',
            textUnderlineOffset: '2px',
          }}
        >
          {group.map((r, gi) => renderRunSpan(r, gi, style, onDark))}
        </a>,
      );
      i = j;
    } else {
      nodes.push(renderRunSpan(cur, i, style, onDark));
      i += 1;
    }
  }

  return nodes;
}

function buildFaithfulBlocks(
  sections: LatexStructuredSection[],
  topHeaderKind: 'header' | 'sidebar-header' | 'main-header' | null,
  prefix: string,
): FaithfulBlock[] {
  const blocks: FaithfulBlock[] = topHeaderKind
    ? [{ key: `${prefix}:${topHeaderKind}`, kind: topHeaderKind }]
    : [];
  for (const sec of sections) {
    if (sec.items.length === 0) {
      blocks.push({
        key: `${prefix}:${sec.id}:empty`,
        kind: 'item',
        sectionHeading: sec.heading,
        sectionId: sec.id,
        isFirstInSection: true,
        item: { kind: 'paragraph', text: '' },
      });
      continue;
    }
    let emittedInSec = 0;
    const emitTrailingBullets = (
      secId: string,
      secHeading: string,
      idx: number,
      bullets: string[],
      bulletRuns: LatexInlineRun[][] | undefined,
      bulletLevels: number[] | undefined,
      numbered: boolean,
      startFrom: number,
    ) => {
      for (let bi = startFrom; bi < bullets.length; bi += 1) {
        const isLast = bi === bullets.length - 1;
        blocks.push({
          key: `${prefix}:${secId}:${idx}:b${bi}`,
          kind: 'item',
          sectionHeading: secHeading,
          sectionId: secId,
          isFirstInSection: emittedInSec === 0,
          listStartNum: numbered ? bi + 1 : undefined,
          splitRole: isLast ? 'last' : 'middle',
          item: {
            kind: 'bullets',
            bullets: [bullets[bi]],
            bulletRuns: bulletRuns?.[bi] ? [bulletRuns[bi]] : undefined,
            bulletLevels: bulletLevels?.[bi] !== undefined ? [bulletLevels[bi]] : undefined,
            numbered,
          },
        });
        emittedInSec += 1;
      }
    };

    sec.items.forEach((item, idx) => {
      if (item.kind === 'bullets' && item.bullets.length > 1) {
        emitTrailingBullets(
          sec.id,
          sec.heading,
          idx,
          item.bullets,
          item.bulletRuns,
          item.bulletLevels,
          item.numbered,
          0,
        );
        return;
      }

      if (item.kind === 'table' && item.rows.length > 1) {
        item.rows.forEach((row, ri) => {
          const splitRole =
            ri === 0 ? 'first' : ri === item.rows.length - 1 ? 'last' : 'middle';
          blocks.push({
            key: `${prefix}:${sec.id}:${idx}:r${ri}`,
            kind: 'item',
            sectionHeading: sec.heading,
            sectionId: sec.id,
            isFirstInSection: emittedInSec === 0,
            splitRole,
            item: {
              ...item,
              rows: [row],
            },
          });
          emittedInSec += 1;
        });
        return;
      }

      if (
        (item.kind === 'subheading4' || item.kind === 'heading2col') &&
        item.bullets.length > 1
      ) {
        blocks.push({
          key: `${prefix}:${sec.id}:${idx}:head`,
          kind: 'item',
          sectionHeading: sec.heading,
          sectionId: sec.id,
          isFirstInSection: emittedInSec === 0,
          splitRole: 'first',
          item: {
            ...item,
            bullets: [item.bullets[0]],
            bulletRuns: item.bulletRuns?.[0] ? [item.bulletRuns[0]] : undefined,
            bulletLevels: item.bulletLevels?.[0] !== undefined ? [item.bulletLevels[0]] : undefined,
          },
        });
        emittedInSec += 1;
        emitTrailingBullets(
          sec.id,
          sec.heading,
          idx,
          item.bullets,
          item.bulletRuns,
          item.bulletLevels,
          item.numbered,
          1,
        );
        return;
      }

      blocks.push({
        key: `${prefix}:${sec.id}:${idx}`,
        kind: 'item',
        sectionHeading: sec.heading,
        sectionId: sec.id,
        isFirstInSection: emittedInSec === 0,
        item,
      });
      emittedInSec += 1;
    });
  }
  return blocks;
}

function serializeFaithfulSig(
  single: FaithfulBlock[][],
  left: FaithfulBlock[][],
  right: FaithfulBlock[][],
): string {
  const s = (arr: FaithfulBlock[][]) => arr.map((p) => p.map((b) => b.key).join(',')).join('|');
  return `${s(single)}::${s(left)}::${s(right)}`;
}

export const LatexFaithfulSheet = memo(function LatexFaithfulSheet({
  latexSource,
  projectFiles = [],
  photoUrl,
  templateTheme,
  zoom = 95,
  onPageCountChange,
  thumbnail = false,
}: LatexFaithfulSheetProps) {
  const [containerRef, effectiveScale] = usePageScale(zoom, thumbnail);
  const fontsReady = useFontsReady();
  const measureRef = useRef<HTMLDivElement>(null);

  const parsedDoc = useMemo(() => parseLatexToStructuredDoc(latexSource), [latexSource]);
  const adapted = useMemo(
    () => adaptStructuredDocForTemplate(parsedDoc, templateTheme?.template, templateTheme?.meta),
    [parsedDoc, templateTheme?.template, templateTheme?.meta],
  );

  const { doc, style, headerParts } = adapted;
  const imageMap = useMemo(() => buildProjectImageMap(projectFiles), [projectFiles]);
  const effectivePhotoUrl = useMemo(
    () => resolveAvatarPhotoUrl(projectFiles, photoUrl),
    [projectFiles, photoUrl],
  );

  const rawInnerWidth = A4_WIDTH_PT - style.marginLeft - style.marginRight;
  const innerHeight = A4_HEIGHT_PT - style.marginTop - style.marginBottom;
  const colGap = adapted.colGap;
  const leftColWidth = adapted.leftColWidth;
  const rightColWidth = adapted.rightColWidth;

  const twoColLeftMeasureWidth = adapted.isTwoColSidebarTemplate
    ? Math.max(120, leftColWidth - 40)
    : leftColWidth;
  const twoColRightMeasureWidth = adapted.isTwoColSidebarTemplate
    ? Math.max(240, rightColWidth - 48)
    : rightColWidth;
  const twoColInnerHeight = adapted.isTwoColSidebarTemplate
    ? A4_HEIGHT_PT - 48
    : innerHeight;

  const singleBlocks = useMemo(
    () =>
      doc.isTwoColumn
        ? []
        : buildFaithfulBlocks(
            doc.singleSections,
            adapted.isFullBleedSingleHeader ? null : 'header',
            's',
          ),
    [doc.isTwoColumn, doc.singleSections, adapted.isFullBleedSingleHeader],
  );
  const leftBlocks = useMemo(
    () =>
      doc.isTwoColumn
        ? buildFaithfulBlocks(
            doc.leftSections,
            adapted.isTwoColSidebarTemplate ? 'sidebar-header' : null,
            'l',
          )
        : [],
    [doc.isTwoColumn, doc.leftSections, adapted.isTwoColSidebarTemplate],
  );
  const rightBlocks = useMemo(
    () =>
      doc.isTwoColumn
        ? buildFaithfulBlocks(
            doc.rightSections,
            adapted.isTwoColSidebarTemplate
              ? 'main-header'
              : doc.headerLines.length > 0 && !doc.leftSections.length
                ? 'header'
                : null,
            'r',
          )
        : [],
    [
      doc.isTwoColumn,
      doc.rightSections,
      adapted.isTwoColSidebarTemplate,
      doc.headerLines.length,
      doc.leftSections.length,
    ],
  );

  const [pagination, setPagination] = useState<{
    sig: string;
    singlePages: FaithfulBlock[][];
    leftPages: FaithfulBlock[][];
    rightPages: FaithfulBlock[][];
  }>({
    sig: '',
    singlePages: [singleBlocks],
    leftPages: [leftBlocks],
    rightPages: [rightBlocks],
  });

  useLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;
    const heights: Record<string, number> = {};
    root.querySelectorAll<HTMLElement>('[data-fmeasure-key]').forEach((el) => {
      const k = el.dataset.fmeasureKey;
      if (!k) return;
      const st = window.getComputedStyle(el);
      const mb = parseFloat(st.marginBottom || '0') || 0;
      const mt = parseFloat(st.marginTop || '0') || 0;
      heights[k] = Math.ceil(el.getBoundingClientRect().height + mb + mt);
    });

    const fullHeaderMeasure = root.querySelector<HTMLElement>('[data-fmeasure-full-header]');
    const fullHeaderH = fullHeaderMeasure
      ? Math.ceil(fullHeaderMeasure.getBoundingClientRect().height)
      : 0;

    const twoColHeaderMeasure = root.querySelector<HTMLElement>('[data-fmeasure-two-col-header]');
    const twoColHeaderH = twoColHeaderMeasure
      ? Math.ceil(
          twoColHeaderMeasure.getBoundingClientRect().height +
            (parseFloat(window.getComputedStyle(twoColHeaderMeasure).marginBottom || '0') || 0),
        )
      : 0;

    const safeInnerHeight = Math.max(200, innerHeight - 6);
    const firstSingleMaxH = adapted.isFullBleedSingleHeader
      ? Math.max(180, A4_HEIGHT_PT - fullHeaderH - 18 - adapted.pageMargin)
      : safeInnerHeight;
    const safeTwoColH = Math.max(200, twoColInnerHeight - 6);
    const twoColFirstMaxH = Math.max(120, safeTwoColH - twoColHeaderH);

    const singlePages = doc.isTwoColumn
      ? [[]]
      : paginateBlocksByHeights(singleBlocks, heights, safeInnerHeight, 28, firstSingleMaxH);
    const leftPages = doc.isTwoColumn
      ? paginateBlocksByHeights(leftBlocks, heights, safeTwoColH, 28, twoColFirstMaxH)
      : [[]];
    const rightPages = doc.isTwoColumn
      ? paginateBlocksByHeights(rightBlocks, heights, safeTwoColH, 28, twoColFirstMaxH)
      : [[]];

    const sig = serializeFaithfulSig(singlePages, leftPages, rightPages);
    setPagination((prev) =>
      prev.sig === sig ? prev : { sig, singlePages, leftPages, rightPages },
    );
  }, [
    doc,
    style,
    adapted.isFullBleedSingleHeader,
    adapted.pageMargin,
    singleBlocks,
    leftBlocks,
    rightBlocks,
    innerHeight,
    twoColInnerHeight,
    fontsReady,
    imageMap,
    effectivePhotoUrl,
  ]);

  const pageCount = doc.isTwoColumn
    ? Math.max(1, pagination.leftPages.length, pagination.rightPages.length)
    : Math.max(1, pagination.singlePages.length);

  useEffect(() => {
    onPageCountChange?.(pageCount);
  }, [pageCount, onPageCountChange]);

  const fontStack =
    style.fontFamily === 'sans'
      ? 'Inter, ui-sans-serif, system-ui, sans-serif'
      : 'Georgia, "Times New Roman", Times, serif';

  const bodyPx = adapted.isCompact ? 9 : Math.max(8.5, Math.min(10.5, style.baseFontPt - 0.3));
  const smallPx = adapted.isCompact ? 8.3 : Math.max(8, bodyPx - 0.6);

  const resolvedHeaderImgSrc = doc.headerImage
    ? doc.headerImage.isPlaceholder
      ? effectivePhotoUrl || null
      : resolveProjectImageAssetUrl(doc.headerImage.srcPath, imageMap, effectivePhotoUrl)
    : adapted.supportsPhoto && effectivePhotoUrl
      ? effectivePhotoUrl
      : null;

  const renderNormalizedContactRow = (onDark = false) => {
    if (headerParts.contactItems.length === 0) return null;
    const nodes: ReactNode[] = [];
    headerParts.contactItems.forEach((runs, idx) => {
      if (idx > 0) {
        nodes.push(
          <span key={`sep-${idx}`} className="mx-1.5 opacity-75" aria-hidden="true">
            •
          </span>,
        );
      }
      nodes.push(<span key={`ci-${idx}`}>{renderInlineRuns(runs, '', style, onDark)}</span>);
    });
    return nodes;
  };

  const renderFullBleedTemplateHeader = () => {
    const accent = adapted.accentHex;
    const secondary = adapted.secondaryHex;

    if (adapted.isHeaderBanner) {
      return (
        <header
          className="px-9 py-5 text-white flex items-center justify-between gap-4 shrink-0"
          style={{ backgroundColor: accent }}
        >
          <div className="min-w-0">
            <h1 className="text-[19.5px] font-bold tracking-tight leading-tight text-white">
              {headerParts.fullName}
            </h1>
            {headerParts.headline ? (
              <p className="text-[10px] text-white/90 mt-1">{headerParts.headline}</p>
            ) : null}
            {headerParts.contactItems.length > 0 ? (
              <p className="text-[8.8px] text-white/95 mt-1.5 break-words leading-relaxed">
                {renderNormalizedContactRow(true)}
              </p>
            ) : null}
          </div>
          {adapted.supportsPhoto ? (
            <AvatarBadgeImg
              src={resolvedHeaderImgSrc}
              borderHex="#FFFFFF"
              secondaryHex={secondary}
              onDark
            />
          ) : null}
        </header>
      );
    }

    if (adapted.isPlum || adapted.isSlatePhoto) {
      return (
        <header
          className="px-9 py-5 border-b flex items-center justify-between gap-4 shrink-0"
          style={{
            backgroundColor: secondary,
            borderColor: `${accent}40`,
            borderLeft: adapted.isPlum ? `5px solid ${accent}` : undefined,
          }}
        >
          <div className="min-w-0">
            <h1 className="text-[19.5px] font-bold tracking-tight leading-tight" style={{ color: accent }}>
              {headerParts.fullName}
            </h1>
            {headerParts.headline ? (
              <p className="text-[10px] text-slate-600 mt-1">{headerParts.headline}</p>
            ) : null}
            {headerParts.contactItems.length > 0 ? (
              <p className="text-[8.8px] text-slate-600 mt-1.5 break-words leading-relaxed">
                {renderNormalizedContactRow(false)}
              </p>
            ) : null}
          </div>
          {adapted.supportsPhoto ? (
            <AvatarBadgeImg
              src={resolvedHeaderImgSrc}
              shape={adapted.isPlum ? 'rounded' : 'circle'}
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
          <h1 className="text-[19.5px] font-bold tracking-tight leading-tight" style={{ color: accent }}>
            {headerParts.fullName}
          </h1>
          {headerParts.headline ? (
            <p className="text-[10px] text-slate-700 mt-0.5">{headerParts.headline}</p>
          ) : null}
          {headerParts.contactItems.length > 0 ? (
            <p className="text-[8.8px] text-slate-600 mt-1 break-words leading-relaxed">
              {renderNormalizedContactRow(false)}
            </p>
          ) : null}
        </header>
      </div>
    );
  };

  const renderRawLatexHeader = () => {
    const isCustomGraphicHeader = Boolean(
      doc.headerImage &&
        !doc.headerImage.isPlaceholder &&
        !isAvatarImagePath(doc.headerImage.srcPath) &&
        !/(?:photo|portrait|headshot|profile)/i.test(doc.headerImage.srcPath),
    );
    const showPhotoBox = Boolean(resolvedHeaderImgSrc || doc.headerImage?.isPlaceholder);
    return (
      <header className="mb-3 flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          {doc.headerLines.map((line, idx) => {
            const alignClass = showPhotoBox
              ? 'text-left'
              : line.align === 'center'
                ? 'text-center'
                : line.align === 'right'
                  ? 'text-right'
                  : 'text-left';

            if (line.leftText !== undefined || line.rightText !== undefined) {
              return (
                <div
                  key={idx}
                  className="flex items-baseline justify-between gap-2"
                  style={{
                    fontSize: `${line.sizePt}px`,
                    fontWeight: line.bold ? 700 : 400,
                    fontStyle: line.italic ? 'italic' : 'normal',
                    fontVariant: line.smallCaps ? 'small-caps' : 'normal',
                    color: line.isName ? style.accentHex : '#111827',
                  }}
                >
                  <span>{renderInlineRuns(line.leftRuns, line.leftText, style)}</span>
                  <span className="shrink-0">
                    {renderInlineRuns(line.rightRuns, line.rightText, style)}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={idx}
                className={alignClass}
                style={{
                  fontSize: `${line.sizePt}px`,
                  lineHeight: line.isName ? 1.2 : 1.35,
                  fontWeight: line.bold ? 700 : 400,
                  fontStyle: line.italic ? 'italic' : 'normal',
                  fontVariant: line.smallCaps ? 'small-caps' : 'normal',
                  color: line.isName ? style.accentHex : '#1F2937',
                  marginBottom: line.isName ? '2px' : '1px',
                }}
              >
                {renderInlineRuns(line.runs, line.text, style)}
              </div>
            );
          })}
        </div>
        {showPhotoBox ? (
          isCustomGraphicHeader && resolvedHeaderImgSrc ? (
            <img
              src={resolvedHeaderImgSrc}
              alt={doc.headerImage?.srcPath || 'Header asset'}
              style={{
                width: `${Math.round((doc.headerImage?.widthFraction ?? 0.2) * 100)}%`,
              }}
              className="max-h-24 object-contain shrink-0 rounded-sm"
            />
          ) : (
            <AvatarBadgeImg
              src={resolvedHeaderImgSrc}
              borderHex={style.accentHex}
              secondaryHex={adapted.secondaryHex}
            />
          )
        ) : null}
      </header>
    );
  };

  const renderStandardHeader = () => {
    if (!adapted.isTemplateStyled) {
      return renderRawLatexHeader();
    }

    const accent = adapted.accentHex;
    const secondary = adapted.secondaryHex;
    const hasTintedSurface = adapted.template === 'minimal' || adapted.template === 'fresher-clean';
    const isLeftAligned = adapted.isMinimal || adapted.template === 'fresher-clean';

    return (
      <header
        className={`mb-3 ${adapted.template === 'finance-consulting' ? 'border-b-2' : 'border-b'} ${
          adapted.isCompact ? 'pb-1.5 mb-2' : 'pb-2.5 mb-3'
        } ${isLeftAligned ? 'text-left' : 'text-center'} ${hasTintedSurface ? 'p-3 rounded-[4px]' : ''}`}
        style={{
          borderColor: adapted.template === 'finance-consulting' ? accent : `${accent}45`,
          backgroundColor: hasTintedSurface ? secondary : undefined,
        }}
      >
        <h1
          className={`font-bold tracking-tight leading-tight ${
            adapted.isCompact ? 'text-[16px]' : 'text-[19px]'
          }`}
          style={{ color: accent }}
        >
          {headerParts.fullName}
        </h1>
        {headerParts.headline ? (
          <p className="text-[9.8px] text-slate-600 mt-0.5">{headerParts.headline}</p>
        ) : null}
        {headerParts.contactItems.length > 0 ? (
          <p className="text-[8.8px] text-slate-600 mt-1 break-words leading-relaxed">
            {renderNormalizedContactRow(false)}
          </p>
        ) : null}
      </header>
    );
  };

  const renderSidebarHeaderBlock = () => {
    const onDark = adapted.isDarkSidebar;
    const accent = adapted.accentHex;
    return (
      <div className="mb-4">
        {adapted.supportsPhoto ? (
          <div className="flex justify-center mb-3.5 pt-1">
            <AvatarBadgeImg
              src={resolvedHeaderImgSrc}
              borderHex={accent}
              secondaryHex="#FFFFFF"
              onDark={onDark}
            />
          </div>
        ) : null}
        <div className="text-[8.5px] leading-[1.45] flex flex-col gap-1 break-words">
          <h2
            className="text-[9.5px] font-bold uppercase tracking-wider border-b pb-1 mb-1"
            style={{
              borderColor: onDark ? 'rgba(255,255,255,0.32)' : `${accent}40`,
              color: onDark ? '#FFFFFF' : accent,
            }}
          >
            Contact
          </h2>
          {headerParts.contactItems.map((runs, idx) => (
            <div key={idx} className={onDark ? 'text-white/90' : 'text-slate-700'}>
              {renderInlineRuns(runs, '', style, onDark)}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderMainColHeaderBlock = () => (
    <header
      className="mb-3.5 pb-2.5 border-b-2"
      style={{ borderColor: `${adapted.accentHex}45` }}
    >
      <h1
        className="text-[19.5px] font-bold tracking-tight leading-tight"
        style={{ color: adapted.accentHex }}
      >
        {headerParts.fullName}
      </h1>
      {headerParts.headline ? (
        <p className="text-[10px] text-slate-600 mt-0.5">{headerParts.headline}</p>
      ) : null}
    </header>
  );

  const renderSectionHeading = (title: string, continued: boolean, onDark = false) => {
    const headingColor = onDark ? '#FFFFFF' : style.accentHex;
    const borderColor = onDark ? 'rgba(255,255,255,0.32)' : `${style.accentHex}${adapted.isTemplateStyled ? '45' : ''}`;
    const isDouble = adapted.template === 'finance-consulting';

    return (
      <h2
        className={style.sectionCentered ? 'text-center' : 'text-left'}
        style={{
          fontSize: `${adapted.isCompact ? 9.5 : bodyPx + 1.1}px`,
          fontWeight: 700,
          color: headingColor,
          fontVariant: style.sectionSmallCaps ? 'small-caps' : 'normal',
          textTransform: style.sectionUppercase ? 'uppercase' : 'none',
          borderBottom: style.sectionRule
            ? `${isDouble ? '2px' : '1px'} solid ${borderColor}`
            : 'none',
          paddingBottom: style.sectionRule ? '2.5px' : '0px',
          marginBottom: '5px',
          letterSpacing: style.sectionSmallCaps || style.sectionUppercase ? '0.04em' : 'normal',
        }}
      >
        {title}
        {continued ? (
          <span className="ml-1.5 text-[8px] font-normal italic opacity-75">(cont.)</span>
        ) : null}
      </h2>
    );
  };

  const renderBullets = (
    bullets: string[],
    bulletRuns: LatexInlineRun[][] | undefined,
    bulletLevels: number[] | undefined,
    numbered: boolean,
    startNum?: number,
    onDark = false,
  ) => {
    if (bullets.length === 0) return null;
    const textToneClass = onDark ? 'text-white/90' : 'text-slate-700';
    if (numbered) {
      return (
        <ol
          start={startNum ?? 1}
          className={`list-decimal pl-4 mt-0.5 space-y-0.5 ${textToneClass}`}
          style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
        >
          {bullets.map((b, bi) => {
            const level = bulletLevels?.[bi] ?? 0;
            return (
              <li
                key={bi}
                style={level > 0 ? { marginLeft: `${level * 12}px` } : undefined}
              >
                {renderInlineRuns(bulletRuns?.[bi], b, style, onDark)}
              </li>
            );
          })}
        </ol>
      );
    }
    return (
      <ul
        className={`list-disc pl-4 mt-0.5 space-y-0.5 ${textToneClass}`}
        style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
      >
        {bullets.map((b, bi) => {
          const level = bulletLevels?.[bi] ?? 0;
          return (
            <li
              key={bi}
              style={level > 0 ? { marginLeft: `${level * 12}px`, listStyleType: 'circle' } : undefined}
            >
              {renderInlineRuns(bulletRuns?.[bi], b, style, onDark)}
            </li>
          );
        })}
      </ul>
    );
  };

  const renderBlockItem = (
    item: LatexSectionBlockItem,
    listStartNum?: number,
    splitRole?: FaithfulBlock['splitRole'],
    onDark = false,
  ): ReactNode => {
    const primaryTextClass = onDark ? 'text-white' : 'text-slate-900';
    const mutedTextClass = onDark ? 'text-white/85' : 'text-slate-600';

    switch (item.kind) {
      case 'pagebreak':
        return null;

      case 'spacer':
        return <div style={{ height: `${item.heightPt}px` }} aria-hidden="true" />;

      case 'rule':
        return (
          <hr
            style={{ borderColor: onDark ? 'rgba(255,255,255,0.32)' : style.accentHex }}
            className="my-1.5"
          />
        );

      case 'subsection':
        return (
          <h3
            className="font-bold mt-1.5 mb-0.5"
            style={{
              fontSize: `${item.level === 2 ? bodyPx + 0.4 : bodyPx}px`,
              color: onDark ? '#FFFFFF' : style.accentHex,
            }}
          >
            {renderInlineRuns(item.runs, item.title, style, onDark)}
          </h3>
        );

      case 'image': {
        const resolvedSrc = resolveProjectImageAssetUrl(item.srcPath, imageMap, effectivePhotoUrl);
        const justifyClass =
          item.align === 'center'
            ? 'justify-center'
            : item.align === 'right'
              ? 'justify-end'
              : 'justify-start';
        const widthPct = `${Math.round((item.widthFraction ?? 0.28) * 100)}%`;
        return (
          <div className={`my-1.5 flex ${justifyClass}`}>
            {resolvedSrc ? (
              <img
                src={resolvedSrc}
                alt={item.srcPath}
                style={{ width: widthPct }}
                className="max-h-40 object-contain rounded-sm"
              />
            ) : (
              <div
                style={{ width: widthPct, fontSize: `${smallPx}px` }}
                className="px-2 py-1.5 rounded border border-dashed border-gray-300 text-gray-500 text-center italic"
              >
                Image asset: {item.srcPath}
              </div>
            )}
          </div>
        );
      }

      case 'table': {
        const marginClass =
          splitRole === 'first'
            ? 'mt-1 mb-0'
            : splitRole === 'middle'
              ? 'my-0'
              : splitRole === 'last'
                ? 'mt-0 mb-1.5'
                : 'my-1.5';
        const useFixedCols = Boolean(item.fullWidth && item.colWidthsPct && item.colWidthsPct.length > 0);
        return (
          <div className={`${marginClass} overflow-hidden`}>
            <table
              className={`border-collapse ${item.fullWidth ? 'w-full' : ''} ${useFixedCols ? 'table-fixed' : ''}`}
              style={{ fontSize: `${smallPx}px`, lineHeight: 1.32 }}
            >
              {useFixedCols && item.colWidthsPct ? (
                <colgroup>
                  {item.colWidthsPct.map((pct, ci) => (
                    <col key={ci} style={{ width: `${pct}%` }} />
                  ))}
                </colgroup>
              ) : null}
              <tbody>
                {item.rows.map((row, ri) => (
                  <tr
                    key={ri}
                    style={{
                      borderTop: row.topRule
                        ? `1px solid ${onDark ? 'rgba(255,255,255,0.4)' : '#374151'}`
                        : undefined,
                      borderBottom: row.bottomRule
                        ? `1px solid ${onDark ? 'rgba(255,255,255,0.4)' : '#374151'}`
                        : undefined,
                    }}
                  >
                    {row.cells.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`align-top py-0.5 break-words ${
                          ci === 0 ? 'pr-2' : 'pl-2'
                        } ${
                          cell.align === 'center'
                            ? 'text-center'
                            : cell.align === 'right'
                              ? 'text-right'
                              : 'text-left'
                        } ${onDark ? 'text-white/95' : 'text-slate-800'}`}
                        style={{
                          borderLeft:
                            item.hasVerticalBorders && ci > 0 ? '1px solid #D1D5DB' : undefined,
                        }}
                      >
                        {renderInlineRuns(cell.runs, cell.text, style, onDark)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }

      case 'columns': {
        const templateCols = item.ratios.map((r) => `${Math.max(12, Math.round(r * 100))}%`).join(' ');
        return (
          <div
            className="grid gap-3 my-1.5 items-start"
            style={{ gridTemplateColumns: templateCols }}
          >
            {item.columns.map((colItems, ci) => (
              <div key={ci} className="min-w-0 flex flex-col">
                {colItems.map((subItem, si) => (
                  <div key={si}>{renderBlockItem(subItem, undefined, undefined, onDark)}</div>
                ))}
              </div>
            ))}
          </div>
        );
      }

      case 'subheading4':
        return (
          <div className={splitRole === 'first' ? 'mb-0.5' : 'mb-2'}>
            <div
              className={`flex justify-between gap-2 font-bold ${primaryTextClass}`}
              style={{ fontSize: `${bodyPx}px`, lineHeight: 1.3 }}
            >
              <span>{renderInlineRuns(item.topLeftRuns, item.topLeft, style, onDark)}</span>
              <span className="shrink-0 font-semibold">
                {renderInlineRuns(item.topRightRuns, item.topRight, style, onDark)}
              </span>
            </div>
            {item.bottomLeft || item.bottomRight ? (
              <div
                className={`flex justify-between gap-2 italic ${mutedTextClass}`}
                style={{ fontSize: `${smallPx}px`, lineHeight: 1.3 }}
              >
                <span>{renderInlineRuns(item.bottomLeftRuns, item.bottomLeft, style, onDark)}</span>
                <span className="shrink-0">
                  {renderInlineRuns(item.bottomRightRuns, item.bottomRight, style, onDark)}
                </span>
              </div>
            ) : null}
            {renderBullets(item.bullets, item.bulletRuns, item.bulletLevels, item.numbered, undefined, onDark)}
          </div>
        );

      case 'heading2col':
        return (
          <div className={splitRole === 'first' ? 'mb-0.5' : 'mb-2'}>
            <div
              className={`flex justify-between gap-2 font-bold ${primaryTextClass}`}
              style={{ fontSize: `${bodyPx}px`, lineHeight: 1.3 }}
            >
              <span>{renderInlineRuns(item.leftRuns, item.leftText, style, onDark)}</span>
              <span className={`shrink-0 font-normal ${mutedTextClass}`}>
                {renderInlineRuns(item.rightRuns, item.rightText, style, onDark)}
              </span>
            </div>
            {item.subtitleLeft || item.subtitleRight ? (
              <div
                className={`flex justify-between gap-2 ${mutedTextClass}`}
                style={{ fontSize: `${smallPx}px`, lineHeight: 1.3 }}
              >
                <span>{renderInlineRuns(item.subtitleLeftRuns, item.subtitleLeft, style, onDark)}</span>
                <span className="shrink-0">
                  {renderInlineRuns(item.subtitleRightRuns, item.subtitleRight, style, onDark)}
                </span>
              </div>
            ) : null}
            {renderBullets(item.bullets, item.bulletRuns, item.bulletLevels, item.numbered, undefined, onDark)}
          </div>
        );

      case 'bullets':
        return (
          <div className={splitRole === 'last' ? 'mb-2' : 'mb-0.5'}>
            {renderBullets(
              item.bullets,
              item.bulletRuns,
              item.bulletLevels,
              item.numbered,
              listStartNum,
              onDark,
            )}
          </div>
        );

      case 'key-value':
        return (
          <div
            className={`mb-0.5 ${onDark ? 'text-white/95' : 'text-slate-700'}`}
            style={{ fontSize: `${smallPx}px`, lineHeight: 1.38 }}
          >
            <strong className={primaryTextClass}>
              {renderInlineRuns(item.labelRuns, item.label, style, onDark)}
            </strong>{' '}
            {renderInlineRuns(item.valueRuns, item.value, style, onDark)}
          </div>
        );

      case 'paragraph':
        if (!item.text && (!item.runs || item.runs.length === 0)) return null;
        return (
          <p
            className={`mb-1.5 ${
              item.align === 'center'
                ? 'text-center'
                : item.align === 'right'
                  ? 'text-right'
                  : 'text-left'
            } ${item.boxed ? 'px-2.5 py-1.5 rounded-sm border border-gray-300' : ''} ${
              onDark ? 'text-white/95' : 'text-slate-800'
            }`}
            style={{
              fontSize: `${bodyPx}px`,
              lineHeight: 1.38,
              fontWeight: item.bold ? 700 : 400,
              fontStyle: item.italic ? 'italic' : 'normal',
              backgroundColor: item.bgHex,
            }}
          >
            {renderInlineRuns(item.runs, item.text, style, onDark)}
          </p>
        );
    }
  };

  const renderFaithfulBlock = (block: FaithfulBlock, idxOnPage: number, onDark = false) => {
    if (block.kind === 'header') {
      return (
        <div key={block.key} data-fmeasure-key={block.key} className="flow-root shrink-0">
          {renderStandardHeader()}
        </div>
      );
    }
    if (block.kind === 'sidebar-header') {
      return (
        <div key={block.key} data-fmeasure-key={block.key} className="flow-root shrink-0">
          {renderSidebarHeaderBlock()}
        </div>
      );
    }
    if (block.kind === 'main-header') {
      return (
        <div key={block.key} data-fmeasure-key={block.key} className="flow-root shrink-0">
          {renderMainColHeaderBlock()}
        </div>
      );
    }

    const showHeading = Boolean(block.sectionHeading && (block.isFirstInSection || idxOnPage === 0));
    const headingNode =
      showHeading && block.sectionHeading
        ? renderSectionHeading(
            block.sectionHeading,
            !block.isFirstInSection && idxOnPage === 0,
            onDark,
          )
        : null;

    const item = block.item;
    if (!item || item.kind === 'pagebreak') return null;

    return (
      <div key={block.key} data-fmeasure-key={block.key} className="flow-root shrink-0">
        {headingNode}
        {renderBlockItem(item, block.listStartNum, block.splitRole, onDark)}
      </div>
    );
  };

  const renderPage = (pageIdx: number) => {
    const outerStyle: CSSProperties = {
      width: `${Math.round(A4_WIDTH_PT * effectiveScale)}px`,
      height: `${Math.round(A4_HEIGHT_PT * effectiveScale)}px`,
    };
    const usesZeroOuterPad =
      adapted.isTwoColSidebarTemplate || (adapted.isFullBleedSingleHeader && pageIdx === 0);

    const surfaceStyle: CSSProperties = {
      width: `${A4_WIDTH_PT}px`,
      height: `${A4_HEIGHT_PT}px`,
      padding: usesZeroOuterPad
        ? 0
        : `${style.marginTop}px ${style.marginRight}px ${style.marginBottom}px ${style.marginLeft}px`,
      fontFamily: fontStack,
      transform: `scale(${effectiveScale})`,
      transformOrigin: 'top left',
    };

    const singlePage = pagination.singlePages[pageIdx] ?? [];
    const leftPage = pagination.leftPages[pageIdx] ?? [];
    const rightPage = pagination.rightPages[pageIdx] ?? [];

    return (
      <div key={pageIdx} className="flex flex-col items-center gap-1.5 shrink-0">
        <div style={outerStyle} className="relative shrink-0">
          <article
            data-a4-page={pageIdx + 1}
            data-preview-mode={adapted.isTemplateStyled ? 'template' : 'latex'}
            className="a4-paper bg-paper text-on-paper rounded-sm overflow-hidden box-border flex flex-col"
            style={surfaceStyle}
          >
            {doc.isTwoColumn ? (
              adapted.isTwoColSidebarTemplate ? (
                leftPage.length > 0 ? (
                  <div
                    className="h-full grid items-stretch"
                    style={{ gridTemplateColumns: `${leftColWidth}px ${rightColWidth}px` }}
                  >
                    <aside
                      className="px-5 py-6 flex flex-col overflow-hidden"
                      style={{
                        backgroundColor: adapted.isDarkSidebar
                          ? adapted.accentHex
                          : adapted.secondaryHex,
                        color: adapted.isDarkSidebar ? '#FFFFFF' : '#0F172A',
                        borderRight: !adapted.isDarkSidebar
                          ? `1px solid ${adapted.accentHex}28`
                          : undefined,
                      }}
                    >
                      {leftPage.map((b, i) => renderFaithfulBlock(b, i, adapted.isDarkSidebar))}
                    </aside>
                    <div className="min-w-0 px-6 py-6 flex flex-col">
                      {rightPage.map((b, i) => renderFaithfulBlock(b, i, false))}
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-full px-8 py-6 flex flex-col">
                    {rightPage.map((b, i) => renderFaithfulBlock(b, i, false))}
                  </div>
                )
              ) : (
                <div className="h-full flex flex-col">
                  {pageIdx === 0 && doc.leftSections.length > 0 && doc.headerLines.length > 0
                    ? renderStandardHeader()
                    : null}
                  <div
                    className="flex-1 grid"
                    style={{
                      gridTemplateColumns: `${leftColWidth}px ${rightColWidth}px`,
                      columnGap: `${colGap}px`,
                    }}
                  >
                    <div className="min-w-0 flex flex-col">
                      {leftPage.map((b, i) => renderFaithfulBlock(b, i, false))}
                    </div>
                    <div className="min-w-0 flex flex-col">
                      {rightPage.map((b, i) => renderFaithfulBlock(b, i, false))}
                    </div>
                  </div>
                </div>
              )
            ) : adapted.isFullBleedSingleHeader && pageIdx === 0 ? (
              <div className="w-full h-full flex flex-col">
                {renderFullBleedTemplateHeader()}
                <div
                  className="flex-1 flex flex-col"
                  style={{ padding: `16px ${adapted.pageMargin}px ${adapted.pageMargin}px` }}
                >
                  {singlePage.map((b, i) => renderFaithfulBlock(b, i, false))}
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col">
                {singlePage.map((b, i) => renderFaithfulBlock(b, i, false))}
              </div>
            )}
          </article>
        </div>

        {thumbnail ? null : (
          <span className="print:hidden font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Page {pageIdx + 1} of {pageCount}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      id={thumbnail ? undefined : 'a4-sheet'}
      className="w-full flex flex-col items-center gap-5"
    >
      <div
        ref={measureRef}
        aria-hidden="true"
        className="fixed top-0 pointer-events-none opacity-0 bg-paper text-on-paper box-border"
        style={{ left: '-99999px', width: `${A4_WIDTH_PT}px`, fontFamily: fontStack }}
      >
        {doc.isTwoColumn ? (
          <>
            {!adapted.isTwoColSidebarTemplate &&
            doc.leftSections.length > 0 &&
            doc.headerLines.length > 0 ? (
              <div
                data-fmeasure-two-col-header="true"
                className="flow-root shrink-0"
                style={{ width: `${rawInnerWidth}px` }}
              >
                {renderStandardHeader()}
              </div>
            ) : null}
            <div className="flex flex-col" style={{ width: `${twoColLeftMeasureWidth}px` }}>
              {leftBlocks.map((b, i) => renderFaithfulBlock(b, i, adapted.isDarkSidebar))}
            </div>
            <div className="flex flex-col" style={{ width: `${twoColRightMeasureWidth}px` }}>
              {rightBlocks.map((b, i) => renderFaithfulBlock(b, i, false))}
            </div>
          </>
        ) : (
          <>
            {adapted.isFullBleedSingleHeader ? (
              <div data-fmeasure-full-header="true" style={{ width: `${A4_WIDTH_PT}px` }}>
                {renderFullBleedTemplateHeader()}
              </div>
            ) : null}
            <div className="flex flex-col" style={{ width: `${rawInnerWidth}px` }}>
              {singleBlocks.map((b, i) => renderFaithfulBlock(b, i, false))}
            </div>
          </>
        )}
      </div>

      {Array.from({ length: thumbnail ? 1 : pageCount }, (_, i) => renderPage(i))}
    </div>
  );
});

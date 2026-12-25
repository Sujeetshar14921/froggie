import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  parseLatexToStructuredDoc,
  type LatexSectionBlockItem,
  type LatexStructuredSection,
} from '../../utils/latexStructure';
import { A4_HEIGHT_PT, A4_WIDTH_PT, paginateBlocksByHeights } from '../../utils/resumeLayout';

interface LatexFaithfulSheetProps {
  latexSource: string;
  zoom?: number;
  onPageCountChange?: (count: number) => void;
}

interface FaithfulBlock {
  key: string;
  kind: 'header' | 'item';
  sectionHeading?: string;
  sectionId?: string;
  isFirstInSection?: boolean;
  item?: LatexSectionBlockItem;
}

function buildFaithfulBlocks(
  sections: LatexStructuredSection[],
  includeHeader: boolean,
  prefix: string,
): FaithfulBlock[] {
  const blocks: FaithfulBlock[] = includeHeader ? [{ key: `${prefix}:header`, kind: 'header' }] : [];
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
    sec.items.forEach((item, idx) => {
      blocks.push({
        key: `${prefix}:${sec.id}:${idx}`,
        kind: 'item',
        sectionHeading: sec.heading,
        sectionId: sec.id,
        isFirstInSection: idx === 0,
        item,
      });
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
  zoom = 95,
  onPageCountChange,
}: LatexFaithfulSheetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const doc = useMemo(() => parseLatexToStructuredDoc(latexSource), [latexSource]);
  const { style } = doc;

  const innerWidth = A4_WIDTH_PT - style.marginLeft - style.marginRight;
  const innerHeight = A4_HEIGHT_PT - style.marginTop - style.marginBottom;
  const colGap = 16;
  const leftWidth = Math.round((innerWidth - colGap) * doc.leftColumnWidthRatio);
  const rightWidth = innerWidth - colGap - leftWidth;

  const singleBlocks = useMemo(
    () => (doc.isTwoColumn ? [] : buildFaithfulBlocks(doc.singleSections, true, 's')),
    [doc],
  );
  const leftBlocks = useMemo(
    () => (doc.isTwoColumn ? buildFaithfulBlocks(doc.leftSections, false, 'l') : []),
    [doc],
  );
  const rightBlocks = useMemo(
    () =>
      doc.isTwoColumn
        ? buildFaithfulBlocks(doc.rightSections, doc.headerLines.length > 0 && !doc.leftSections.length ? true : false, 'r')
        : [],
    [doc],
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

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const update = () => setContainerWidth(node.clientWidth);
    update();
    const obs = new ResizeObserver(update);
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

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

    const headerMeasure = root.querySelector<HTMLElement>('[data-fmeasure-two-col-header]');
    const twoColHeaderH = headerMeasure
      ? Math.ceil(
          headerMeasure.getBoundingClientRect().height +
            (parseFloat(window.getComputedStyle(headerMeasure).marginBottom || '0') || 0),
        )
      : 0;
    const twoColFirstPageMax = Math.max(120, innerHeight - twoColHeaderH);

    const singlePages = doc.isTwoColumn
      ? [[]]
      : paginateBlocksByHeights(singleBlocks, heights, innerHeight, 20);
    const leftPages = doc.isTwoColumn
      ? paginateBlocksByHeights(leftBlocks, heights, innerHeight, 20, twoColFirstPageMax)
      : [[]];
    const rightPages = doc.isTwoColumn
      ? paginateBlocksByHeights(rightBlocks, heights, innerHeight, 20, twoColFirstPageMax)
      : [[]];

    const sig = serializeFaithfulSig(singlePages, leftPages, rightPages);
    setPagination((prev) =>
      prev.sig === sig ? prev : { sig, singlePages, leftPages, rightPages },
    );
  }, [doc, singleBlocks, leftBlocks, rightBlocks, innerHeight]);

  const pageCount = doc.isTwoColumn
    ? Math.max(1, pagination.leftPages.length, pagination.rightPages.length)
    : Math.max(1, pagination.singlePages.length);

  useEffect(() => {
    onPageCountChange?.(pageCount);
  }, [pageCount, onPageCountChange]);

  const effectiveScale = useMemo(() => {
    if (containerWidth <= 0) return zoom / 100;
    const fitScale = Math.max(0.32, (containerWidth - 6) / A4_WIDTH_PT);
    if (containerWidth < 500) {
      return Math.min(fitScale, zoom / 100);
    }
    return Math.min(1, fitScale) * (zoom / 100);
  }, [containerWidth, zoom]);

  const fontStack =
    style.fontFamily === 'sans'
      ? 'Inter, ui-sans-serif, system-ui, sans-serif'
      : 'Georgia, "Times New Roman", Times, serif';

  const bodyPx = Math.max(8.5, Math.min(11, style.baseFontPt - 0.3));
  const smallPx = Math.max(8, bodyPx - 0.6);

  const renderHeader = () => (
    <header className="mb-3">
      {doc.headerLines.map((line, idx) => {
        const alignClass =
          line.align === 'center'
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
              <span>{line.leftText}</span>
              <span className="shrink-0">{line.rightText}</span>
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
            {line.text}
          </div>
        );
      })}
    </header>
  );

  const renderSectionHeading = (title: string, continued: boolean) => (
    <h2
      className={style.sectionCentered ? 'text-center' : 'text-left'}
      style={{
        fontSize: `${bodyPx + 1.2}px`,
        fontWeight: 700,
        color: style.accentHex,
        fontVariant: style.sectionSmallCaps ? 'small-caps' : 'normal',
        textTransform: style.sectionUppercase ? 'uppercase' : 'none',
        borderBottom: style.sectionRule ? `1px solid ${style.accentHex}` : 'none',
        paddingBottom: style.sectionRule ? '2px' : '0px',
        marginBottom: '4px',
        letterSpacing: style.sectionSmallCaps || style.sectionUppercase ? '0.04em' : 'normal',
      }}
    >
      {title}
      {continued ? (
        <span className="ml-1.5 text-[8px] font-normal italic opacity-75">(cont.)</span>
      ) : null}
    </h2>
  );

  const renderFaithfulBlock = (block: FaithfulBlock, idxOnPage: number) => {
    if (block.kind === 'header') {
      return (
        <div key={block.key} data-fmeasure-key={block.key}>
          {renderHeader()}
        </div>
      );
    }

    const showHeading = Boolean(block.sectionHeading && (block.isFirstInSection || idxOnPage === 0));
    const headingNode =
      showHeading && block.sectionHeading
        ? renderSectionHeading(
            block.sectionHeading,
            !block.isFirstInSection && idxOnPage === 0,
          )
        : null;

    const item = block.item;
    if (!item) return null;

    switch (item.kind) {
      case 'rule':
        return (
          <div key={block.key} data-fmeasure-key={block.key} className="my-1.5">
            {headingNode}
            <hr style={{ borderColor: style.accentHex }} />
          </div>
        );

      case 'subheading4':
        return (
          <div key={block.key} data-fmeasure-key={block.key} className="mb-2">
            {headingNode}
            <div
              className="flex justify-between gap-2 font-bold"
              style={{ fontSize: `${bodyPx}px`, lineHeight: 1.3 }}
            >
              <span>{item.topLeft}</span>
              <span className="shrink-0">{item.topRight}</span>
            </div>
            {item.bottomLeft || item.bottomRight ? (
              <div
                className="flex justify-between gap-2 italic opacity-90"
                style={{ fontSize: `${smallPx}px`, lineHeight: 1.3 }}
              >
                <span>{item.bottomLeft}</span>
                <span className="shrink-0">{item.bottomRight}</span>
              </div>
            ) : null}
            {item.bullets.length > 0 ? (
              item.numbered ? (
                <ol
                  className="list-decimal pl-4 mt-0.5 space-y-0.5"
                  style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
                >
                  {item.bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ol>
              ) : (
                <ul
                  className="list-disc pl-4 mt-0.5 space-y-0.5"
                  style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
                >
                  {item.bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ul>
              )
            ) : null}
          </div>
        );

      case 'heading2col':
        return (
          <div key={block.key} data-fmeasure-key={block.key} className="mb-2">
            {headingNode}
            <div
              className="flex justify-between gap-2 font-bold"
              style={{ fontSize: `${bodyPx}px`, lineHeight: 1.3 }}
            >
              <span>{item.leftText}</span>
              <span className="shrink-0 font-normal">{item.rightText}</span>
            </div>
            {item.subtitleLeft || item.subtitleRight ? (
              <div
                className="flex justify-between gap-2 opacity-90"
                style={{ fontSize: `${smallPx}px`, lineHeight: 1.3 }}
              >
                <span>{item.subtitleLeft}</span>
                <span className="shrink-0">{item.subtitleRight}</span>
              </div>
            ) : null}
            {item.bullets.length > 0 ? (
              item.numbered ? (
                <ol
                  className="list-decimal pl-4 mt-0.5 space-y-0.5"
                  style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
                >
                  {item.bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ol>
              ) : (
                <ul
                  className="list-disc pl-4 mt-0.5 space-y-0.5"
                  style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
                >
                  {item.bullets.map((b, bi) => (
                    <li key={bi}>{b}</li>
                  ))}
                </ul>
              )
            ) : null}
          </div>
        );

      case 'bullets':
        return (
          <div key={block.key} data-fmeasure-key={block.key} className="mb-1.5">
            {headingNode}
            {item.numbered ? (
              <ol
                className="list-decimal pl-4 space-y-0.5"
                style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
              >
                {item.bullets.map((b, bi) => (
                  <li key={bi}>{b}</li>
                ))}
              </ol>
            ) : (
              <ul
                className="list-disc pl-4 space-y-0.5"
                style={{ fontSize: `${smallPx}px`, lineHeight: 1.35 }}
              >
                {item.bullets.map((b, bi) => (
                  <li key={bi}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        );

      case 'key-value':
        return (
          <div
            key={block.key}
            data-fmeasure-key={block.key}
            className="mb-0.5"
            style={{ fontSize: `${smallPx}px`, lineHeight: 1.38 }}
          >
            {headingNode}
            <strong>{item.label}</strong> {item.value}
          </div>
        );

      case 'paragraph':
        return (
          <div key={block.key} data-fmeasure-key={block.key} className="mb-1.5">
            {headingNode}
            {item.text ? (
              <p
                style={{
                  fontSize: `${bodyPx}px`,
                  lineHeight: 1.38,
                  fontWeight: item.bold ? 700 : 400,
                  fontStyle: item.italic ? 'italic' : 'normal',
                }}
              >
                {item.text}
              </p>
            ) : null}
          </div>
        );
    }
  };

  const renderPage = (pageIdx: number) => {
    const outerStyle: CSSProperties = {
      width: `${Math.round(A4_WIDTH_PT * effectiveScale)}px`,
      height: `${Math.round(A4_HEIGHT_PT * effectiveScale)}px`,
    };
    const surfaceStyle: CSSProperties = {
      width: `${A4_WIDTH_PT}px`,
      height: `${A4_HEIGHT_PT}px`,
      padding: `${style.marginTop}px ${style.marginRight}px ${style.marginBottom}px ${style.marginLeft}px`,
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
            data-preview-mode="latex"
            className="a4-paper bg-paper text-on-paper rounded-sm overflow-hidden box-border"
            style={surfaceStyle}
          >
            {doc.isTwoColumn ? (
              <div className="h-full flex flex-col">
                {pageIdx === 0 && doc.leftSections.length > 0 && doc.headerLines.length > 0
                  ? renderHeader()
                  : null}
                <div
                  className="flex-1 grid"
                  style={{
                    gridTemplateColumns: `${leftWidth}px ${rightWidth}px`,
                    columnGap: `${colGap}px`,
                  }}
                >
                  <div className="min-w-0 flex flex-col">
                    {leftPage.map((b, i) => renderFaithfulBlock(b, i))}
                  </div>
                  <div className="min-w-0 flex flex-col">
                    {rightPage.map((b, i) => renderFaithfulBlock(b, i))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col">
                {singlePage.map((b, i) => renderFaithfulBlock(b, i))}
              </div>
            )}
          </article>
        </div>

        <span className="print:hidden font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          Page {pageIdx + 1} of {pageCount}
        </span>
      </div>
    );
  };

  return (
    <div ref={containerRef} id="a4-sheet" className="w-full flex flex-col items-center gap-5">
      <div
        ref={measureRef}
        aria-hidden="true"
        className="fixed top-0 pointer-events-none opacity-0 bg-paper text-on-paper box-border"
        style={{ left: '-99999px', width: `${A4_WIDTH_PT}px`, fontFamily: fontStack }}
      >
        {doc.isTwoColumn ? (
          <>
            {doc.leftSections.length > 0 && doc.headerLines.length > 0 ? (
              <div data-fmeasure-two-col-header="true" style={{ width: `${innerWidth}px` }}>
                {renderHeader()}
              </div>
            ) : null}
            <div style={{ width: `${leftWidth}px` }}>
              {leftBlocks.map((b, i) => renderFaithfulBlock(b, i))}
            </div>
            <div style={{ width: `${rightWidth}px` }}>
              {rightBlocks.map((b, i) => renderFaithfulBlock(b, i))}
            </div>
          </>
        ) : (
          <div style={{ width: `${innerWidth}px` }}>
            {singleBlocks.map((b, i) => renderFaithfulBlock(b, i))}
          </div>
        )}
      </div>

      {Array.from({ length: pageCount }, (_, i) => renderPage(i))}
    </div>
  );
});

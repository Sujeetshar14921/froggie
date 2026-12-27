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
import { getTemplateMeta, getTemplateStyleFlags } from '../../constants/templates';
import type {
  BuiltinSectionId,
  ProjectFile,
  ResumeFormValues,
  SectionId,
  TemplateId,
  TemplateMeta,
} from '../../types/resume';
import { cn } from '../../utils/cn';
import { resolveAvatarPhotoUrl } from '../../utils/latexProject';
import { sanitizeLatexHrefUrl } from '../../utils/latexRichText';
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  buildDocumentBlocks,
  getA4PageMetrics,
  type ResumeLayoutBlock,
} from '../../utils/resumeLayout';
import { getSectionDisplayLabel } from '../../utils/sectionStatus';
import { LatexFaithfulSheet } from './LatexFaithfulSheet';
import { useFontsReady, usePageScale } from './usePageScale';

interface A4PreviewSheetProps {
  data: ResumeFormValues;
  sectionOrder: SectionId[];
  sectionLabels?: Partial<Record<BuiltinSectionId, string>>;
  template: TemplateId;
  templateMeta?: TemplateMeta;
  latexSource?: string;
  projectFiles?: ProjectFile[];
  zoom?: number;
  onPageCountChange?: (count: number) => void;
  /** Gallery mode: first page only, fitted to width. */
  thumbnail?: boolean;
}

const NO_LABELS: Partial<Record<BuiltinSectionId, string>> = {};
const NO_FILES: ProjectFile[] = [];

function hasCustomStructuralLatex(latexSource?: string, projectFiles?: ProjectFile[]): boolean {
  if (!latexSource?.trim()) return false;
  if ((projectFiles ?? []).some((f) => /\.(cls|sty|def|lco)$/i.test(f.path))) {
    return true;
  }
  if (
    /\\begin\{(?:tabular\*?|tabularx|longtable|paracol|multicols|tcolorbox)\}|\\includegraphics|\\(?:cvitem|cvline|cvdoubleitem|cventry|datedsubsection|datedline|makecvtitle|makecvheader|newpage|pagebreak|clearpage)\b/.test(
      latexSource,
    )
  ) {
    return true;
  }
  const bodyIdx = latexSource.indexOf('\\begin{document}');
  const bodySlice = bodyIdx >= 0 ? latexSource.slice(bodyIdx) : latexSource;
  return /\\section\*?\{[\s\S]*\\begin\{minipage\}/.test(bodySlice);
}

function renderClickableUrls(text: string, linkColor: string): ReactNode {
  if (!text || !/(?:https?:\/\/|mailto:|www\.)/i.test(text)) return text;
  const rx = /(https?:\/\/[^\s<>()]+|mailto:[^\s<>()]+|www\.[^\s<>()]+\.[^\s<>()]+)/gi;
  const out: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;
  while ((match = rx.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const safeUrl = sanitizeLatexHrefUrl(match[0]);
    if (safeUrl) {
      out.push(
        <a
          key={`u-${keyIdx++}`}
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:opacity-75"
          style={{ color: linkColor }}
        >
          {match[0]}
        </a>,
      );
    } else {
      out.push(match[0]);
    }
    last = rx.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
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

/** Smallest piece that can move to the next page: a heading, an entry title, one bullet. */
interface Unit {
  key: string;
  node: ReactNode;
  gap: number;
  secId?: SectionId;
  isHeading?: boolean;
  keepWithNext?: boolean;
}

/** A measured unit, or a repeated "(cont.)" heading at the top of a page. */
type Slot = { unit: number } | { cont: SectionId };

function paginate(units: Unit[], heights: number[], firstMax: number, max: number): Slot[][] {
  const pages: Slot[][] = [[]];
  let used = 0;
  const headingHeight = (secId: SectionId) =>
    heights[units.findIndex((u) => u.isHeading && u.secId === secId)] ?? 0;

  for (let start = 0; start < units.length;) {
    let end = start;
    while (units[end].keepWithNext && end < units.length - 1) end += 1;
    let needed = -units[end].gap; // trailing space may hang off the page
    for (let i = start; i <= end; i += 1) needed += heights[i];

    const limit = pages.length === 1 ? firstMax : max;
    if (pages[pages.length - 1].length > 0 && used + needed > limit) {
      pages.push([]);
      used = 0;
      const { secId, isHeading } = units[start];
      if (secId && !isHeading) {
        pages[pages.length - 1].push({ cont: secId });
        used = headingHeight(secId);
      }
    }
    for (let i = start; i <= end; i += 1) {
      pages[pages.length - 1].push({ unit: i });
      used += heights[i];
    }
    start = end + 1;
  }
  return pages;
}

const splitLines = (text = '') =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

export const A4PreviewSheet = memo(function A4PreviewSheet({
  data,
  sectionOrder,
  sectionLabels = NO_LABELS,
  template,
  templateMeta: propMeta,
  latexSource,
  projectFiles = NO_FILES,
  zoom = 95,
  onPageCountChange,
  thumbnail = false,
}: A4PreviewSheetProps) {
  const [containerRef, effectiveScale] = usePageScale(zoom, thumbnail);
  useFontsReady(); // re-renders, and so re-measures, once web fonts load
  const measureRef = useRef<HTMLDivElement>(null);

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
  const effectivePhotoUrl = useMemo(
    () => resolveAvatarPhotoUrl(projectFiles, personal.photoUrl),
    [projectFiles, personal.photoUrl],
  );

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

  const linkColor = accent !== '#171D16' ? accent : '#1D4ED8';

  const renderContactLine = (onDark = false) => {
    const colorHex = onDark ? '#FFFFFF' : linkColor;
    const parts: ReactNode[] = [];
    const pushItem = (node: ReactNode, key: string) => {
      if (parts.length > 0) {
        parts.push(
          <span key={`sep-${key}`} className="mx-1.5 opacity-70" aria-hidden="true">
            •
          </span>,
        );
      }
      parts.push(<span key={key}>{node}</span>);
    };
    if (personal.email) {
      pushItem(
        <a
          href={`mailto:${personal.email}`}
          className="underline underline-offset-2 hover:opacity-80"
          style={{ color: colorHex }}
        >
          {personal.email}
        </a>,
        'email',
      );
    }
    if (personal.phone) pushItem(personal.phone, 'phone');
    if (personal.location) pushItem(personal.location, 'loc');
    links.forEach((l, i) => {
      const safe = sanitizeLatexHrefUrl(l.url || l.label);
      const label = l.label || l.url;
      if (!label) return;
      pushItem(
        safe ? (
          <a
            href={safe}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:opacity-80"
            style={{ color: colorHex }}
          >
            {label}
          </a>
        ) : (
          label
        ),
        `lnk-${i}`,
      );
    });
    return parts;
  };

  const { isTwoCol, singleBlocks, leftBlocks, rightBlocks } = useMemo(
    () => buildDocumentBlocks({ template, sectionOrder, data }),
    [template, sectionOrder, data],
  );

  const singleBodyBlocks = useMemo(
    () => (isFullBleedSingleHeader ? singleBlocks.filter((b) => b.kind !== 'header') : singleBlocks),
    [isFullBleedSingleHeader, singleBlocks],
  );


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
            <p className="text-[8.8px] text-white/90 mt-1.5 break-words">{renderContactLine(true)}</p>
          </div>
          {meta.supportsPhoto ? (
            <AvatarBadge
              photoUrl={effectivePhotoUrl}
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
            <p className="text-[8.8px] text-slate-600 mt-1.5 break-words">{renderContactLine(false)}</p>
          </div>
          {meta.supportsPhoto ? (
            <AvatarBadge
              photoUrl={effectivePhotoUrl}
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
          <p className="text-[8.8px] text-slate-600 mt-1 break-words">{renderContactLine(false)}</p>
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
        <p className="text-[8.8px] text-slate-600 mt-1 break-words">{renderContactLine(false)}</p>
      </header>
    );
  };

  const renderHeaderBlock = (block: ResumeLayoutBlock): ReactNode => {
    const mutedClass = isDarkSidebar && block.kind === 'sidebar-header' ? 'text-white/85' : 'text-slate-600';
    if (block.kind === 'header') {
      return (
        <div>
          {renderStandardSingleHeader()}
        </div>
      );
    }

    if (block.kind === 'sidebar-header') {
      return (
        <div className="mb-4">
          {meta.supportsPhoto ? (
            <div className="flex justify-center mb-3.5 pt-1">
              <AvatarBadge
                photoUrl={effectivePhotoUrl}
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
            {personal.email ? (
              <a
                href={`mailto:${personal.email}`}
                className={cn(mutedClass, 'underline underline-offset-2 hover:opacity-80')}
              >
                {personal.email}
              </a>
            ) : null}
            {personal.phone ? <span className={mutedClass}>{personal.phone}</span> : null}
            {personal.location ? <span className={mutedClass}>{personal.location}</span> : null}
            {links.map((l, idx) => {
              const safe = sanitizeLatexHrefUrl(l.url || l.label);
              return safe ? (
                <a
                  key={idx}
                  href={safe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(mutedClass, 'underline underline-offset-2 hover:opacity-80')}
                >
                  {l.label || l.url}
                </a>
              ) : (
                <span key={idx} className={mutedClass}>
                  {l.label}
                </span>
              );
            })}
          </div>
        </div>
      );
    }

    if (block.kind === 'main-header') {
      return (
        <div>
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

    return null;
  };

  const toUnits = (blocks: ResumeLayoutBlock[], onDark = false): Unit[] => {
    const units: Unit[] = [];
    const body = isCompact ? 'text-[9px]' : 'text-[9.5px]';
    const small = isCompact ? 'text-[8.5px]' : 'text-[9px]';
    const muted = onDark ? 'text-white/85' : 'text-slate-600';
    const strong = onDark ? 'text-white' : 'text-slate-900';
    const text = onDark ? 'text-white/95' : 'text-slate-700';
    const link = onDark ? '#FFFFFF' : linkColor;
    let section: SectionId | undefined;

    const add = (key: string, node: ReactNode, gap = 0, keepWithNext = false) =>
      units.push({ key, node, gap, keepWithNext, secId: section });

    const endSection = () => {
      const last = units[units.length - 1];
      if (last?.secId) last.gap = 12;
    };

    const startSection = (secId: SectionId) => {
      if (section === secId) return;
      endSection();
      section = secId;
      units.push({
        key: `h-${secId}`,
        node: renderSectionHeading(secId, { onDark, headingHex: accent }),
        gap: 0,
        secId,
        isHeading: true,
        keepWithNext: true,
      });
    };

    const addBullet = (key: string, line: string) =>
      add(
        key,
        <div className={cn('pl-2.5 flex items-start gap-1.5 leading-[1.38]', small, text)}>
          <span aria-hidden="true">•</span>
          <span className="min-w-0">{renderClickableUrls(line.replace(/^[•-]\s*/, ''), link)}</span>
        </div>,
        2,
      );

    const addEntry = (key: string, title: ReactNode, bullets: string[]) => {
      add(`${key}-title`, title, 2, bullets.length > 0);
      bullets.forEach((line, i) => addBullet(`${key}-${i}`, line));
      units[units.length - 1].gap = 9;
    };

    const row = (left: ReactNode, right: ReactNode) => (
      <div className={cn('flex justify-between font-semibold gap-2', body)}>
        <span className={cn('min-w-0', strong)}>{left}</span>
        <span className={cn('shrink-0 max-w-[45%] text-right font-normal', muted)}>{right}</span>
      </div>
    );

    for (const block of blocks) {
      if (block.kind === 'header' || block.kind === 'sidebar-header' || block.kind === 'main-header') {
        add(block.key, renderHeaderBlock(block));
        continue;
      }

      startSection(block.secId);

      if (block.kind === 'custom-line') {
        if (block.isBullet) addBullet(block.key, block.text);
        else {
          add(
            block.key,
            <p className={cn(body, 'font-semibold leading-[1.38]')}>
              {renderClickableUrls(block.text, link)}
            </p>,
            3,
            true,
          );
        }
        continue;
      }

      if (block.kind === 'section-full') {
        if (block.secId === 'summary') {
          add(block.key, <p className={cn(body, 'leading-[1.42]', text)}>{summary}</p>);
        } else if (block.secId === 'skills') {
          const rows = [
            ['Languages', skills.languages],
            ['Frameworks', skills.frameworks],
            ['Tools', skills.tools],
          ];
          rows.forEach(([label, value]) => {
            if (!value) return;
            add(
              `${block.key}-${label}`,
              <div className={cn(small, 'leading-[1.42]', muted)}>
                <strong className={strong}>{label}:</strong> {value}
              </div>,
              2,
            );
          });
        } else {
          const item = custom.find((c) => `custom:${c.id}` === block.secId);
          splitLines(item?.items).forEach((line, i) =>
            add(
              `${block.key}-${i}`,
              <p className={cn(body, 'leading-[1.42]', muted)}>{renderClickableUrls(line, link)}</p>,
            ),
          );
        }
        continue;
      }

      switch (block.secId) {
        case 'education': {
          const edu = education[block.itemIndex];
          if (!edu) break;
          add(
            block.key,
            <>
              {row(edu.school, edu.period)}
              <div className={cn('flex justify-between gap-2 mt-0.5', small, muted)}>
                <span className="min-w-0">{edu.degree}</span>
                {edu.gpa ? <span className="shrink-0">GPA: {edu.gpa}</span> : null}
              </div>
            </>,
            9,
          );
          break;
        }
        case 'experience': {
          const exp = experience[block.itemIndex];
          if (!exp) break;
          const title = exp.company ? `${exp.role} — ${exp.company}` : exp.role;
          addEntry(block.key, row(title, exp.period), splitLines(exp.bullets));
          break;
        }
        case 'projects': {
          const proj = projects[block.itemIndex];
          if (!proj) break;
          const url = proj.link ? sanitizeLatexHrefUrl(proj.link) : '';
          const name = url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:opacity-80"
              style={{ color: link }}
            >
              {proj.name}
            </a>
          ) : (
            proj.name
          );
          addEntry(block.key, row(name, proj.stack), splitLines(proj.bullets));
          break;
        }
        case 'certifications': {
          const cert = certifications[block.itemIndex];
          if (!cert) break;
          add(
            block.key,
            <div className={cn(small, muted)}>
              <strong className={strong}>{cert.name}</strong>
              {cert.issuer ? ` — ${cert.issuer}` : ''}
              {cert.year ? ` (${cert.year})` : ''}
            </div>,
            5,
          );
          break;
        }
        case 'achievements': {
          const ach = achievements[block.itemIndex];
          if (!ach) break;
          add(
            block.key,
            <div className={cn(small, muted)}>
              <strong className={strong}>{ach.title}</strong>
              {ach.detail ? ` — ${ach.detail}` : ''}
            </div>,
            5,
          );
          break;
        }
      }
    }
    endSection();
    return units;
  };

  const mainUnits = toUnits(isTwoCol ? rightBlocks : singleBodyBlocks);
  const sideUnits = isTwoCol ? toUnits(leftBlocks, isDarkSidebar) : [];

  // flow-root keeps child margins inside the box, so measured height equals rendered height.
  const unitBox = (unit: Unit, key: string = unit.key) => (
    <div key={key} className="flow-root min-w-0 break-words" style={{ paddingBottom: unit.gap }}>
      {unit.node}
    </div>
  );

  const renderSlots = (slots: Slot[] | undefined, units: Unit[], onDark = false) =>
    slots?.map((slot) => {
      if ('unit' in slot) return units[slot.unit] ? unitBox(units[slot.unit]) : null;
      return (
        <div key={`cont-${slot.cont}`} className="flow-root">
          {renderSectionHeading(slot.cont, { onDark, headingHex: accent, continued: true })}
        </div>
      );
    });

  const headerRef = useRef<HTMLDivElement>(null);
  const sideMeasureRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<{ main: Slot[][]; side: Slot[][] }>({ main: [], side: [] });

  const pad = metrics.margin;
  const mainWidth = isTwoCol ? metrics.rightColWidth - 48 : A4_WIDTH_PT - pad * 2;

  // Runs after every render (text, template, fonts); state only changes when page breaks do.
  useLayoutEffect(() => {
    const measure = (root: HTMLDivElement | null) =>
      Array.from(root?.children ?? [], (el) => (el as HTMLElement).offsetHeight);
    if (!measureRef.current) return;

    const max = A4_HEIGHT_PT - (isTwoCol ? 48 : pad * 2);
    const headerH = headerRef.current?.offsetHeight ?? 0;
    const firstMax = !isTwoCol && isFullBleedSingleHeader ? A4_HEIGHT_PT - headerH - 16 - pad : max;
    const next = {
      main: paginate(mainUnits, measure(measureRef.current), firstMax, max),
      side: paginate(sideUnits, measure(sideMeasureRef.current), max, max),
    };
    setPages((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });

  const pageCount = Math.max(1, pages.main.length, pages.side.length);

  useEffect(() => {
    onPageCountChange?.(pageCount);
  }, [pageCount, onPageCountChange]);

  const renderPageFrame = (pageIndex: number) => {
    const outerStyle: CSSProperties = {
      width: `${Math.round(A4_WIDTH_PT * effectiveScale)}px`,
      height: `${Math.round(A4_HEIGHT_PT * effectiveScale)}px`,
    };

    const usesZeroOuterPad = isTwoCol || (isFullBleedSingleHeader && pageIndex === 0);

    const pageSurfaceStyle: CSSProperties = {
      width: `${A4_WIDTH_PT}px`,
      height: `${A4_HEIGHT_PT}px`,
      padding: usesZeroOuterPad ? 0 : `${pad}px`,
      transform: `scale(${effectiveScale})`,
      transformOrigin: 'top left',
      fontFamily: pageFontFamily,
    };


    return (
      <div key={pageIndex} className="flex flex-col items-center gap-1.5 shrink-0">
        <div style={outerStyle} className="relative shrink-0">
          <article
            data-a4-page={pageIndex + 1}
            className="a4-paper bg-white text-slate-900 rounded-sm overflow-hidden box-border flex flex-col"
            style={pageSurfaceStyle}
          >
            {isTwoCol ? (
              // The same grid on every page, so text keeps the width it was measured at.
              <div
                className="h-full grid items-stretch"
                style={{ gridTemplateColumns: `${metrics.leftColWidth}px ${metrics.rightColWidth}px` }}
              >
                <aside
                  className="min-w-0 px-5 py-6"
                  style={{
                    backgroundColor: isDarkSidebar ? accent : secondary,
                    color: isDarkSidebar ? '#FFFFFF' : '#0F172A',
                    borderRight: !isDarkSidebar ? `1px solid ${accent}28` : undefined,
                  }}
                >
                  {renderSlots(pages.side[pageIndex], sideUnits, isDarkSidebar)}
                </aside>
                <div className="min-w-0 px-6 py-6">{renderSlots(pages.main[pageIndex], mainUnits)}</div>
              </div>
            ) : isFullBleedSingleHeader && pageIndex === 0 ? (
              <>
                {renderFullBleedSingleHeader()}
                <div style={{ padding: `16px ${pad}px ${pad}px` }}>
                  {renderSlots(pages.main[0], mainUnits)}
                </div>
              </>
            ) : (
              <div>{renderSlots(pages.main[pageIndex], mainUnits)}</div>
            )}
          </article>
        </div>

        {thumbnail ? null : (
          <span className="print:hidden font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Page {pageIndex + 1} of {pageCount}
          </span>
        )}
      </div>
    );
  };

  const useFaithfulTemplateHybrid = Boolean(
    latexSource &&
    (hasCustomStructuralLatex(latexSource, projectFiles) ||
      (education.length === 0 &&
        experience.length === 0 &&
        projects.length === 0 &&
        custom.length === 0 &&
        summary.trim().length === 0 &&
        /\\(?:section|subsection|begin\{)/.test(latexSource))),
  );

  if (useFaithfulTemplateHybrid && latexSource) {
    return (
      <LatexFaithfulSheet
        latexSource={latexSource}
        projectFiles={projectFiles}
        photoUrl={effectivePhotoUrl}
        templateTheme={{ template, meta }}
        zoom={zoom}
        onPageCountChange={onPageCountChange}
        thumbnail={thumbnail}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      id={thumbnail ? undefined : 'a4-sheet'}
      className="w-full flex flex-col items-center gap-5"
    >
      {/* Offscreen copies at the exact column widths, used only to measure heights */}
      <div
        aria-hidden="true"
        className="fixed top-0 pointer-events-none invisible bg-white text-slate-900"
        style={{ left: -99999, fontFamily: pageFontFamily }}
      >
        <div ref={measureRef} style={{ width: mainWidth }}>
          {mainUnits.map((u) => unitBox(u))}
        </div>
        {isTwoCol ? (
          <div ref={sideMeasureRef} style={{ width: metrics.leftColWidth - 40 }}>
            {sideUnits.map((u) => unitBox(u))}
          </div>
        ) : isFullBleedSingleHeader ? (
          <div ref={headerRef} style={{ width: A4_WIDTH_PT }}>
            {renderFullBleedSingleHeader()}
          </div>
        ) : null}
      </div>

      {Array.from({ length: thumbnail ? 1 : pageCount }, (_, pageIdx) => renderPageFrame(pageIdx))}
    </div>
  );
});
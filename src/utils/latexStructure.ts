import { getTemplateStyleFlags } from '../constants/templates';
import type { TemplateId, TemplateMeta } from '../types/resume';
import {
  cleanLatexText,
  extractSectionsFromBody,
  isEscapedAt,
  readBracedArg,
  readCommandChainArgs,
  stripEnvironmentBeginTags,
  stripLatexComments,
} from './latexGenerator';
import {
  extractLatexColorMap,
  expandLatexUserMacros,
  parseLatexInlineRuns,
  runsToPlainText,
  type LatexInlineRun,
} from './latexRichText';
import { getA4PageMetrics } from './resumeLayout';

export type LatexTextAlign = 'left' | 'center' | 'right';
export type LatexFontFamily = 'serif' | 'sans';

export interface LatexStyleConfig {
  fontFamily: LatexFontFamily;
  baseFontPt: number;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  accentHex: string;
  linkHex: string;
  colorMap: Record<string, string>;
  sectionRule: boolean;
  sectionSmallCaps: boolean;
  sectionUppercase: boolean;
  sectionCentered: boolean;
  headerAlign: LatexTextAlign;
}

export interface LatexHeaderLine {
  isName: boolean;
  sizePt: number;
  bold: boolean;
  italic: boolean;
  smallCaps: boolean;
  align: LatexTextAlign;
  text: string;
  runs: LatexInlineRun[];
  leftText?: string;
  leftRuns?: LatexInlineRun[];
  rightText?: string;
  rightRuns?: LatexInlineRun[];
}

export interface LatexTableCell {
  text: string;
  runs: LatexInlineRun[];
  align: LatexTextAlign;
}

export interface LatexTableRow {
  cells: LatexTableCell[];
  topRule?: boolean;
  bottomRule?: boolean;
}

export type LatexSectionBlockItem =
  | {
      kind: 'subheading4';
      topLeft: string;
      topRight: string;
      bottomLeft: string;
      bottomRight: string;
      topLeftRuns?: LatexInlineRun[];
      topRightRuns?: LatexInlineRun[];
      bottomLeftRuns?: LatexInlineRun[];
      bottomRightRuns?: LatexInlineRun[];
      bullets: string[];
      bulletRuns?: LatexInlineRun[][];
      bulletLevels?: number[];
      numbered: boolean;
    }
  | {
      kind: 'heading2col';
      leftText: string;
      rightText: string;
      subtitleLeft?: string;
      subtitleRight?: string;
      leftRuns?: LatexInlineRun[];
      rightRuns?: LatexInlineRun[];
      subtitleLeftRuns?: LatexInlineRun[];
      subtitleRightRuns?: LatexInlineRun[];
      bullets: string[];
      bulletRuns?: LatexInlineRun[][];
      bulletLevels?: number[];
      numbered: boolean;
    }
  | {
      kind: 'bullets';
      bullets: string[];
      bulletRuns?: LatexInlineRun[][];
      bulletLevels?: number[];
      numbered: boolean;
    }
  | {
      kind: 'key-value';
      label: string;
      value: string;
      labelRuns?: LatexInlineRun[];
      valueRuns?: LatexInlineRun[];
    }
  | {
      kind: 'paragraph';
      text: string;
      runs?: LatexInlineRun[];
      align?: LatexTextAlign;
      bold?: boolean;
      italic?: boolean;
      boxed?: boolean;
      bgHex?: string;
    }
  | {
      kind: 'subsection';
      title: string;
      runs?: LatexInlineRun[];
      level: 2 | 3;
    }
  | {
      kind: 'table';
      colAligns: LatexTextAlign[];
      colWidthsPct?: number[];
      rows: LatexTableRow[];
      hasVerticalBorders?: boolean;
      fullWidth?: boolean;
    }
  | {
      kind: 'columns';
      ratios: number[];
      columns: LatexSectionBlockItem[][];
    }
  | {
      kind: 'image';
      srcPath: string;
      widthFraction?: number;
      align: LatexTextAlign;
    }
  | {
      kind: 'spacer';
      heightPt: number;
    }
  | { kind: 'rule' }
  | { kind: 'pagebreak' };

export interface LatexStructuredSection {
  id: string;
  heading: string;
  items: LatexSectionBlockItem[];
}

export interface LatexHeaderImage {
  srcPath: string;
  widthFraction: number;
  isPlaceholder?: boolean;
}

export interface LatexStructuredDoc {
  style: LatexStyleConfig;
  headerLines: LatexHeaderLine[];
  headerImage?: LatexHeaderImage;
  isTwoColumn: boolean;
  leftColumnWidthRatio: number;
  singleSections: LatexStructuredSection[];
  leftSections: LatexStructuredSection[];
  rightSections: LatexStructuredSection[];
}

function parseDimToPt(rawDim: string, referencePt = 500): number | null {
  const m = rawDim.trim().match(/^(-?[0-9]+(?:\.[0-9]+)?)\s*(in|pt|cm|mm|em|ex|\\textwidth|\\linewidth|\\columnwidth)?/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  if (!Number.isFinite(val)) return null;
  const unit = (m[2] ?? 'pt').toLowerCase();
  const pt =
    unit === 'in'
      ? val * 72
      : unit === 'cm'
        ? val * 28.346
        : unit === 'mm'
          ? val * 2.835
          : unit === 'em'
            ? val * 10
            : unit === 'ex'
              ? val * 5
              : unit === '\\textwidth' || unit === '\\linewidth' || unit === '\\columnwidth'
                ? val * referencePt
                : val;
  return pt;
}

function parseMarginPt(rawDim: string): number | null {
  const pt = parseDimToPt(rawDim);
  if (pt === null || pt <= 0) return null;
  return Math.max(18, Math.min(76, Math.round(pt)));
}

function parseStyleFromPreamble(preamble: string, fullDoc: string): LatexStyleConfig {
  const cleanPreamble = stripLatexComments(preamble);
  const cleanFull = stripLatexComments(fullDoc);
  const colorMap = extractLatexColorMap(cleanFull);

  // Base font size from \documentclass[11pt,...]{article}
  const docClassMatch = cleanPreamble.match(/\\documentclass(?:\[([^\]]*)\])?/);
  const docOpts = docClassMatch?.[1] ?? '';
  const sizeMatch = docOpts.match(/\b(8|9|10|11|12)pt\b/);
  const baseFontPt = sizeMatch ? parseInt(sizeMatch[1], 10) : 10;

  // Font family: default article/lmodern is classic serif; helvet/sfdefault/lato/roboto switches to sans
  const usesSans =
    /\\usepackage(?:\[[^\]]*\])?\{(?:helvet|tgheros|roboto|lato|inter|raleway|sourcesanspro|opensans|carlito|dejavusans|montserrat|fira|cantarell)\}/i.test(
      cleanPreamble,
    ) ||
    /\\renewcommand\{\\familydefault\}\{\\sfdefault\}/.test(cleanPreamble) ||
    /\\(?:setmainfont|setsansfont)\{[^}]*(?:sans|inter|roboto|lato|arial|helvetica|open sans|calibri|fira|source sans)/i.test(
      cleanPreamble,
    );
  const fontFamily: LatexFontFamily = usesSans ? 'sans' : 'serif';

  // Geometry / page margins
  let marginTop = 40;
  let marginRight = 40;
  let marginBottom = 40;
  let marginLeft = 40;

  if (/\\usepackage(?:\[[^\]]*\])?\{fullpage\}/.test(cleanPreamble)) {
    marginTop = marginRight = marginBottom = marginLeft = 36;
  }

  const geomMatch =
    cleanPreamble.match(/\\usepackage\[([^\]]*)\]\{geometry\}/) ??
    cleanPreamble.match(/\\geometry\{([^}]*)\}/);
  if (geomMatch?.[1]) {
    const opts = geomMatch[1];
    const allM = opts.match(/\bmargin\s*=\s*([^,\]]+)/);
    if (allM?.[1]) {
      const parsed = parseMarginPt(allM[1]);
      if (parsed) marginTop = marginRight = marginBottom = marginLeft = parsed;
    }
    const hM = opts.match(/\bhmargin\s*=\s*([^,\]]+)/);
    if (hM?.[1]) {
      const parsed = parseMarginPt(hM[1]);
      if (parsed) marginLeft = marginRight = parsed;
    }
    const vM = opts.match(/\bvmargin\s*=\s*([^,\]]+)/);
    if (vM?.[1]) {
      const parsed = parseMarginPt(vM[1]);
      if (parsed) marginTop = marginBottom = parsed;
    }
    const sides: Array<[RegExp, (pt: number) => void]> = [
      [/\btop\s*=\s*([^,\]]+)/, (pt) => (marginTop = pt)],
      [/\bright\s*=\s*([^,\]]+)/, (pt) => (marginRight = pt)],
      [/\bbottom\s*=\s*([^,\]]+)/, (pt) => (marginBottom = pt)],
      [/\bleft\s*=\s*([^,\]]+)/, (pt) => (marginLeft = pt)],
    ];
    for (const [rx, apply] of sides) {
      const m = opts.match(rx);
      if (m?.[1]) {
        const pt = parseMarginPt(m[1]);
        if (pt) apply(pt);
      }
    }
  }

  // Accent color: look for custom \definecolor in document or explicit \color/\textcolor in titleformat
  let accentHex = '#111827';
  const customColorDefMatch = cleanFull.match(/\\definecolor\{([^}]+)\}/);
  if (customColorDefMatch?.[1]) {
    const key = customColorDefMatch[1].trim().toLowerCase();
    if (colorMap[key]) accentHex = colorMap[key];
  } else {
    const namedColorMatch = cleanFull.match(/\\(?:color|textcolor)\{([^}]+)\}/);
    const key = namedColorMatch?.[1]?.trim().toLowerCase() ?? '';
    if (colorMap[key]) {
      accentHex = colorMap[key];
    }
  }

  // Link color from \hypersetup{urlcolor=...} or accent fallback
  let linkHex = '#1D4ED8';
  const hyperSetupMatch = cleanFull.match(/\\hypersetup\{([^}]*)\}/);
  const hyperOpts = hyperSetupMatch?.[1] ?? '';
  const urlColorMatch =
    hyperOpts.match(/\burlcolor\s*=\s*([^,\s}]+)/i) ??
    hyperOpts.match(/\blinkcolor\s*=\s*([^,\s}]+)/i);
  if (urlColorMatch?.[1]) {
    const resolvedLink = colorMap[urlColorMatch[1].trim().toLowerCase()];
    if (resolvedLink) linkHex = resolvedLink;
  } else if (accentHex !== '#111827') {
    linkHex = accentHex;
  }

  // Section style cues from \titleformat{\section} or document body
  const titleFormatMatch = cleanPreamble.match(/\\titleformat\{\\section\}[\s\S]*?(?=\n\\|\n\s*$|$)/);
  const tfText = titleFormatMatch?.[0] ?? '';
  const sectionRule = /\\(?:titlerule|hrule|underline|rule|titleformat)/.test(cleanFull);
  const sectionSmallCaps = /\\(?:scshape|textsc)/.test(tfText);
  const sectionUppercase = /\\(?:MakeUppercase|MakeTextUppercase|uppercase)/.test(tfText);
  const sectionCentered = /\\(?:centering|centerline)/.test(tfText);

  let headerAlign: LatexTextAlign = 'left';
  if (/\\begin\{center\}/.test(cleanFull.slice(0, 1400))) headerAlign = 'center';
  else if (/\\begin\{flushright\}/.test(cleanFull.slice(0, 1400))) headerAlign = 'right';
  else if (/\\begin\{flushleft\}/.test(cleanFull.slice(0, 1400))) headerAlign = 'left';

  return {
    fontFamily,
    baseFontPt,
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    accentHex,
    linkHex,
    colorMap,
    sectionRule,
    sectionSmallCaps,
    sectionUppercase,
    sectionCentered,
    headerAlign,
  };
}

function splitTopLevelOutsideBraces(raw: string, delimiterRegex: RegExp): string[] {
  const parts: string[] = [];
  let braceDepth = 0;
  let lastIdx = 0;

  for (let i = 0; i < raw.length; i += 1) {
    if (isEscapedAt(raw, i)) continue;
    const ch = raw[i];
    if (ch === '{') {
      braceDepth += 1;
      continue;
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth -= 1;
      continue;
    }
    if (braceDepth === 0) {
      delimiterRegex.lastIndex = i;
      const m = delimiterRegex.exec(raw);
      if (m && m.index === i) {
        parts.push(raw.slice(lastIdx, i));
        lastIdx = i + m[0].length;
        i = Math.max(i, lastIdx - 1);
      }
    }
  }
  parts.push(raw.slice(lastIdx));
  return parts;
}

function extractMatchingEnvironmentBlock(
  source: string,
  startIdx: number,
  envName: string,
): { optionsText: string; specText: string; innerBody: string; endIdx: number } | null {
  const beginTag = `\\begin{${envName}}`;
  let cursor = startIdx + beginTag.length;

  let optionsText = '';
  while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
  if (source[cursor] === '[') {
    let bDepth = 0;
    const optStart = cursor + 1;
    for (let i = cursor; i < source.length; i += 1) {
      if (isEscapedAt(source, i)) continue;
      if (source[i] === '[') bDepth += 1;
      else if (source[i] === ']') {
        bDepth -= 1;
        if (bDepth === 0) {
          optionsText = source.slice(optStart, i);
          cursor = i + 1;
          break;
        }
      }
    }
  }

  let specText = '';
  if (envName === 'tabular*' || envName === 'tabularx') {
    const widthArg = readBracedArg(source, cursor, false);
    if (widthArg) {
      specText = widthArg.value;
      cursor = widthArg.nextIndex;
    }
    while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
    if (source[cursor] === '[') {
      let bDepth = 0;
      for (let i = cursor; i < source.length; i += 1) {
        if (isEscapedAt(source, i)) continue;
        if (source[i] === '[') bDepth += 1;
        else if (source[i] === ']') {
          bDepth -= 1;
          if (bDepth === 0) {
            cursor = i + 1;
            break;
          }
        }
      }
    }
    const alignArg = readBracedArg(source, cursor, false);
    if (alignArg) {
      specText = `${specText}::${alignArg.value}`;
      cursor = alignArg.nextIndex;
    }
  } else if (
    envName === 'tabular' ||
    envName === 'longtable' ||
    envName === 'array' ||
    envName === 'minipage' ||
    envName === 'multicols' ||
    envName === 'paracol'
  ) {
    const arg = readBracedArg(source, cursor, false);
    if (arg) {
      specText = arg.value;
      cursor = arg.nextIndex;
    }
  }

  const bodyStart = cursor;
  let envDepth = 1;
  const openToken = new RegExp(`\\\\begin\\{${envName.replace('*', '\\*')}\\}`, 'g');
  const closeToken = new RegExp(`\\\\end\\{${envName.replace('*', '\\*')}\\}`, 'g');
  const combined = new RegExp(
    `\\\\(begin|end)\\{${envName.replace('*', '\\*')}\\}`,
    'g',
  );
  combined.lastIndex = bodyStart;
  void openToken;
  void closeToken;

  let m: RegExpExecArray | null;
  while ((m = combined.exec(source)) !== null) {
    if (m[1] === 'begin') envDepth += 1;
    else envDepth -= 1;
    if (envDepth === 0) {
      return {
        optionsText,
        specText,
        innerBody: source.slice(bodyStart, m.index),
        endIdx: combined.lastIndex,
      };
    }
  }
  return null;
}

function parseTableColSpec(rawSpec: string): {
  aligns: LatexTextAlign[];
  hasVerticalBorders: boolean;
} {
  const actualSpec = rawSpec.includes('::') ? rawSpec.split('::').slice(1).join('::') : rawSpec;
  const cleaned = actualSpec.replace(/@\{[^}]*\}/g, '');
  const hasVerticalBorders = cleaned.includes('|');
  const aligns: LatexTextAlign[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '{') {
      const arg = readBracedArg(cleaned, i, false);
      if (arg) {
        i = arg.nextIndex - 1;
        continue;
      }
    }
    if (ch === 'l' || ch === 'p' || ch === 'm' || ch === 'b' || ch === 'X' || ch === 'L') {
      aligns.push('left');
    } else if (ch === 'c' || ch === 'C') {
      aligns.push('center');
    } else if (ch === 'r' || ch === 'R') {
      aligns.push('right');
    }
  }

  return {
    aligns: aligns.length > 0 ? aligns : ['left'],
    hasVerticalBorders,
  };
}

function parseTabularBlock(
  envName: string,
  specText: string,
  innerBody: string,
  colorMap: Record<string, string>,
): LatexSectionBlockItem | null {
  const { aligns, hasVerticalBorders } = parseTableColSpec(specText);
  const fullWidth =
    envName === 'tabular*' ||
    envName === 'tabularx' ||
    envName === 'longtable' ||
    /\\(?:textwidth|linewidth|extracolsep)/.test(specText);

  const rawRows = splitTopLevelOutsideBraces(
    innerBody,
    /\\\\(?:\[[^\]]*\])?(?!\w)|\\tabularnewline(?![a-zA-Z])/g,
  );

  const rows: LatexTableRow[] = [];
  let pendingTopRule = false;

  for (const rawRow of rawRows) {
    let rowText = rawRow.trim();
    if (!rowText) continue;

    // Detect leading rule commands (\hline, \toprule, \midrule, \cline)
    const leadRuleMatch = rowText.match(/^(?:\s*\\(?:hline|toprule|midrule|bottomrule|cline\{[^}]*\}))+/);
    if (leadRuleMatch) {
      pendingTopRule = true;
      rowText = rowText.slice(leadRuleMatch[0].length).trim();
    }

    let bottomRule = false;
    const trailRuleMatch = rowText.match(/(?:\\(?:hline|toprule|midrule|bottomrule|cline\{[^}]*\})\s*)+$/);
    if (trailRuleMatch) {
      bottomRule = true;
      rowText = rowText.slice(0, rowText.length - trailRuleMatch[0].length).trim();
    }

    if (!rowText) {
      if (bottomRule && rows.length > 0) {
        rows[rows.length - 1].bottomRule = true;
      } else {
        pendingTopRule = true;
      }
      continue;
    }

    const rawCells = splitTopLevelOutsideBraces(rowText, /&/g);
    const cells: LatexTableCell[] = rawCells.map((rawCell, colIdx) => {
      let cellSrc = rawCell.trim();
      let cellAlign: LatexTextAlign = aligns[colIdx] ?? 'left';

      // Handle \multicolumn{span}{align}{content}
      if (/^\\multicolumn\s*\{/.test(cellSrc)) {
        const mc = readCommandChainArgs(cellSrc, '\\multicolumn'.length, 3);
        if (mc) {
          const spec = mc.args[1] ?? '';
          if (spec.includes('c')) cellAlign = 'center';
          else if (spec.includes('r')) cellAlign = 'right';
          else cellAlign = 'left';
          cellSrc = mc.args[2];
        }
      }

      const runs = parseLatexInlineRuns(cellSrc, colorMap);
      return {
        text: runsToPlainText(runs),
        runs,
        align: cellAlign,
      };
    });

    if (cells.every((c) => !c.text && c.runs.length === 0)) continue;

    rows.push({
      cells,
      ...(pendingTopRule ? { topRule: true } : {}),
      ...(bottomRule ? { bottomRule: true } : {}),
    });
    pendingTopRule = false;
  }

  if (rows.length === 0) return null;

  const numCols = Math.max(aligns.length, ...rows.map((r) => r.cells.length), 1);
  const colWeights = Array.from({ length: numCols }, (_, ci) =>
    Math.min(42, Math.max(4, ...rows.map((r) => (r.cells[ci]?.text ?? '').length))),
  );
  const totalWeight = colWeights.reduce((acc, w) => acc + w, 0) || numCols;
  const colWidthsPct = colWeights.map((w) => Math.max(8, Math.round((w / totalWeight) * 1000) / 10));

  return {
    kind: 'table',
    colAligns: aligns,
    colWidthsPct,
    rows,
    hasVerticalBorders,
    fullWidth,
  };
}

function parseIncludeGraphicsLine(raw: string, fallbackAlign: LatexTextAlign): LatexSectionBlockItem | null {
  const m = raw.match(/\\includegraphics(?:\[([^\]]*)\])?\{([^}]+)\}/);
  if (!m) return null;
  const opts = m[1] ?? '';
  const srcPath = m[2].trim();
  if (!srcPath) return null;

  let widthFraction = 0.28;
  const widthM = opts.match(/\bwidth\s*=\s*([^\],]+)/i);
  if (widthM?.[1]) {
    const val = widthM[1].trim();
    const fracMatch = val.match(/^([0-9]+(?:\.[0-9]+)?)\s*\\(?:textwidth|linewidth|columnwidth)/i);
    if (fracMatch) {
      widthFraction = Math.max(0.08, Math.min(0.95, parseFloat(fracMatch[1])));
    } else {
      const pt = parseDimToPt(val, 500);
      if (pt && pt > 0) {
        widthFraction = Math.max(0.08, Math.min(0.95, pt / 500));
      }
    }
  }

  return {
    kind: 'image',
    srcPath,
    widthFraction,
    align: fallbackAlign,
  };
}

function parseHeaderFromRaw(
  headerRaw: string,
  style: LatexStyleConfig,
): { lines: LatexHeaderLine[]; headerImage?: LatexHeaderImage } {
  let cleanRaw = stripLatexComments(headerRaw)
    .replace(/\\begin\{document\}/g, '')
    .trim();
  if (!cleanRaw) return { lines: [] };

  let headerImage: LatexHeaderImage | undefined;

  // Extract inline photo/logo \includegraphics inside header
  const gfxMatch = cleanRaw.match(/\\includegraphics(?:\[([^\]]*)\])?\{([^}]+)\}/);
  if (gfxMatch?.[2]) {
    const parsedImg = parseIncludeGraphicsLine(gfxMatch[0], 'right');
    if (parsedImg && parsedImg.kind === 'image') {
      headerImage = {
        srcPath: parsedImg.srcPath,
        widthFraction: parsedImg.widthFraction ?? 0.2,
      };
    }
  }

  // Handle Froggie photo template header minipage pair (left text 0.76 + right photo 0.22) cleanly
  const firstMpIdx = cleanRaw.indexOf('\\begin{minipage}');
  if (firstMpIdx >= 0) {
    const firstMp = extractMatchingEnvironmentBlock(cleanRaw, firstMpIdx, 'minipage');
    if (firstMp) {
      let afterFirst = firstMp.endIdx;
      while (afterFirst < cleanRaw.length) {
        if (/[\s~]/.test(cleanRaw[afterFirst])) {
          afterFirst += 1;
        } else if (cleanRaw.startsWith('\\hfill', afterFirst)) {
          afterFirst += 6;
        } else {
          break;
        }
      }
      if (cleanRaw.startsWith('\\begin{minipage}', afterFirst)) {
        const secondMp = extractMatchingEnvironmentBlock(cleanRaw, afterFirst, 'minipage');
        if (secondMp) {
          const secondGfx = secondMp.innerBody.match(/\\includegraphics(?:\[([^\]]*)\])?\{([^}]+)\}/);
          if (secondGfx?.[2]) {
            const parsedImg = parseIncludeGraphicsLine(secondGfx[0], 'right');
            if (parsedImg && parsedImg.kind === 'image') {
              headerImage = {
                srcPath: parsedImg.srcPath,
                widthFraction: parsedImg.widthFraction ?? 0.2,
              };
            }
          } else if (/\[Portrait Asset\]|photo|avatar/i.test(secondMp.innerBody)) {
            headerImage = headerImage ?? { srcPath: 'portrait', widthFraction: 0.18, isPlaceholder: true };
          }
          cleanRaw = `${cleanRaw.slice(0, firstMpIdx)}\n${firstMp.innerBody}\n${cleanRaw.slice(secondMp.endIdx)}`.trim();
        }
      }
    }
  }

  let align: LatexTextAlign = style.headerAlign;
  if (/\\begin\{center\}|\\centering(?![a-zA-Z])/.test(cleanRaw)) align = 'center';
  else if (/\\begin\{flushleft\}|\\raggedright(?![a-zA-Z])/.test(cleanRaw)) align = 'left';
  else if (/\\begin\{flushright\}|\\raggedleft(?![a-zA-Z])/.test(cleanRaw)) align = 'right';

  const result: LatexHeaderLine[] = [];
  const rawLines = stripEnvironmentBeginTags(cleanRaw, '\n')
    .replace(/\\end\{(?:center|flushleft|flushright|minipage|tabular\*?|tabularx|longtable|array)\}/g, '\n')
    .replace(/\\\\(?:\[[^\]]*\])?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const rawLine of rawLines) {
    if (
      /^\\(?:hrule|hline|toprule|bottomrule|midrule|titlerule|vspace|hspace|noindent)\b/.test(rawLine) &&
      runsToPlainText(parseLatexInlineRuns(rawLine, style.colorMap)).length === 0
    ) {
      continue;
    }

    // Skip lines that are exclusively standalone images or portrait placeholders in header
    if (
      /^\\includegraphics(?:\[[^\]]*\])?\{[^}]+\}$/.test(rawLine) ||
      /^\s*(?:\\raggedleft\s*)?(?:\\textit\{)?\[Portrait Asset\]\}?\s*$/i.test(rawLine)
    ) {
      continue;
    }

    // Detect two-column tabular / \hfill line in header (e.g. Name & Email or Location \hfill Phone)
    if (rawLine.includes('\\hfill') || /(?<!\\)&/.test(rawLine)) {
      const splitTokens = rawLine.includes('\\hfill')
        ? splitTopLevelOutsideBraces(rawLine, /\\hfill(?![a-zA-Z])/g)
        : splitTopLevelOutsideBraces(rawLine, /&/g);
      const leftSrc = splitTokens[0] ?? '';
      const rightSrc = splitTokens.slice(1).join(' | ');
      const leftRuns = parseLatexInlineRuns(leftSrc, style.colorMap);
      const rightRuns = parseLatexInlineRuns(rightSrc, style.colorMap);
      const leftText = runsToPlainText(leftRuns);
      const rightText = runsToPlainText(rightRuns);
      if (leftText || rightText) {
        const isFirst = result.length === 0;
        const combinedRuns = [
          ...leftRuns,
          ...(leftRuns.length > 0 && rightRuns.length > 0 ? [{ text: ' | ' }] : []),
          ...rightRuns,
        ];
        result.push({
          isName: isFirst,
          sizePt: isFirst
            ? /\\Huge/i.test(rawLine)
              ? 20
              : /\\LARGE|\\Large/.test(rawLine)
                ? 17
                : 15
            : Math.max(8.5, style.baseFontPt - 1),
          bold: isFirst || /\\textbf|\\bfseries|\\bf\b/.test(rawLine),
          italic: /\\textit|\\emph|\\itshape/.test(rawLine),
          smallCaps: /\\scshape|\\textsc/.test(rawLine),
          align: 'left',
          text: [leftText, rightText].filter(Boolean).join(' | '),
          runs: combinedRuns,
          leftText,
          leftRuns,
          rightText,
          rightRuns,
        });
        continue;
      }
    }

    const runs = parseLatexInlineRuns(rawLine, style.colorMap);
    const cleaned = runsToPlainText(runs);
    if (!cleaned) continue;
    const isName = result.length === 0;
    const sizePt = isName
      ? /\\Huge/.test(rawLine)
        ? 20
        : /\\LARGE/.test(rawLine)
          ? 17.5
          : /\\Large/.test(rawLine)
            ? 15
            : 16
      : Math.max(8.3, style.baseFontPt - (result.length > 1 ? 1.3 : 0.6));

    result.push({
      isName,
      sizePt,
      bold: isName || /\\textbf|\\bfseries|\\bf\b/.test(rawLine),
      italic: /\\textit|\\emph|\\itshape/.test(rawLine),
      smallCaps: /\\scshape|\\textsc/.test(rawLine),
      align,
      text: cleaned,
      runs,
    });
  }

  return { lines: result, ...(headerImage ? { headerImage } : {}) };
}

function extractRawItemEntries(
  listBlock: string,
): Array<{ raw: string; level: number }> {
  const results: Array<{ raw: string; level: number }> = [];
  const tokenRegex = /\\(begin|end)\{(?:itemize|enumerate)\}|\\item(?![a-zA-Z])/g;
  let depth = 0;
  let currentStart = -1;
  let currentDepth = 0;

  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(listBlock)) !== null) {
    if (isEscapedAt(listBlock, m.index)) continue;

    if (m[1] === 'begin') {
      if (currentStart >= 0) {
        const raw = listBlock.slice(currentStart, m.index).trim();
        if (raw) results.push({ raw, level: currentDepth });
        currentStart = -1;
      }
      depth += 1;
      continue;
    }

    if (m[1] === 'end') {
      if (currentStart >= 0) {
        const raw = listBlock.slice(currentStart, m.index).trim();
        if (raw) results.push({ raw, level: currentDepth });
        currentStart = -1;
      }
      depth = Math.max(0, depth - 1);
      continue;
    }

    // \item token
    if (currentStart >= 0) {
      const raw = listBlock.slice(currentStart, m.index).trim();
      if (raw) results.push({ raw, level: currentDepth });
    }
    let afterItem = tokenRegex.lastIndex;
    while (afterItem < listBlock.length && /\s/.test(listBlock[afterItem])) afterItem += 1;
    let labelPrefix = '';
    if (listBlock[afterItem] === '[') {
      let bDepth = 0;
      const optStart = afterItem + 1;
      for (let i = afterItem; i < listBlock.length; i += 1) {
        if (isEscapedAt(listBlock, i)) continue;
        if (listBlock[i] === '[') bDepth += 1;
        else if (listBlock[i] === ']') {
          bDepth -= 1;
          if (bDepth === 0) {
            const lbl = listBlock.slice(optStart, i).trim();
            if (lbl) labelPrefix = `\\textbf{${lbl}} `;
            afterItem = i + 1;
            break;
          }
        }
      }
    }
    currentStart = afterItem;
    currentDepth = Math.max(0, depth - 1);
    if (labelPrefix) {
      // Attach custom label prefix cleanly via synthetic raw prepend handled below
      results.push({ raw: `__LABEL_PREFIX__${labelPrefix}`, level: currentDepth });
    }
  }

  if (currentStart >= 0) {
    const raw = listBlock.slice(currentStart).trim();
    if (raw) results.push({ raw, level: currentDepth });
  }

  // Merge synthetic label prefix markers with the immediately following item
  const merged: Array<{ raw: string; level: number }> = [];
  for (let i = 0; i < results.length; i += 1) {
    if (results[i].raw.startsWith('__LABEL_PREFIX__')) {
      const prefix = results[i].raw.slice('__LABEL_PREFIX__'.length);
      if (i + 1 < results.length) {
        merged.push({ raw: `${prefix}${results[i + 1].raw}`, level: results[i + 1].level });
        i += 1;
      }
    } else {
      merged.push(results[i]);
    }
  }

  return merged;
}

function parseBulletBlockToItem(
  rawListBlock: string,
  numbered: boolean,
  colorMap: Record<string, string>,
): { bullets: string[]; bulletRuns: LatexInlineRun[][]; bulletLevels: number[]; numbered: boolean } | null {
  const rawEntries = extractRawItemEntries(rawListBlock);
  if (rawEntries.length === 0) return null;

  const bullets: string[] = [];
  const bulletRuns: LatexInlineRun[][] = [];
  const bulletLevels: number[] = [];

  for (const entry of rawEntries) {
    const cleanedRaw = entry.raw.replace(/\\resumeItem\{([\s\S]*)\}$/, '$1');
    const runs = parseLatexInlineRuns(cleanedRaw, colorMap);
    const text = runsToPlainText(runs);
    if (!text) continue;
    bullets.push(text);
    bulletRuns.push(runs);
    bulletLevels.push(entry.level);
  }

  if (bullets.length === 0) return null;
  return { bullets, bulletRuns, bulletLevels, numbered };
}

function tryParseBoldKeyValue(
  rawLine: string,
  colorMap: Record<string, string>,
): LatexSectionBlockItem | null {
  const idx = rawLine.search(/\\textbf(?![a-zA-Z])/);
  if (idx < 0 || idx > 4) return null;
  const arg = readBracedArg(rawLine, idx + '\\textbf'.length, true);
  if (!arg) return null;
  const keyClean = cleanLatexText(arg.value).replace(/:$/, '').trim();
  const restSrc = rawLine.slice(arg.nextIndex).replace(/^\s*\{?:?\s*\}?/, '').replace(/^:\s*/, '').trim();
  const valueRuns = parseLatexInlineRuns(restSrc, colorMap);
  const restClean = runsToPlainText(valueRuns);
  if (!keyClean || !restClean) return null;
  const labelRuns = parseLatexInlineRuns(`${arg.value.replace(/:$/, '')}:`, colorMap).map((r) => ({
    ...r,
    bold: true,
  }));
  return {
    kind: 'key-value',
    label: `${keyClean}:`,
    value: restClean,
    labelRuns,
    valueRuns,
  };
}

function readNextBulletListAfter(
  source: string,
  cursor: number,
  colorMap: Record<string, string>,
): {
  bullets: string[];
  bulletRuns: LatexInlineRun[][];
  bulletLevels: number[];
  numbered: boolean;
  nextCursor: number;
} | null {
  let pos = cursor;
  while (pos < source.length && /\s/.test(source[pos])) pos += 1;

  if (source.startsWith('\\begin{itemize}', pos) || source.startsWith('\\begin{enumerate}', pos)) {
    const envName = source.startsWith('\\begin{enumerate}', pos) ? 'enumerate' : 'itemize';
    const block = extractMatchingEnvironmentBlock(source, pos, envName);
    if (!block) return null;
    const parsed = parseBulletBlockToItem(
      source.slice(pos, block.endIdx),
      envName === 'enumerate',
      colorMap,
    );
    return parsed ? { ...parsed, nextCursor: block.endIdx } : null;
  }

  if (source.startsWith('\\resumeItemListStart', pos)) {
    const endIdx = source.indexOf('\\resumeItemListEnd', pos);
    const sliceEnd = endIdx >= 0 ? endIdx + '\\resumeItemListEnd'.length : source.length;
    const inner = source.slice(pos, sliceEnd);
    const itemRuns: LatexInlineRun[][] = [];
    const bullets: string[] = [];
    const bulletLevels: number[] = [];
    const rx = /\\(?:resumeItem|resumeSubItem)(?![a-zA-Z])/g;
    while (rx.exec(inner) !== null) {
      const arg = readBracedArg(inner, rx.lastIndex, true);
      if (!arg) continue;
      const runs = parseLatexInlineRuns(arg.value, colorMap);
      const txt = runsToPlainText(runs);
      if (txt) {
        bullets.push(txt);
        itemRuns.push(runs);
        bulletLevels.push(0);
      }
      rx.lastIndex = arg.nextIndex;
    }
    if (bullets.length > 0) {
      return { bullets, bulletRuns: itemRuns, bulletLevels, numbered: false, nextCursor: sliceEnd };
    }
  }

  return null;
}

function parsePlainChunkItems(
  rawChunk: string,
  colorMap: Record<string, string>,
  defaultAlign: LatexTextAlign = 'left',
  boxStyle?: { boxed?: boolean; bgHex?: string },
): LatexSectionBlockItem[] {
  const items: LatexSectionBlockItem[] = [];
  const trimmed = rawChunk
    .replace(/\\(?:resumeSubHeadingListStart|resumeSubHeadingListEnd)/g, '')
    .trim();
  if (!trimmed) return items;

  const blocks = trimmed.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  for (const block of blocks) {
    const lines = block
      .replace(/\\\\(?:\[[^\]]*\])?/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) continue;

    // Group of bold Key: Value lines (e.g. "\textbf{Languages:} Python" or "\textbf{Languages}: Python")
    if (
      lines.every(
        (l) =>
          (/^\\textbf(?:\s*)\{[^}]*:\}/.test(l) || /^\\textbf(?:\s*)\{[^}]+\}\s*\{?:/.test(l)) &&
          !l.includes('\\hfill') &&
          !/(?<!\\)&/.test(l),
      )
    ) {
      for (const l of lines) {
        const kv = tryParseBoldKeyValue(l, colorMap);
        if (kv) {
          items.push(kv);
        } else {
          const runs = parseLatexInlineRuns(l, colorMap);
          const txt = runsToPlainText(runs);
          if (txt) items.push({ kind: 'paragraph', text: txt, runs, align: defaultAlign, ...boxStyle });
        }
      }
      continue;
    }

    // Check 2-col heading row (\hfill or unescaped &)
    const firstLine = lines[0];
    if (firstLine.includes('\\hfill') || /(?<!\\)&/.test(firstLine)) {
      const hasHfill = firstLine.includes('\\hfill');
      const parts = hasHfill
        ? splitTopLevelOutsideBraces(firstLine, /\\hfill(?![a-zA-Z])/g)
        : splitTopLevelOutsideBraces(firstLine, /&/g);
      const leftRuns = parseLatexInlineRuns(parts[0] ?? '', colorMap);
      const rightRuns = parseLatexInlineRuns(parts.slice(1).join(' | '), colorMap);
      const leftText = runsToPlainText(leftRuns);
      const rightText = runsToPlainText(rightRuns);

      let subtitleLeft: string | undefined;
      let subtitleRight: string | undefined;
      let subtitleLeftRuns: LatexInlineRun[] | undefined;
      let subtitleRightRuns: LatexInlineRun[] | undefined;

      if (lines.length > 1) {
        const subRaw = lines[1];
        if (subRaw.includes('\\hfill') || /(?<!\\)&/.test(subRaw)) {
          const sp = subRaw.includes('\\hfill')
            ? splitTopLevelOutsideBraces(subRaw, /\\hfill(?![a-zA-Z])/g)
            : splitTopLevelOutsideBraces(subRaw, /&/g);
          subtitleLeftRuns = parseLatexInlineRuns(sp[0] ?? '', colorMap);
          subtitleRightRuns = parseLatexInlineRuns(sp.slice(1).join(' | '), colorMap);
          subtitleLeft = runsToPlainText(subtitleLeftRuns) || undefined;
          subtitleRight = runsToPlainText(subtitleRightRuns) || undefined;
        } else {
          subtitleLeftRuns = parseLatexInlineRuns(lines.slice(1).join(' '), colorMap);
          subtitleLeft = runsToPlainText(subtitleLeftRuns) || undefined;
        }
      }

      if (leftText || rightText) {
        items.push({
          kind: 'heading2col',
          leftText,
          rightText,
          subtitleLeft,
          subtitleRight,
          leftRuns,
          rightRuns,
          subtitleLeftRuns,
          subtitleRightRuns,
          bullets: [],
          numbered: false,
        });
        continue;
      }
    }

    // Check individual lines for standalone images or paragraphs
    for (const line of lines) {
      const img = parseIncludeGraphicsLine(line, defaultAlign);
      if (img) {
        items.push(img);
        continue;
      }
      if (/^\\(?:hrule|titlerule|hline|rule)/.test(line) && cleanLatexText(line).length === 0) {
        items.push({ kind: 'rule' });
        continue;
      }
      if (/^\\(?:newpage|pagebreak|clearpage|cleardoublepage)\b/.test(line)) {
        items.push({ kind: 'pagebreak' });
        continue;
      }
      if (line.startsWith('•') || line.startsWith('- ')) {
        const runs = parseLatexInlineRuns(line.replace(/^[•-]\s*/, ''), colorMap);
        const text = runsToPlainText(runs);
        if (text) {
          items.push({ kind: 'bullets', bullets: [text], bulletRuns: [runs], numbered: false });
        }
        continue;
      }

      const runs = parseLatexInlineRuns(line, colorMap);
      const text = runsToPlainText(runs);
      if (!text) continue;
      items.push({
        kind: 'paragraph',
        text,
        runs,
        align: defaultAlign,
        bold: /^\\textbf\{[^}]+\}\s*$/.test(line),
        italic: /^\\(?:textit|emph)\{[^}]+\}\s*$/.test(line),
        ...boxStyle,
      });
    }
  }

  return items;
}

/**
 * Parses an arbitrary LaTeX section body sequentially, preserving exact order across
 * subheadings, tables, side-by-side minipages, lists, images, page breaks, callout boxes, and links.
 */
function parseSectionBodyItems(
  rawContent: string,
  colorMap: Record<string, string>,
  defaultAlign: LatexTextAlign = 'left',
  boxStyle?: { boxed?: boolean; bgHex?: string },
): LatexSectionBlockItem[] {
  const items: LatexSectionBlockItem[] = [];
  const src = rawContent
    .replace(/\\(?:resumeSubHeadingListStart|resumeSubHeadingListEnd)/g, '')
    .trim();
  if (!src) return items;

  const specialTokenRegex =
    /\\(?:begin\{(tabular\*?|tabularx|longtable|array|itemize|enumerate|center|flushleft|flushright|quote|quotation|tcolorbox|figure|table|minipage|multicols)\}|(subsection|subsubsection)\*?\{|(resumeSubheading|resumeProjectHeading|cventry|datedsubsection|datedline|cvitem|cvline|cvdoubleitem|resumeSubSubheading)(?![a-zA-Z])|(newpage|pagebreak|clearpage|cleardoublepage)(?![a-zA-Z])|(smallskip|medskip|bigskip|vspace\*?)(?![a-zA-Z])|(includegraphics)(?![a-zA-Z])|(hrule|titlerule|hline|rule)(?![a-zA-Z]))/g;

  let cursor = 0;
  while (cursor < src.length) {
    specialTokenRegex.lastIndex = cursor;
    const match = specialTokenRegex.exec(src);
    if (!match) {
      items.push(...parsePlainChunkItems(src.slice(cursor), colorMap, defaultAlign, boxStyle));
      break;
    }

    if (match.index > cursor) {
      const beforeChunk = src.slice(cursor, match.index);
      items.push(...parsePlainChunkItems(beforeChunk, colorMap, defaultAlign, boxStyle));
    }

    const tokenStart = match.index;
    const envName = match[1];
    const subCmd = match[2];
    const structMacro = match[3];
    const pageBreakCmd = match[4];
    const spaceCmd = match[5];
    const gfxCmd = match[6];
    const ruleCmd = match[7];

    if (envName) {
      const block = extractMatchingEnvironmentBlock(src, tokenStart, envName);
      if (!block) {
        cursor = tokenStart + `\\begin{${envName}}`.length;
        continue;
      }

      if (
        envName === 'tabular' ||
        envName === 'tabular*' ||
        envName === 'tabularx' ||
        envName === 'longtable' ||
        envName === 'array'
      ) {
        const tbl = parseTabularBlock(envName, block.specText, block.innerBody, colorMap);
        if (tbl) items.push(tbl);
        cursor = block.endIdx;
        continue;
      }

      if (envName === 'itemize' || envName === 'enumerate') {
        const rawList = src.slice(tokenStart, block.endIdx);
        const listEntries = extractRawItemEntries(rawList);
        const allKeyVal =
          listEntries.length > 0 &&
          listEntries.every((e) => /^\\textbf(?:\s*)\{[^}]+\}\s*\{?:/.test(e.raw));
        if (allKeyVal) {
          for (const e of listEntries) {
            const kv = tryParseBoldKeyValue(e.raw, colorMap);
            if (kv) items.push(kv);
          }
        } else {
          const parsedList = parseBulletBlockToItem(rawList, envName === 'enumerate', colorMap);
          if (parsedList) items.push({ kind: 'bullets', ...parsedList });
        }
        cursor = block.endIdx;
        continue;
      }

      if (
        envName === 'center' ||
        envName === 'flushleft' ||
        envName === 'flushright' ||
        envName === 'quote' ||
        envName === 'quotation' ||
        envName === 'figure' ||
        envName === 'table' ||
        envName === 'tcolorbox'
      ) {
        const nestedAlign: LatexTextAlign =
          envName === 'center' || envName === 'figure'
            ? 'center'
            : envName === 'flushright'
              ? 'right'
              : envName === 'flushleft'
                ? 'left'
                : defaultAlign;
        const nestedBox =
          envName === 'tcolorbox'
            ? { boxed: true, bgHex: '#F8FAFC' }
            : envName === 'quote' || envName === 'quotation'
              ? { boxed: true }
              : boxStyle;
        const cleanedInner =
          envName === 'figure' || envName === 'table'
            ? block.innerBody.replace(/\\centering(?![a-zA-Z])|\\caption\{([^}]*)\}/g, '$1\n')
            : block.innerBody;
        items.push(...parseSectionBodyItems(cleanedInner, colorMap, nestedAlign, nestedBox));
        cursor = block.endIdx;
        continue;
      }

      if (envName === 'minipage') {
        // Group consecutive sibling minipage environments into a multi-column row
        const colBlocks: Array<{ ratio: number; inner: string }> = [
          {
            ratio: Math.max(0.15, Math.min(0.85, parseFloat(block.specText) || 0.48)),
            inner: block.innerBody,
          },
        ];
        let scanPos = block.endIdx;
        while (scanPos < src.length) {
          const rest = src.slice(scanPos);
          const gapMatch = rest.match(/^[\s~]*(?:\\hfill\b|\\quad\b|\\qquad\b|\\hspace\{[^}]*\})*[\s~]*/);
          const nextOffset = scanPos + (gapMatch?.[0].length ?? 0);
          if (!src.startsWith('\\begin{minipage}', nextOffset)) break;
          const nextMp = extractMatchingEnvironmentBlock(src, nextOffset, 'minipage');
          if (!nextMp) break;
          colBlocks.push({
            ratio: Math.max(0.15, Math.min(0.85, parseFloat(nextMp.specText) || 0.48)),
            inner: nextMp.innerBody,
          });
          scanPos = nextMp.endIdx;
        }

        if (colBlocks.length >= 2) {
          const sum = colBlocks.reduce((acc, c) => acc + c.ratio, 0) || 1;
          items.push({
            kind: 'columns',
            ratios: colBlocks.map((c) => c.ratio / sum),
            columns: colBlocks.map((c) => parseSectionBodyItems(c.inner, colorMap, defaultAlign, boxStyle)),
          });
        } else {
          items.push(...parseSectionBodyItems(block.innerBody, colorMap, defaultAlign, boxStyle));
        }
        cursor = scanPos;
        continue;
      }

      if (envName === 'multicols') {
        const numCols = Math.max(2, Math.min(4, parseInt(block.specText, 10) || 2));
        const colParts = block.innerBody.split(/\\columnbreak(?![a-zA-Z])/);
        if (colParts.length >= 2) {
          items.push({
            kind: 'columns',
            ratios: colParts.map(() => 1 / colParts.length),
            columns: colParts.map((part) => parseSectionBodyItems(part, colorMap, defaultAlign, boxStyle)),
          });
        } else {
          const [leftHalf, rightHalf] = splitContentBalancedHalf(block.innerBody, '');
          items.push({
            kind: 'columns',
            ratios: Array.from({ length: numCols }, () => 1 / numCols),
            columns: [
              parseSectionBodyItems(leftHalf, colorMap, defaultAlign, boxStyle),
              parseSectionBodyItems(rightHalf, colorMap, defaultAlign, boxStyle),
            ],
          });
        }
        cursor = block.endIdx;
        continue;
      }
    }

    if (subCmd) {
      const openBrace = src.indexOf('{', tokenStart + subCmd.length);
      const arg = openBrace >= 0 ? readBracedArg(src, openBrace, false) : null;
      if (arg) {
        const runs = parseLatexInlineRuns(arg.value, colorMap);
        const title = runsToPlainText(runs);
        if (title) {
          items.push({
            kind: 'subsection',
            title,
            runs,
            level: subCmd === 'subsubsection' ? 3 : 2,
          });
        }
        cursor = arg.nextIndex;
        continue;
      }
    }

    if (structMacro) {
      const argCount =
        structMacro === 'resumeSubheading' || structMacro === 'cvdoubleitem'
          ? 4
          : structMacro === 'cventry'
            ? 6
            : 2;
      const chain = readCommandChainArgs(src, tokenStart + 1 + structMacro.length, argCount);
      if (chain) {
        cursor = chain.nextIndex;
        const a0Runs = parseLatexInlineRuns(chain.args[0] ?? '', colorMap);
        const a1Runs = parseLatexInlineRuns(chain.args[1] ?? '', colorMap);
        const a2Runs = parseLatexInlineRuns(chain.args[2] ?? '', colorMap);
        const a3Runs = parseLatexInlineRuns(chain.args[3] ?? '', colorMap);
        const a0 = runsToPlainText(a0Runs);
        const a1 = runsToPlainText(a1Runs);
        const a2 = runsToPlainText(a2Runs);
        const a3 = runsToPlainText(a3Runs);

        if (structMacro === 'cvitem' || structMacro === 'cvline') {
          if (a0 && a1) {
            items.push({
              kind: 'key-value',
              label: `${a0.replace(/:$/, '')}:`,
              value: a1,
              labelRuns: a0Runs.map((r) => ({ ...r, bold: true })),
              valueRuns: a1Runs,
            });
          } else if (a1 || a0) {
            items.push({
              kind: 'paragraph',
              text: a1 || a0,
              runs: a1 ? a1Runs : a0Runs,
              align: defaultAlign,
            });
          }
          continue;
        }

        if (structMacro === 'cvdoubleitem') {
          items.push({
            kind: 'heading2col',
            leftText: a0 ? `${a0}: ${a1}` : a1,
            rightText: a2 ? `${a2}: ${a3}` : a3,
            leftRuns: a0 ? [...a0Runs.map((r) => ({ ...r, bold: true })), { text: ': ' }, ...a1Runs] : a1Runs,
            rightRuns: a2 ? [...a2Runs.map((r) => ({ ...r, bold: true })), { text: ': ' }, ...a3Runs] : a3Runs,
            bullets: [],
            numbered: false,
          });
          continue;
        }

        const trailingList = readNextBulletListAfter(src, cursor, colorMap);
        if (trailingList) cursor = trailingList.nextCursor;

        if (structMacro === 'resumeSubheading') {
          items.push({
            kind: 'subheading4',
            topLeft: a0,
            topRight: a1,
            bottomLeft: a2,
            bottomRight: a3,
            topLeftRuns: a0Runs,
            topRightRuns: a1Runs,
            bottomLeftRuns: a2Runs,
            bottomRightRuns: a3Runs,
            bullets: trailingList?.bullets ?? [],
            bulletRuns: trailingList?.bulletRuns,
            bulletLevels: trailingList?.bulletLevels,
            numbered: trailingList?.numbered ?? false,
          });
        } else if (
          structMacro === 'resumeProjectHeading' ||
          structMacro === 'datedsubsection' ||
          structMacro === 'datedline' ||
          structMacro === 'resumeSubSubheading'
        ) {
          items.push({
            kind: 'heading2col',
            leftText: a0,
            rightText: a1,
            leftRuns: a0Runs,
            rightRuns: a1Runs,
            bullets: trailingList?.bullets ?? [],
            bulletRuns: trailingList?.bulletRuns,
            bulletLevels: trailingList?.bulletLevels,
            numbered: trailingList?.numbered ?? false,
          });
        } else {
          // \cventry{years}{degree/title}{org}{city}{grade}{desc}
          const a5Raw = chain.args[5] ?? '';
          const a5Runs = parseLatexInlineRuns(a5Raw, colorMap);
          const a5Plain = runsToPlainText(a5Runs);
          const fallbackBullets = a5Plain && !(trailingList?.bullets.length) ? [a5Plain] : trailingList?.bullets ?? [];
          const fallbackRuns = a5Plain && !(trailingList?.bullets.length) ? [a5Runs] : trailingList?.bulletRuns;
          items.push({
            kind: 'subheading4',
            topLeft: a1 || a2,
            topRight: a0,
            bottomLeft: a2,
            bottomRight: [a3, cleanLatexText(chain.args[4] ?? '')].filter(Boolean).join(', '),
            topLeftRuns: a1 ? a1Runs : a2Runs,
            topRightRuns: a0Runs,
            bottomLeftRuns: a2Runs,
            bottomRightRuns: a3Runs,
            bullets: fallbackBullets,
            bulletRuns: fallbackRuns,
            bulletLevels: trailingList?.bulletLevels,
            numbered: trailingList?.numbered ?? false,
          });
        }
        continue;
      }
    }

    if (pageBreakCmd) {
      items.push({ kind: 'pagebreak' });
      cursor = tokenStart + 1 + pageBreakCmd.length;
      continue;
    }

    if (spaceCmd) {
      let spaceCursor = tokenStart + 1 + spaceCmd.length;
      if (src[spaceCursor] === '*') spaceCursor += 1;
      let heightPt = spaceCmd === 'bigskip' ? 12 : spaceCmd === 'medskip' ? 7 : 4;
      if (spaceCmd.startsWith('vspace')) {
        const arg = readBracedArg(src, spaceCursor, false);
        if (arg) {
          spaceCursor = arg.nextIndex;
          const pt = parseDimToPt(arg.value) ?? 0;
          heightPt = pt > 1 ? Math.min(48, pt) : 0;
        }
      }
      if (heightPt > 0) {
        items.push({ kind: 'spacer', heightPt });
      }
      cursor = spaceCursor;
      continue;
    }

    if (gfxCmd) {
      const rest = src.slice(tokenStart);
      const gfxMatch = rest.match(/^\\includegraphics(?:\[[^\]]*\])?\{[^}]+\}/);
      if (gfxMatch) {
        const img = parseIncludeGraphicsLine(gfxMatch[0], defaultAlign);
        if (img) items.push(img);
        cursor = tokenStart + gfxMatch[0].length;
        continue;
      }
    }

    if (ruleCmd) {
      if (ruleCmd === 'rule') {
        const a1 = readBracedArg(src, tokenStart + 5, true);
        const a2 = a1 ? readBracedArg(src, a1.nextIndex, false) : null;
        if (a2) {
          items.push({ kind: 'rule' });
          cursor = a2.nextIndex;
          continue;
        }
      } else {
        items.push({ kind: 'rule' });
        cursor = tokenStart + 1 + ruleCmd.length;
        continue;
      }
    }

    cursor = match.index + match[0].length;
  }

  return items;
}

function extractBalancedCommandArg(source: string, commandName: string): string | null {
  const rx = new RegExp(`\\\\${commandName}\\s*\\{`);
  const match = source.match(rx);
  if (!match || match.index === undefined) return null;
  const openBraceIdx = match.index + match[0].length - 1;
  const arg = readBracedArg(source, openBraceIdx, false);
  return arg ? arg.value.trim() : null;
}

function splitContentBalancedHalf(rawChunk: string, preambleRaw: string): [string, string] {
  const breakSplit = rawChunk.split(/\\columnbreak\b/);
  if (breakSplit.length >= 2) {
    return [breakSplit[0].trim(), breakSplit.slice(1).join('\n').trim()];
  }

  const extracted = extractSectionsFromBody(rawChunk, preambleRaw);
  if (extracted.sections.length >= 2) {
    const mid = Math.ceil(extracted.sections.length / 2);
    const serialize = (secs: typeof extracted.sections) =>
      secs.map((s) => `\\section{${s.heading}}\n${s.rawContent}`).join('\n\n');
    const prefix = extracted.headerRaw ? `${extracted.headerRaw}\n\n` : '';
    return [`${prefix}${serialize(extracted.sections.slice(0, mid))}`, serialize(extracted.sections.slice(mid))];
  }

  const paragraphs = rawChunk.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length >= 2) {
    const mid = Math.ceil(paragraphs.length / 2);
    return [paragraphs.slice(0, mid).join('\n\n'), paragraphs.slice(mid).join('\n\n')];
  }

  return [rawChunk, ''];
}

function extractTwoColumnBlocks(
  body: string,
  preambleRaw: string,
): { headerPrefix: string; leftBody: string; rightBody: string; ratio: number } | null {
  // Check \begin{paracol}{2} ... \switchcolumn ... \end{paracol}
  const paracolMatch = body.match(/\\begin\{paracol\}\{2\}([\s\S]*?)\\end\{paracol\}/);
  if (paracolMatch?.[1] && paracolMatch.index !== undefined) {
    const parts = paracolMatch[1].split(/\\switchcolumn(?:\*)?/);
    if (parts.length >= 2) {
      const ratioMatch = body.match(/\\columnratio\{([0-9.]+)\}/);
      return {
        headerPrefix: body.slice(0, paracolMatch.index).trim(),
        leftBody: parts[0].trim(),
        rightBody: parts.slice(1).join('\n').trim(),
        ratio: ratioMatch ? Math.min(0.6, Math.max(0.25, parseFloat(ratioMatch[1]))) : 0.35,
      };
    }
  }

  // Check top-level balanced consecutive full-page \begin{minipage}[...]{0.35\textwidth}...\end{minipage} blocks containing section headings
  let mpScanIdx = 0;
  while (mpScanIdx < body.length) {
    const mpIdx = body.indexOf('\\begin{minipage}', mpScanIdx);
    if (mpIdx < 0) break;
    const firstMp = extractMatchingEnvironmentBlock(body, mpIdx, 'minipage');
    if (!firstMp) break;
    let nextStart = firstMp.endIdx;
    while (nextStart < body.length && /[\s~%]/.test(body[nextStart])) {
      nextStart += 1;
    }
    if (body.startsWith('\\hfill', nextStart)) {
      nextStart += '\\hfill'.length;
      while (nextStart < body.length && /\s/.test(body[nextStart])) nextStart += 1;
    }
    if (body.startsWith('\\begin{minipage}', nextStart)) {
      const secondMp = extractMatchingEnvironmentBlock(body, nextStart, 'minipage');
      if (secondMp) {
        const hasSectionInMp =
          /\\(?:section|cvsection|cvSection|rSection|ressection|subsection)\b/.test(
            `${firstMp.innerBody}\n${secondMp.innerBody}`,
          );
        const w0 = parseFloat(firstMp.specText) || 0.35;
        const w1 = parseFloat(secondMp.specText) || 0.6;
        if (hasSectionInMp && w0 < 0.9 && w1 < 0.9 && w0 + w1 <= 1.1) {
          const trailing = body.slice(secondMp.endIdx).trim();
          return {
            headerPrefix: body.slice(0, mpIdx).trim(),
            leftBody: firstMp.innerBody.trim(),
            rightBody: trailing ? `${secondMp.innerBody.trim()}\n\n${trailing}` : secondMp.innerBody.trim(),
            ratio: Math.min(0.6, Math.max(0.25, w0)),
          };
        }
        mpScanIdx = secondMp.endIdx;
        continue;
      }
    }
    mpScanIdx = firstMp.endIdx;
  }

  // Check \begin{multicols}{2} ... \end{multicols} only when it dominates the document with sections
  const multicolMatch = body.match(/\\begin\{multicols\}\{2\}([\s\S]*?)\\end\{multicols\}/);
  if (multicolMatch?.[1] && multicolMatch.index !== undefined && /\\(?:section|cvsection)\b/.test(multicolMatch[1])) {
    const [leftBody, rightBody] = splitContentBalancedHalf(multicolMatch[1], preambleRaw);
    return {
      headerPrefix: body.slice(0, multicolMatch.index).trim(),
      leftBody,
      rightBody,
      ratio: 0.49,
    };
  }

  // Check \documentclass[twocolumn]{...}
  if (/\\documentclass\[[^\]]*\btwocolumn\b[^\]]*\]/i.test(preambleRaw)) {
    const twocolMatch = body.match(/^\s*\\twocolumn\s*\[([\s\S]*?)\]([\s\S]*)$/);
    const headerPrefix = twocolMatch?.[1]?.trim() ?? '';
    const remainder = twocolMatch?.[2]?.trim() ?? body;
    const [leftBody, rightBody] = splitContentBalancedHalf(remainder, preambleRaw);
    return {
      headerPrefix,
      leftBody,
      rightBody,
      ratio: 0.49,
    };
  }

  return null;
}

function preprocessLetterMacros(rawBody: string, preambleRaw = ''): string {
  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const sourcePool = `${preambleRaw}\n${rawBody}`;
  const docTitle = extractBalancedCommandArg(sourcePool, 'title');
  const docAuthor = extractBalancedCommandArg(sourcePool, 'author');
  const docDate = extractBalancedCommandArg(sourcePool, 'date');
  const titleLines = [
    docTitle ? `\\Huge \\textbf{${docTitle}}` : '',
    docAuthor ? docAuthor : '',
    docDate ? docDate : '',
  ].filter(Boolean);
  const expandedTitleBlock =
    titleLines.length > 0 ? `\\begin{center}\n${titleLines.join(' \\\\\n')}\n\\end{center}\n` : '';

  // Support ModernCV / Awesome-CV / AltaCV personal header metadata (\name{First}{Last}, \email, \phone, \social, \photo, \recipient)
  let cvName = '';
  const nameCmdMatch = sourcePool.match(/\\name(?:\[[^\]]*\])?\{([^}]*)\}(?:\{([^}]*)\})?/);
  if (nameCmdMatch) {
    cvName = [nameCmdMatch[1], nameCmdMatch[2]].map((p) => (p ?? '').trim()).filter(Boolean).join(' ');
  } else {
    const first = extractBalancedCommandArg(sourcePool, 'firstname') ?? '';
    const last = extractBalancedCommandArg(sourcePool, 'familyname') ?? '';
    cvName = [first, last].filter(Boolean).join(' ');
  }
  const cvTagline = extractBalancedCommandArg(sourcePool, 'tagline') ?? extractBalancedCommandArg(sourcePool, 'position') ?? docTitle ?? '';
  const cvEmail = extractBalancedCommandArg(sourcePool, 'email');
  const cvPhone =
    extractBalancedCommandArg(sourcePool, 'phone') ??
    extractBalancedCommandArg(sourcePool, 'mobile');
  const cvHomepage = extractBalancedCommandArg(sourcePool, 'homepage');
  const cvAddressMatch = sourcePool.match(/\\address\{([^}]*)\}(?:\{([^}]*)\})?(?:\{([^}]*)\})?/);
  const cvAddress = cvAddressMatch
    ? [cvAddressMatch[1], cvAddressMatch[2], cvAddressMatch[3]].map((x) => (x ?? '').trim()).filter(Boolean).join(', ')
    : '';
  const socialLinks: string[] = [];
  const socialRegex = /\\social(?:\[([^\]]*)\])?\{([^}]*)\}/g;
  let sm: RegExpExecArray | null;
  while ((sm = socialRegex.exec(sourcePool)) !== null) {
    const net = (sm[1] ?? '').trim().toLowerCase();
    const handle = sm[2].trim();
    if (!handle) continue;
    if (net.includes('linkedin')) socialLinks.push(`\\href{https://linkedin.com/in/${handle}}{LinkedIn}`);
    else if (net.includes('github')) socialLinks.push(`\\href{https://github.com/${handle}}{GitHub}`);
    else socialLinks.push(handle);
  }
  const photoCmdMatch = sourcePool.match(/\\photo(?:\[[^\]]*\])*\{([^}]+)\}/);

  const contactBits = [
    cvEmail ? `\\href{mailto:${cvEmail}}{${cvEmail}}` : '',
    cvPhone ?? '',
    cvAddress,
    cvHomepage ? `\\href{${/^https?:\/\//i.test(cvHomepage) ? cvHomepage : `https://${cvHomepage}`}}{${cvHomepage}}` : '',
    ...socialLinks,
  ].filter(Boolean);

  const cvHeaderCore = [
    cvName ? `{\\LARGE \\textbf{${cvName}}}` : docAuthor ? `{\\LARGE \\textbf{${docAuthor}}}` : '',
    cvTagline ? `{\\small ${cvTagline}}` : '',
    contactBits.length > 0 ? contactBits.join(' $|$ ') : '',
  ]
    .filter(Boolean)
    .join(' \\\\\n');

  const expandedCvHeader =
    cvHeaderCore.length > 0
      ? photoCmdMatch?.[1]
        ? `\\begin{minipage}[c]{0.76\\textwidth}\n${cvHeaderCore}\n\\end{minipage}\\hfill\\begin{minipage}[c]{0.22\\textwidth}\n\\includegraphics[width=\\textwidth]{${photoCmdMatch[1]}}\n\\end{minipage}\n`
        : `\\begin{center}\n${cvHeaderCore}\n\\end{center}\n`
      : '';

  const recipientMatch = sourcePool.match(/\\recipient\{([^}]*)\}\{([^}]*)\}/);
  const recipientBlock = recipientMatch
    ? `${recipientMatch[1].trim()} \\\\\n${recipientMatch[2].trim()}\n\n`
    : '';
  const expandedLetterTitle = [expandedCvHeader || expandedTitleBlock, recipientBlock].filter(Boolean).join('\n');

  return rawBody
    .replace(/\\maketitle\b/g, expandedTitleBlock)
    .replace(/\\makecv(?:title|header)\b/g, expandedCvHeader || expandedTitleBlock)
    .replace(/\\makelettertitle\b/g, expandedLetterTitle)
    .replace(/\\makeletterclosing\b/g, cvName ? `\n\nSincerely, \\\\\n\\textbf{${cvName}}\n` : '\n\nSincerely,\n')
    .replace(/\\recipient\{[^}]*\}\{[^}]*\}/g, '')
    .replace(/\\(?:title|author|date|firstname|familyname|email|mobile|homepage|tagline|position)\{[^}]*\}/g, '')
    .replace(/\\(?:name|address|social|phone|photo)(?:\[[^\]]*\])*(?:\{[^}]*\}){1,3}/g, '')
    .replace(/\\today\b/g, todayLabel)
    .replace(/\\begin\{letter\}\{([^}]*)\}/g, '$1\n\n')
    .replace(/\\end\{letter\}/g, '')
    .replace(/\\opening\{([^}]*)\}/g, '\n$1\n\n')
    .replace(/\\closing\{([^}]*)\}/g, '\n\n$1\n')
    .replace(/\\signature\{([^}]*)\}/g, '\\textbf{$1}')
    .replace(/\\encl\{([^}]*)\}/g, '\n\\textbf{Enclosures:} $1\n')
    .replace(/\\ps\b/g, '\n\\textbf{P.S.} ');
}

function splitHeaderAndLetterBody(rawBody: string): {
  headerRaw: string;
  letterBodyRaw: string;
} {
  // 1. Explicit horizontal rule separating sender header from cover letter body
  const ruleMatch = rawBody.match(/\\(?:hrule|titlerule|hline)(?:\b|\s*\{[^}]*\})/);
  if (ruleMatch && ruleMatch.index !== undefined && ruleMatch.index < 900) {
    const before = rawBody.slice(0, ruleMatch.index).trim();
    const after = rawBody.slice(ruleMatch.index).trim();
    if (before && after) {
      return { headerRaw: before, letterBodyRaw: after };
    }
  }

  // 2. Explicit alignment env (\begin{center}...\end{center} or \begin{flushleft}...\end{flushleft}) at start
  const alignMatch = rawBody.match(
    /^\s*(\\begin\{(center|flushleft|flushright)\}[\s\S]*?\\end\{\2\})/,
  );
  if (alignMatch) {
    const rest = rawBody.slice(alignMatch[0].length).trim();
    if (rest) {
      return { headerRaw: alignMatch[1], letterBodyRaw: rest };
    }
  }

  // 3. First blank line after a short top sender block (contains \LARGE/\Large or email/phone before date/Dear)
  const firstGap = rawBody.search(/\n\s*\n/);
  if (firstGap > 0) {
    const topBlock = rawBody.slice(0, firstGap).trim();
    const rest = rawBody.slice(firstGap).trim();
    const topLinesCount = topBlock.split('\n').length;
    if (
      topLinesCount <= 5 &&
      (/\\(?:LARGE|Large|Huge|textbf)|@|\\href/.test(topBlock) || !/^dear\s/i.test(topBlock))
    ) {
      return { headerRaw: topBlock, letterBodyRaw: rest };
    }
  }

  return { headerRaw: '', letterBodyRaw: rawBody };
}

/**
 * Parses raw resolved LaTeX source into a layout-faithful structured model preserving preamble
 * styles, user macros, clickable links, inline rich text, tables, images, multi-column blocks,
 * page breaks, and custom/Overleaf layouts (both Resumes and Cover Letters).
 */
export function parseLatexToStructuredDoc(source: string): LatexStructuredDoc {
  const normalized = source.replace(/\r\n?/g, '\n');
  const macroExpanded = expandLatexUserMacros(normalized);
  const uncommented = stripLatexComments(macroExpanded);

  const beginIdx = uncommented.search(/\\begin\{document\}/);
  let preambleRaw = '';
  let body = '';
  if (beginIdx >= 0) {
    preambleRaw = uncommented.slice(0, beginIdx);
    const afterBegin = uncommented.slice(beginIdx + '\\begin{document}'.length);
    const endIdx = afterBegin.search(/\\end\{document\}/);
    body = (endIdx >= 0 ? afterBegin.slice(0, endIdx) : afterBegin).trim();
  } else {
    preambleRaw = '';
    body = uncommented.trim();
  }

  const style = parseStyleFromPreamble(preambleRaw, uncommented);
  const preparedBody = preprocessLetterMacros(body, preambleRaw);
  const twoCol = extractTwoColumnBlocks(preparedBody, preambleRaw);

  if (twoCol) {
    const leftExtracted = extractSectionsFromBody(twoCol.leftBody, preambleRaw);
    const rightExtracted = extractSectionsFromBody(twoCol.rightBody, preambleRaw);
    const headerSource = [twoCol.headerPrefix, leftExtracted.headerRaw, rightExtracted.headerRaw]
      .filter((h) => h.trim().length > 0)
      .join('\n');

    const mapColumnSections = (
      extracted: ReturnType<typeof extractSectionsFromBody>,
      prefix: string,
      fallbackRaw: string,
    ): LatexStructuredSection[] => {
      if (extracted.sections.length > 0) {
        return extracted.sections.map((s, i) => ({
          id: `${prefix}-${i}`,
          heading: s.heading,
          items: parseSectionBodyItems(s.rawContent, style.colorMap),
        }));
      }
      return fallbackRaw.trim()
        ? [{ id: `${prefix}-body`, heading: '', items: parseSectionBodyItems(fallbackRaw, style.colorMap) }]
        : [];
    };

    const parsedHeader = parseHeaderFromRaw(headerSource, style);

    return {
      style,
      headerLines: parsedHeader.lines,
      ...(parsedHeader.headerImage ? { headerImage: parsedHeader.headerImage } : {}),
      isTwoColumn: true,
      leftColumnWidthRatio: twoCol.ratio,
      singleSections: [],
      leftSections: mapColumnSections(leftExtracted, 'l', twoCol.leftBody),
      rightSections: mapColumnSections(rightExtracted, 'r', twoCol.rightBody),
    };
  }

  const { headerRaw, sections } = extractSectionsFromBody(preparedBody, preambleRaw);

  if (sections.length === 0 && preparedBody.trim().length > 0) {
    const splitLetter = splitHeaderAndLetterBody(preparedBody);
    const parsedHeader = parseHeaderFromRaw(splitLetter.headerRaw, style);
    return {
      style: {
        ...style,
        headerAlign: splitLetter.headerRaw ? style.headerAlign : 'left',
      },
      headerLines: parsedHeader.lines,
      ...(parsedHeader.headerImage ? { headerImage: parsedHeader.headerImage } : {}),
      isTwoColumn: false,
      leftColumnWidthRatio: 0.34,
      singleSections: [
        {
          id: 'letter-body',
          heading: '',
          items: parseSectionBodyItems(splitLetter.letterBodyRaw, style.colorMap),
        },
      ],
      leftSections: [],
      rightSections: [],
    };
  }

  const parsedHeader = parseHeaderFromRaw(headerRaw, style);

  return {
    style,
    headerLines: parsedHeader.lines,
    ...(parsedHeader.headerImage ? { headerImage: parsedHeader.headerImage } : {}),
    isTwoColumn: false,
    leftColumnWidthRatio: 0.34,
    singleSections: sections.map((s, i) => ({
      id: `s-${i}`,
      heading: s.heading,
      items: parseSectionBodyItems(s.rawContent, style.colorMap),
    })),
    leftSections: [],
    rightSections: [],
  };
}

export interface NormalizedTemplateHeader {
  fullName: string;
  headline: string;
  contactItems: LatexInlineRun[][];
}

function splitInlineRunsOnSeparators(runs: LatexInlineRun[]): LatexInlineRun[][] {
  const groups: LatexInlineRun[][] = [];
  let current: LatexInlineRun[] = [];

  const flush = () => {
    if (current.length > 0 && current.some((r) => r.text.trim().length > 0 || r.icon)) {
      groups.push(current);
    }
    current = [];
  };

  for (const run of runs) {
    if (run.href) {
      current.push(run);
      continue;
    }
    const parts = run.text.split(/\s*[|•]\s*/);
    parts.forEach((part, idx) => {
      if (idx > 0) flush();
      if (part.trim().length > 0) {
        current.push({ ...run, text: part.trim() });
      } else if (part === ' ' && current.length > 0) {
        current.push({ ...run, text: ' ' });
      }
    });
  }
  flush();
  return groups;
}

/**
 * Extracts normalized Name, Headline, and discrete clickable Contact/Link items from arbitrary
 * LaTeX header blocks (`tabularx`, `center`, `\name/\social`, etc.) so any Froggie template renders cleanly.
 */
export function extractTemplateHeaderParts(
  headerLines: LatexHeaderLine[],
): NormalizedTemplateHeader {
  if (headerLines.length === 0) {
    return { fullName: 'Your Name', headline: '', contactItems: [] };
  }

  const first = headerLines[0];
  const fullName = (first.leftText || first.text || 'Your Name').trim();
  const contactItems: LatexInlineRun[][] = [];

  if (first.rightRuns && first.rightRuns.length > 0 && (first.rightText ?? '').trim()) {
    contactItems.push(...splitInlineRunsOnSeparators(first.rightRuns));
  }

  let headline = '';
  let headlineLineIdx = -1;

  for (let i = 1; i < headerLines.length; i += 1) {
    const hl = headerLines[i];
    const hasLinkOrContact =
      hl.runs.some((r) => Boolean(r.href)) ||
      hl.text.includes('@') ||
      hl.text.includes('|') ||
      hl.text.includes('•') ||
      /\d{5,}/.test(hl.text);
    if (!hasLinkOrContact && hl.text.trim().length > 0 && hl.text.trim().length <= 85) {
      headline = hl.text.trim();
      headlineLineIdx = i;
      break;
    }
  }

  for (let i = 1; i < headerLines.length; i += 1) {
    if (i === headlineLineIdx) continue;
    const hl = headerLines[i];
    if (hl.leftRuns && hl.rightRuns) {
      contactItems.push(...splitInlineRunsOnSeparators(hl.leftRuns));
      contactItems.push(...splitInlineRunsOnSeparators(hl.rightRuns));
    } else if (hl.runs.length > 0) {
      contactItems.push(...splitInlineRunsOnSeparators(hl.runs));
    }
  }

  return { fullName, headline, contactItems };
}

const LEFT_SIDEBAR_SECTION_PATTERN =
  /\b(?:skill|technical\s+skill|core\s+skill|competenc|education|academic|certification|certifications|training|award|achievement|language|interest|profile|tool|tech\s+stack)\b/i;

export function partitionSectionsForTwoColTemplate(sections: LatexStructuredSection[]): {
  leftSections: LatexStructuredSection[];
  rightSections: LatexStructuredSection[];
} {
  const leftSections: LatexStructuredSection[] = [];
  const rightSections: LatexStructuredSection[] = [];

  for (const sec of sections) {
    if (LEFT_SIDEBAR_SECTION_PATTERN.test(sec.heading)) {
      leftSections.push(sec);
    } else {
      rightSections.push(sec);
    }
  }

  return { leftSections, rightSections };
}

export interface AdaptedTemplateLayout {
  isTemplateStyled: boolean;
  doc: LatexStructuredDoc;
  style: LatexStyleConfig;
  headerParts: NormalizedTemplateHeader;
  template: TemplateId;
  templateFlags: ReturnType<typeof getTemplateStyleFlags> | null;
  isTwoColSidebarTemplate: boolean;
  isDarkSidebar: boolean;
  isFullBleedSingleHeader: boolean;
  isHeaderBanner: boolean;
  isPlum: boolean;
  isSlatePhoto: boolean;
  isEmeraldStripe: boolean;
  isMinimal: boolean;
  isCompact: boolean;
  supportsPhoto: boolean;
  accentHex: string;
  secondaryHex: string;
  pageMargin: number;
  leftColWidth: number;
  rightColWidth: number;
  colGap: number;
}

/**
 * Adapts an arbitrary parsed LaTeX/ZIP structured resume into the chosen Froggie template's
 * full layout structure (dark/tinted 2-column sidebars, full-bleed photo banners, headers, margins),
 * while leaving raw LaTeX mode untouched when `template` is omitted or `custom-latex`.
 */
export function adaptStructuredDocForTemplate(
  rawDoc: LatexStructuredDoc,
  template?: TemplateId,
  meta?: TemplateMeta,
): AdaptedTemplateLayout {
  const headerParts = extractTemplateHeaderParts(rawDoc.headerLines);
  const rawMargin = rawDoc.style.marginLeft;
  const rawInnerW = 595 - rawDoc.style.marginLeft - rawDoc.style.marginRight;
  const rawColGap = 16;
  const rawLeftW = Math.round((rawInnerW - rawColGap) * rawDoc.leftColumnWidthRatio);
  const rawRightW = rawInnerW - rawColGap - rawLeftW;

  if (!template || !meta || template === 'custom-latex' || template === 'custom-cover-letter') {
    return {
      isTemplateStyled: false,
      doc: rawDoc,
      style: rawDoc.style,
      headerParts,
      template: template ?? 'custom-latex',
      templateFlags: null,
      isTwoColSidebarTemplate: false,
      isDarkSidebar: false,
      isFullBleedSingleHeader: false,
      isHeaderBanner: false,
      isPlum: false,
      isSlatePhoto: false,
      isEmeraldStripe: false,
      isMinimal: false,
      isCompact: false,
      supportsPhoto: Boolean(rawDoc.headerImage || meta?.supportsPhoto),
      accentHex: rawDoc.style.accentHex,
      secondaryHex: `${rawDoc.style.accentHex}14`,
      pageMargin: rawMargin,
      leftColWidth: rawLeftW,
      rightColWidth: rawRightW,
      colGap: rawColGap,
    };
  }

  const flags = getTemplateStyleFlags(template, meta);
  const metrics = getA4PageMetrics(template);
  const accentHex = meta.accentHex || '#171D16';
  const secondaryHex = meta.secondaryHex || `${accentHex}14`;
  const linkHex = accentHex !== '#171D16' ? accentHex : '#1D4ED8';

  const style: LatexStyleConfig = {
    ...rawDoc.style,
    accentHex,
    linkHex,
    fontFamily: flags.isSerif ? 'serif' : 'sans',
    marginTop: metrics.margin,
    marginRight: metrics.margin,
    marginBottom: metrics.margin,
    marginLeft: metrics.margin,
    sectionRule: true,
    sectionUppercase: flags.isCompact || !flags.isMinimal || template !== 'minimal',
  };

  if (flags.isTwoColLayout) {
    const partitioned = rawDoc.isTwoColumn
      ? { leftSections: rawDoc.leftSections, rightSections: rawDoc.rightSections }
      : partitionSectionsForTwoColTemplate(rawDoc.singleSections);

    const adaptedDoc: LatexStructuredDoc = {
      ...rawDoc,
      style,
      isTwoColumn: true,
      leftColumnWidthRatio: metrics.leftColWidth / 595,
      singleSections: [],
      leftSections: partitioned.leftSections,
      rightSections: partitioned.rightSections,
    };

    return {
      isTemplateStyled: true,
      doc: adaptedDoc,
      style,
      headerParts,
      template,
      templateFlags: flags,
      isTwoColSidebarTemplate: true,
      isDarkSidebar: flags.isDarkSidebar,
      isFullBleedSingleHeader: false,
      isHeaderBanner: false,
      isPlum: false,
      isSlatePhoto: false,
      isEmeraldStripe: false,
      isMinimal: flags.isMinimal,
      isCompact: flags.isCompact,
      supportsPhoto: meta.supportsPhoto,
      accentHex,
      secondaryHex,
      pageMargin: metrics.margin,
      leftColWidth: metrics.leftColWidth,
      rightColWidth: metrics.rightColWidth,
      colGap: 0,
    };
  }

  const flattenedSingleSections = rawDoc.isTwoColumn
    ? [...rawDoc.leftSections, ...rawDoc.rightSections]
    : rawDoc.singleSections;

  const isFullBleedSingleHeader =
    flags.isHeaderBanner || flags.isPlum || flags.isSlatePhoto || flags.isEmeraldStripe;

  const adaptedDoc: LatexStructuredDoc = {
    ...rawDoc,
    style,
    isTwoColumn: false,
    singleSections: flattenedSingleSections,
    leftSections: [],
    rightSections: [],
  };

  return {
    isTemplateStyled: true,
    doc: adaptedDoc,
    style,
    headerParts,
    template,
    templateFlags: flags,
    isTwoColSidebarTemplate: false,
    isDarkSidebar: false,
    isFullBleedSingleHeader,
    isHeaderBanner: flags.isHeaderBanner,
    isPlum: flags.isPlum,
    isSlatePhoto: flags.isSlatePhoto,
    isEmeraldStripe: flags.isEmeraldStripe,
    isMinimal: flags.isMinimal,
    isCompact: flags.isCompact,
    supportsPhoto: meta.supportsPhoto,
    accentHex,
    secondaryHex,
    pageMargin: metrics.margin,
    leftColWidth: metrics.leftColWidth,
    rightColWidth: metrics.rightColWidth,
    colGap: 0,
  };
}

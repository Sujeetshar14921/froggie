import {
  cleanLatexText,
  extractBulletLines,
  extractSectionsFromBody,
  extractSubheadings,
  isEscapedAt,
  readBracedArg,
  stripLatexComments,
} from './latexGenerator';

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
  leftText?: string;
  rightText?: string;
}

export type LatexSectionBlockItem =
  | {
      kind: 'subheading4';
      topLeft: string;
      topRight: string;
      bottomLeft: string;
      bottomRight: string;
      bullets: string[];
      numbered: boolean;
    }
  | {
      kind: 'heading2col';
      leftText: string;
      rightText: string;
      subtitleLeft?: string;
      subtitleRight?: string;
      bullets: string[];
      numbered: boolean;
    }
  | {
      kind: 'bullets';
      bullets: string[];
      numbered: boolean;
    }
  | {
      kind: 'key-value';
      label: string;
      value: string;
    }
  | {
      kind: 'paragraph';
      text: string;
      bold?: boolean;
      italic?: boolean;
    }
  | { kind: 'rule' };

export interface LatexStructuredSection {
  id: string;
  heading: string;
  items: LatexSectionBlockItem[];
}

export interface LatexStructuredDoc {
  style: LatexStyleConfig;
  headerLines: LatexHeaderLine[];
  isTwoColumn: boolean;
  leftColumnWidthRatio: number;
  singleSections: LatexStructuredSection[];
  leftSections: LatexStructuredSection[];
  rightSections: LatexStructuredSection[];
}

const NAMED_LATEX_COLORS: Record<string, string> = {
  navyblue: '#1E3A5F',
  midnightblue: '#191970',
  blue: '#1D4ED8',
  royalblue: '#2563EB',
  teal: '#0F766E',
  forestgreen: '#166534',
  green: '#15803D',
  maroon: '#7F1D1D',
  purple: '#7E22CE',
  violet: '#6D28D9',
  darkgray: '#334155',
  black: '#111827',
};

function parseDimToPt(rawDim: string): number | null {
  const m = rawDim.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(in|pt|cm|mm)$/i);
  if (!m) return null;
  const val = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  const pt =
    unit === 'in'
      ? val * 72
      : unit === 'cm'
        ? val * 28.346
        : unit === 'mm'
          ? val * 2.835
          : val;
  return Math.max(18, Math.min(76, Math.round(pt)));
}

function parseStyleFromPreamble(preamble: string, fullDoc: string): LatexStyleConfig {
  const cleanPreamble = stripLatexComments(preamble);
  const cleanFull = stripLatexComments(fullDoc);

  // Base font size from \documentclass[11pt,...]{article}
  const docClassMatch = cleanPreamble.match(/\\documentclass(?:\[([^\]]*)\])?/);
  const docOpts = docClassMatch?.[1] ?? '';
  const sizeMatch = docOpts.match(/\b(9|10|11|12)pt\b/);
  const baseFontPt = sizeMatch ? parseInt(sizeMatch[1], 10) : 10;

  // Font family: default article/lmodern is classic serif; helvet/sfdefault/lato/roboto switches to sans
  const usesSans =
    /\\usepackage(?:\[[^\]]*\])?\{(?:helvet|tgheros|roboto|lato|inter|raleway|sourcesanspro|opensans)\}/.test(
      cleanPreamble,
    ) || /\\renewcommand\{\\familydefault\}\{\\sfdefault\}/.test(cleanPreamble);
  const fontFamily: LatexFontFamily = usesSans ? 'sans' : 'serif';

  // Geometry / page margins
  let marginTop = 42;
  let marginRight = 42;
  let marginBottom = 42;
  let marginLeft = 42;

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
      const parsed = parseDimToPt(allM[1]);
      if (parsed) marginTop = marginRight = marginBottom = marginLeft = parsed;
    }
    const hM = opts.match(/\bhmargin\s*=\s*([^,\]]+)/);
    if (hM?.[1]) {
      const parsed = parseDimToPt(hM[1]);
      if (parsed) marginLeft = marginRight = parsed;
    }
    const vM = opts.match(/\bvmargin\s*=\s*([^,\]]+)/);
    if (vM?.[1]) {
      const parsed = parseDimToPt(vM[1]);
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
        const pt = parseDimToPt(m[1]);
        if (pt) apply(pt);
      }
    }
  }

  // Color defined via \definecolor{...}{HTML}{HEX} or RGB or \color{Named}
  let accentHex = '#111827';
  const htmlColorMatch = cleanFull.match(
    /\\definecolor\{[^}]+\}\{HTML\}\{([0-9a-fA-F]{6})\}/i,
  );
  if (htmlColorMatch?.[1]) {
    accentHex = `#${htmlColorMatch[1].toUpperCase()}`;
  } else {
    const rgbMatch = cleanFull.match(
      /\\definecolor\{[^}]+\}\{RGB\}\{\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\}/,
    );
    if (rgbMatch) {
      const toHex = (n: string) =>
        Math.max(0, Math.min(255, parseInt(n, 10)))
          .toString(16)
          .padStart(2, '0');
      accentHex = `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`.toUpperCase();
    } else {
      const namedColorMatch = cleanFull.match(/\\(?:color|textcolor)\{([a-zA-Z]+)\}/);
      const key = namedColorMatch?.[1]?.toLowerCase() ?? '';
      if (NAMED_LATEX_COLORS[key]) {
        accentHex = NAMED_LATEX_COLORS[key];
      }
    }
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
    sectionRule,
    sectionSmallCaps,
    sectionUppercase,
    sectionCentered,
    headerAlign,
  };
}

function parseHeaderLinesFromRaw(headerRaw: string, style: LatexStyleConfig): LatexHeaderLine[] {
  const cleanRaw = stripLatexComments(headerRaw)
    .replace(/\\begin\{document\}/g, '')
    .trim();
  if (!cleanRaw) return [];

  let align: LatexTextAlign = style.headerAlign;
  if (/\\begin\{center\}/.test(cleanRaw)) align = 'center';
  else if (/\\begin\{flushleft\}/.test(cleanRaw)) align = 'left';
  else if (/\\begin\{flushright\}/.test(cleanRaw)) align = 'right';

  const result: LatexHeaderLine[] = [];
  const rawLines = cleanRaw
    .replace(/\\\\(?:\[[^\]]*\])?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const rawLine of rawLines) {
    if (
      /^\\(?:begin|end)\{(?:center|flushleft|flushright|minipage|tabular\*?)\}/.test(rawLine) ||
      /^\\(?:vspace|hspace|noindent|small|normalsize|hrule)/.test(rawLine) &&
        cleanLatexText(rawLine).length === 0
    ) {
      continue;
    }

    // Detect two-column tabular / \hfill line in header (e.g. Name & Email or Location \hfill Phone)
    if (rawLine.includes('\\hfill') || /(?<!\\)&/.test(rawLine)) {
      const splitTokens = rawLine.includes('\\hfill')
        ? rawLine.split('\\hfill')
        : rawLine.split(/(?<!\\)&/);
      const leftText = cleanLatexText(splitTokens[0] ?? '');
      const rightText = cleanLatexText(splitTokens.slice(1).join(' | '));
      if (leftText || rightText) {
        const isFirst = result.length === 0;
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
          leftText,
          rightText,
        });
        continue;
      }
    }

    const cleaned = cleanLatexText(rawLine);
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
    });
  }

  return result;
}

function parseSectionBodyItems(rawContent: string): LatexSectionBlockItem[] {
  const items: LatexSectionBlockItem[] = [];
  const subs = extractSubheadings(rawContent);

  if (subs.length > 0) {
    for (const sub of subs) {
      const a0 = cleanLatexText(sub.args[0] ?? '');
      const a1 = cleanLatexText(sub.args[1] ?? '');
      const a2 = cleanLatexText(sub.args[2] ?? '');
      const a3 = cleanLatexText(sub.args[3] ?? '');
      const bullets = extractBulletLines(sub.trailingRaw);
      const numbered = /\\begin\{enumerate\}/.test(sub.trailingRaw);

      if (sub.kind === 'subheading4') {
        items.push({
          kind: 'subheading4',
          topLeft: a0,
          topRight: a1,
          bottomLeft: a2,
          bottomRight: a3,
          bullets,
          numbered,
        });
      } else if (sub.kind === 'project2') {
        items.push({
          kind: 'heading2col',
          leftText: a0,
          rightText: a1,
          bullets,
          numbered,
        });
      } else {
        items.push({
          kind: 'subheading4',
          topLeft: a1 || a2,
          topRight: a0,
          bottomLeft: a2 ? a2 : '',
          bottomRight: a3,
          bullets: bullets.length > 0 ? bullets : a5Lines(sub.args[5]),
          numbered,
        });
      }
    }
    return items;
  }

  // Segment sequentially by explicit blocks/lists/rows inside rawContent
  const trimmed = rawContent
    .replace(/\\(?:resumeSubHeadingListStart|resumeSubHeadingListEnd)/g, '')
    .trim();
  if (!trimmed) return items;

  // Split by blank lines or \textbf{...} lines or \begin{itemize/enumerate}
  const chunks = trimmed
    .split(/(?=\\textbf(?![a-zA-Z])\{)|(?=\\begin\{(?:itemize|enumerate)\})|\n\s*\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (/^\\(?:hrule|titlerule|hline|rule)/.test(chunk)) {
      items.push({ kind: 'rule' });
      continue;
    }

    // Check list block
    if (/^\\begin\{(?:itemize|enumerate)\}/.test(chunk)) {
      const numbered = /^\\begin\{enumerate\}/.test(chunk);
      const lines = extractRawItemStrings(chunk);
      if (lines.length === 0) continue;

      // Preserve bold "Key: Value" lines inside Skills-style itemize blocks
      const allKeyValue = lines.every((l) => /^\\textbf\{[^}]+\}\s*\{?:/.test(l));
      if (allKeyValue) {
        for (const l of lines) {
          const kv = tryParseBoldKeyValue(l);
          if (kv) items.push(kv);
        }
      } else {
        const cleanedBullets = lines.map((l) => cleanLatexText(l)).filter(Boolean);
        if (cleanedBullets.length > 0) {
          items.push({ kind: 'bullets', bullets: cleanedBullets, numbered });
        }
      }
      continue;
    }

    // Check inline \textbf{Key:} Value
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length > 0 && lines.every((l) => /^\\textbf\{[^}]+:?\}/.test(l) && l.includes(':') && !l.includes('\\hfill'))) {
      for (const l of lines) {
        const kv = tryParseBoldKeyValue(l);
        if (kv) {
          items.push(kv);
        } else {
          const txt = cleanLatexText(l);
          if (txt) items.push({ kind: 'paragraph', text: txt });
        }
      }
      continue;
    }

    // Check heading row: \textbf{Left} \hfill Right (+ optional subtitle lines + attached bullets block)
    const firstLine = lines[0] ?? '';
    if (firstLine.includes('\\hfill') || firstLine.includes('\\textbf') || /(?<!\\)&/.test(firstLine)) {
      const hasHfill = firstLine.includes('\\hfill');
      const hasTab = /(?<!\\)&/.test(firstLine);
      if (hasHfill || hasTab) {
        const parts = hasHfill ? firstLine.split('\\hfill') : firstLine.split(/(?<!\\)&/);
        const leftText = cleanLatexText(parts[0] ?? '');
        const rightText = cleanLatexText(parts.slice(1).join(' | '));
        const subLines = lines.slice(1).filter((l) => !l.startsWith('\\begin') && !l.startsWith('\\item'));
        let subtitleLeft = '';
        let subtitleRight = '';
        if (subLines[0]) {
          if (subLines[0].includes('\\hfill')) {
            const sp = subLines[0].split('\\hfill');
            subtitleLeft = cleanLatexText(sp[0] ?? '');
            subtitleRight = cleanLatexText(sp.slice(1).join(' | '));
          } else {
            subtitleLeft = cleanLatexText(subLines[0]);
          }
          if (subLines.length > 1) {
            const extra = subLines.slice(1).map((s) => cleanLatexText(s)).filter(Boolean).join(' ');
            subtitleLeft = [subtitleLeft, extra].filter(Boolean).join(' — ');
          }
        }

        let bullets: string[] = [];
        let numbered = false;
        if (i + 1 < chunks.length && /^\\begin\{(?:itemize|enumerate)\}/.test(chunks[i + 1])) {
          numbered = /^\\begin\{enumerate\}/.test(chunks[i + 1]);
          bullets = extractBulletLines(chunks[i + 1]);
          i += 1;
        }

        items.push({
          kind: 'heading2col',
          leftText,
          rightText,
          subtitleLeft: subtitleLeft || undefined,
          subtitleRight: subtitleRight || undefined,
          bullets,
          numbered,
        });
        continue;
      }
    }

    // Standard multi-line or paragraph chunk
    const cleanedLines = cleanLatexText(chunk, true)
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of cleanedLines) {
      if (line.startsWith('•') || line.startsWith('- ')) {
        items.push({
          kind: 'bullets',
          bullets: [line.replace(/^[•-]\s*/, '')],
          numbered: false,
        });
      } else {
        items.push({
          kind: 'paragraph',
          text: line,
          bold: /^\\textbf\{[^}]+\}\s*$/.test(chunk),
          italic: /^\\(?:textit|emph)\{[^}]+\}\s*$/.test(chunk),
        });
      }
    }
  }

  return items;
}

function a5Lines(raw: string | undefined): string[] {
  if (!raw) return [];
  return cleanLatexText(raw, true)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function extractRawItemStrings(listBlock: string): string[] {
  const results: string[] = [];
  const itemRegex = /\\item(?![a-zA-Z])/g;
  const pos: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = itemRegex.exec(listBlock)) !== null) {
    if (!isEscapedAt(listBlock, m.index)) {
      pos.push(m.index + '\\item'.length);
    }
  }
  for (let i = 0; i < pos.length; i += 1) {
    const end = i + 1 < pos.length ? pos[i + 1] - '\\item'.length : listBlock.length;
    const raw = listBlock.slice(pos[i], end).replace(/\\end\{(?:itemize|enumerate)\}[\s\S]*/, '').trim();
    if (raw) results.push(raw);
  }
  return results;
}

function tryParseBoldKeyValue(rawLine: string): LatexSectionBlockItem | null {
  const idx = rawLine.search(/\\textbf(?![a-zA-Z])/);
  if (idx < 0) return null;
  const arg = readBracedArg(rawLine, idx + '\\textbf'.length, true);
  if (!arg) return null;
  const keyClean = cleanLatexText(arg.value).replace(/:$/, '').trim();
  const restClean = cleanLatexText(rawLine.slice(arg.nextIndex)).replace(/^:\s*/, '').trim();
  if (!keyClean || !restClean) return null;
  return { kind: 'key-value', label: `${keyClean}:`, value: restClean };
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

  // Check consecutive \begin{minipage}[...]{0.35\textwidth}...\end{minipage} blocks
  const minipageRegex = /\\begin\{minipage\}(?:\[[^\]]*\])?\{([^}]+)\}([\s\S]*?)\\end\{minipage\}/g;
  const matches = Array.from(body.matchAll(minipageRegex));
  if (matches.length >= 2 && matches[0].index !== undefined) {
    const w0 = parseFloat(matches[0][1]) || 0.35;
    const w1 = parseFloat(matches[1][1]) || 0.6;
    if (w0 < 0.9 && w1 < 0.9 && w0 + w1 <= 1.05) {
      return {
        headerPrefix: body.slice(0, matches[0].index).trim(),
        leftBody: matches[0][2].trim(),
        rightBody: matches[1][2].trim(),
        ratio: Math.min(0.6, Math.max(0.25, w0)),
      };
    }
  }

  // Check \begin{multicols}{2} ... \end{multicols} (Newspapers, newsletters, brochures)
  const multicolMatch = body.match(/\\begin\{multicols\}\{2\}([\s\S]*?)\\end\{multicols\}/);
  if (multicolMatch?.[1] && multicolMatch.index !== undefined) {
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

  return rawBody
    .replace(/\\maketitle\b/g, expandedTitleBlock)
    .replace(/\\title\{[^}]*\}|\\author\{[^}]*\}|\\date\{[^}]*\}/g, '')
    .replace(/\\today\b/g, todayLabel)
    .replace(/\\begin\{letter\}\{([^}]*)\}/g, '$1\n\n')
    .replace(/\\end\{letter\}/g, '')
    .replace(/\\opening\{([^}]*)\}/g, '\n$1\n\n')
    .replace(/\\closing\{([^}]*)\}/g, '\n\n$1\n')
    .replace(/\\signature\{([^}]*)\}/g, '\\textbf{$1}');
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
      (/\\(?:LARGE|Large|Huge|textbf)|@/.test(topBlock) || !/^dear\s/i.test(topBlock))
    ) {
      return { headerRaw: topBlock, letterBodyRaw: rest };
    }
  }

  return { headerRaw: '', letterBodyRaw: rawBody };
}

function parseLetterBodyItems(letterBodyRaw: string): LatexSectionBlockItem[] {
  const items: LatexSectionBlockItem[] = [];
  const paragraphs = letterBodyRaw
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    if (/^\\(?:hrule|titlerule|hline|rule)/.test(para)) {
      items.push({ kind: 'rule' });
      continue;
    }

    if (/^\\begin\{(?:itemize|enumerate)\}/.test(para)) {
      const numbered = /^\\begin\{enumerate\}/.test(para);
      const listLines = extractRawItemStrings(para)
        .map((l) => cleanLatexText(l))
        .filter(Boolean);
      if (listLines.length > 0) {
        items.push({ kind: 'bullets', bullets: listLines, numbered });
      }
      continue;
    }

    // Preserve explicit \\ line breaks cleanly (e.g. recipient address block or closing signature)
    if (/\\\\/.test(para)) {
      const subLines = cleanLatexText(para, true)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const rawLineTokens = para.split(/\\\\(?:\[[^\]]*\])?/);
      subLines.forEach((line, idx) => {
        const rawTok = rawLineTokens[idx] ?? '';
        items.push({
          kind: 'paragraph',
          text: line,
          bold: /\\textbf\{[^}]+\}/.test(rawTok) && subLines.length <= 3,
          italic: /^\\(?:textit|emph)\{[^}]+\}\s*$/.test(rawTok.trim()),
        });
      });
      continue;
    }

    const joined = cleanLatexText(para.replace(/\n+/g, ' '));
    if (joined) {
      items.push({
        kind: 'paragraph',
        text: joined,
        bold: /^\\textbf\{[^}]+\}\s*$/.test(para),
        italic: /^\\(?:textit|emph)\{[^}]+\}\s*$/.test(para),
      });
    }
  }

  return items;
}

/**
 * Parses raw resolved LaTeX source into a layout-faithful structured model preserving exact preamble styles, alignment, columns, and custom block syntax (including formal Cover Letters).
 */
export function parseLatexToStructuredDoc(source: string): LatexStructuredDoc {
  const normalized = source.replace(/\r\n?/g, '\n');
  const uncommented = stripLatexComments(normalized);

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

  const style = parseStyleFromPreamble(preambleRaw, normalized);
  const preparedBody = preprocessLetterMacros(body, preambleRaw);
  const twoCol = extractTwoColumnBlocks(preparedBody, preambleRaw);

  if (twoCol) {
    const leftExtracted = extractSectionsFromBody(twoCol.leftBody, preambleRaw);
    const rightExtracted = extractSectionsFromBody(twoCol.rightBody, preambleRaw);
    const headerSource = [twoCol.headerPrefix, leftExtracted.headerRaw, rightExtracted.headerRaw]
      .filter((h) => h.trim().length > 0)
      .join('\n');

    return {
      style,
      headerLines: parseHeaderLinesFromRaw(headerSource, style),
      isTwoColumn: true,
      leftColumnWidthRatio: twoCol.ratio,
      singleSections: [],
      leftSections: leftExtracted.sections.map((s, i) => ({
        id: `l-${i}`,
        heading: s.heading,
        items: parseSectionBodyItems(s.rawContent),
      })),
      rightSections: rightExtracted.sections.map((s, i) => ({
        id: `r-${i}`,
        heading: s.heading,
        items: parseSectionBodyItems(s.rawContent),
      })),
    };
  }

  const processedBody = preparedBody;
  const { headerRaw, sections } = extractSectionsFromBody(processedBody, preambleRaw);

  if (sections.length === 0 && processedBody.trim().length > 0) {
    const splitLetter = splitHeaderAndLetterBody(processedBody);
    return {
      style: {
        ...style,
        headerAlign: splitLetter.headerRaw ? style.headerAlign : 'left',
      },
      headerLines: parseHeaderLinesFromRaw(splitLetter.headerRaw, style),
      isTwoColumn: false,
      leftColumnWidthRatio: 0.34,
      singleSections: [
        {
          id: 'letter-body',
          heading: '',
          items: parseLetterBodyItems(splitLetter.letterBodyRaw),
        },
      ],
      leftSections: [],
      rightSections: [],
    };
  }

  return {
    style,
    headerLines: parseHeaderLinesFromRaw(headerRaw, style),
    isTwoColumn: false,
    leftColumnWidthRatio: 0.34,
    singleSections: sections.map((s, i) => ({
      id: `s-${i}`,
      heading: s.heading,
      items: parseSectionBodyItems(s.rawContent),
    })),
    leftSections: [],
    rightSections: [],
  };
}

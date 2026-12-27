import { isEscapedAt, readBracedArg, stripLatexComments } from './latexGenerator';

export type LatexInlineIcon =
  | 'phone'
  | 'email'
  | 'linkedin'
  | 'github'
  | 'globe'
  | 'location'
  | 'calendar'
  | 'link';

export interface LatexInlineStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  mono?: boolean;
  smallCaps?: boolean;
  color?: string;
  href?: string;
  scale?: 'sm' | 'lg' | 'xl';
  icon?: LatexInlineIcon;
}

export interface LatexInlineRun extends LatexInlineStyle {
  text: string;
}

export const BUILTIN_LATEX_COLORS: Record<string, string> = {
  black: '#111827',
  white: '#FFFFFF',
  gray: '#6B7280',
  grey: '#6B7280',
  darkgray: '#374151',
  darkgrey: '#374151',
  lightgray: '#D1D5DB',
  navyblue: '#1E3A5F',
  navy: '#1E3A5F',
  midnightblue: '#191970',
  blue: '#1D4ED8',
  royalblue: '#2563EB',
  skyblue: '#0284C7',
  cyan: '#0891B2',
  teal: '#0F766E',
  forestgreen: '#166534',
  emerald: '#059669',
  green: '#15803D',
  olive: '#4D7C0F',
  crimson: '#991B1B',
  red: '#DC2626',
  burgundy: '#881337',
  maroon: '#7F1D1D',
  purple: '#7E22CE',
  violet: '#6D28D9',
  plum: '#6B21A8',
  indigo: '#4338CA',
  magenta: '#BE185D',
  orange: '#EA580C',
  amber: '#B45309',
  gold: '#A16207',
  brown: '#78350F',
  slate: '#334155',
  accent: '#1E3A5F',
  primary: '#1E3A5F',
  headingcolor: '#1E3A5F',
  textcolor: '#1F2937',
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clampByte(v).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/**
 * Resolves LaTeX / xcolor specifications (named, HTML hex, `RGB`, `rgb`, or `color!pct` mix) to `#RRGGBB`.
 */
export function resolveLatexColorHex(
  rawSpec: string,
  colorMap: Record<string, string> = BUILTIN_LATEX_COLORS,
): string | null {
  const cleaned = rawSpec.trim().replace(/^[{[]|[}\]]$/g, '').trim();
  if (!cleaned) return null;

  if (/^#?[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return `#${cleaned.replace(/^#/, '').toUpperCase()}`;
  }
  if (/^#?[0-9A-Fa-f]{3}$/.test(cleaned)) {
    const h = cleaned.replace(/^#/, '');
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
  }

  const key = cleaned.toLowerCase();
  if (colorMap[key]) return colorMap[key];
  if (BUILTIN_LATEX_COLORS[key]) return BUILTIN_LATEX_COLORS[key];

  // xcolor mix syntax e.g. `blue!70!black` or `gray!30`
  if (cleaned.includes('!')) {
    const parts = cleaned.split('!').map((p) => p.trim()).filter(Boolean);
    const baseHex = resolveLatexColorHex(parts[0], colorMap);
    const pct = parts[1] ? Number(parts[1]) : 100;
    const mixHex = parts[2] ? resolveLatexColorHex(parts[2], colorMap) : '#FFFFFF';
    if (baseHex && Number.isFinite(pct) && mixHex) {
      const w = Math.max(0, Math.min(100, pct)) / 100;
      const r1 = parseInt(baseHex.slice(1, 3), 16);
      const g1 = parseInt(baseHex.slice(3, 5), 16);
      const b1 = parseInt(baseHex.slice(5, 7), 16);
      const r2 = parseInt(mixHex.slice(1, 3), 16);
      const g2 = parseInt(mixHex.slice(3, 5), 16);
      const b2 = parseInt(mixHex.slice(5, 7), 16);
      return rgbToHex(r1 * w + r2 * (1 - w), g1 * w + g2 * (1 - w), b1 * w + b2 * (1 - w));
    }
    if (baseHex) return baseHex;
  }

  return null;
}

/**
 * Extracts `\definecolor` and `\colorlet` definitions from a LaTeX preamble/document.
 */
export function extractLatexColorMap(source: string): Record<string, string> {
  const map: Record<string, string> = { ...BUILTIN_LATEX_COLORS };
  const stripped = stripLatexComments(source);

  const defColorRegex = /\\definecolor\{([^}]+)\}\{([^}]+)\}\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = defColorRegex.exec(stripped)) !== null) {
    const name = match[1].trim().toLowerCase();
    const model = match[2].trim();
    const val = match[3].trim();

    if (model.toUpperCase() === 'HTML') {
      const hex = resolveLatexColorHex(val, map);
      if (hex) map[name] = hex;
    } else if (model === 'RGB') {
      const parts = val.split(',').map((s) => Number(s.trim()));
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        map[name] = rgbToHex(parts[0], parts[1], parts[2]);
      }
    } else if (model === 'rgb') {
      const parts = val.split(',').map((s) => Number(s.trim()));
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        map[name] = rgbToHex(parts[0] * 255, parts[1] * 255, parts[2] * 255);
      }
    } else if (model.toLowerCase() === 'gray') {
      const g = Number(val);
      if (Number.isFinite(g)) {
        const ch = g <= 1 ? g * 255 : g;
        map[name] = rgbToHex(ch, ch, ch);
      }
    }
  }

  const colorLetRegex = /\\colorlet\{([^}]+)\}\{([^}]+)\}/g;
  while ((match = colorLetRegex.exec(stripped)) !== null) {
    const alias = match[1].trim().toLowerCase();
    const target = resolveLatexColorHex(match[2], map);
    if (target) map[alias] = target;
  }

  return map;
}

interface ParsedMacroDef {
  name: string;
  argCount: number;
  defaultFirstArg?: string;
  body: string;
}

interface ParsedEnvDef {
  name: string;
  argCount: number;
  defaultFirstArg?: string;
  beginBody: string;
  endBody: string;
}

const PROTECTED_MACRO_NAMES = new Set([
  'section',
  'subsection',
  'subsubsection',
  'paragraph',
  'subparagraph',
  'textbf',
  'textit',
  'emph',
  'underline',
  'texttt',
  'textsc',
  'textsf',
  'textrm',
  'textcolor',
  'color',
  'href',
  'url',
  'nolinkurl',
  'item',
  'includegraphics',
  'newpage',
  'pagebreak',
  'clearpage',
  'labelitemi',
  'labelitemii',
  'headrulewidth',
  'footrulewidth',
  'baselinestretch',
  'arraystretch',
  'tabcolsep',
  'resumeSubheading',
  'resumeProjectHeading',
  'resumeSubSubheading',
  'resumeItem',
  'resumeSubItem',
  'resumeItemHeading',
  'resumeSubHeadingListStart',
  'resumeSubHeadingListEnd',
  'resumeItemListStart',
  'resumeItemListEnd',
  'cvsection',
  'cvSection',
  'rSection',
  'ressection',
  'resumeSection',
  'cvitem',
  'cvline',
  'cvdoubleitem',
  'cventry',
  'datedsubsection',
  'datedline',
]);

function readOptionalBracketValue(
  str: string,
  start: number,
): { value: string; nextIndex: number } | null {
  let idx = start;
  while (idx < str.length && /\s/.test(str[idx])) idx += 1;
  if (idx >= str.length || str[idx] !== '[') return null;
  let depth = 0;
  for (let i = idx; i < str.length; i += 1) {
    if (isEscapedAt(str, i)) continue;
    if (str[i] === '[') depth += 1;
    else if (str[i] === ']') {
      depth -= 1;
      if (depth === 0) {
        return { value: str.slice(idx + 1, i), nextIndex: i + 1 };
      }
    }
  }
  return null;
}

function substituteMacroParams(body: string, args: string[]): string {
  return body.replace(/#([1-9])/g, (_full, digit: string) => {
    const idx = Number(digit) - 1;
    return args[idx] ?? '';
  });
}

function parseMacroAndEnvDefs(preamble: string): {
  macros: Map<string, ParsedMacroDef>;
  envs: Map<string, ParsedEnvDef>;
} {
  const macros = new Map<string, ParsedMacroDef>();
  const envs = new Map<string, ParsedEnvDef>();
  const stripped = stripLatexComments(preamble);

  // 1. \newcommand / \renewcommand / \providecommand / \DeclareRobustCommand
  const cmdDefRegex =
    /\\(?:newcommand|renewcommand|providecommand|DeclareRobustCommand)\*?(?=[{\s\\])/g;
  let match: RegExpExecArray | null;
  while ((match = cmdDefRegex.exec(stripped)) !== null) {
    let cursor = match.index + match[0].length;
    while (cursor < stripped.length && /\s/.test(stripped[cursor])) cursor += 1;

    let cmdName = '';
    if (stripped[cursor] === '{') {
      const nameArg = readBracedArg(stripped, cursor, false);
      if (!nameArg) continue;
      cmdName = nameArg.value.trim().replace(/^\\/, '');
      cursor = nameArg.nextIndex;
    } else if (stripped[cursor] === '\\') {
      cursor += 1;
      const nameStart = cursor;
      while (cursor < stripped.length && /[a-zA-Z@]/.test(stripped[cursor])) cursor += 1;
      cmdName = stripped.slice(nameStart, cursor);
    }

    if (!cmdName || PROTECTED_MACRO_NAMES.has(cmdName)) continue;

    let argCount = 0;
    let defaultFirstArg: string | undefined;
    const countOpt = readOptionalBracketValue(stripped, cursor);
    if (countOpt) {
      const parsedCount = Number(countOpt.value.trim());
      if (Number.isInteger(parsedCount) && parsedCount >= 0 && parsedCount <= 9) {
        argCount = parsedCount;
        cursor = countOpt.nextIndex;
        const defaultOpt = readOptionalBracketValue(stripped, cursor);
        if (defaultOpt) {
          defaultFirstArg = defaultOpt.value;
          cursor = defaultOpt.nextIndex;
        }
      }
    }

    const bodyArg = readBracedArg(stripped, cursor, false);
    if (!bodyArg) continue;
    macros.set(cmdName, {
      name: cmdName,
      argCount,
      defaultFirstArg,
      body: bodyArg.value,
    });
  }

  // 2. Simple TeX `\def\name#1#2{body}` definitions
  const defRegex = /\\(?:gdef|edef|def)\\([a-zA-Z@]+)((?:#[1-9])*)\s*\{/g;
  while ((match = defRegex.exec(stripped)) !== null) {
    const cmdName = match[1];
    if (!cmdName || PROTECTED_MACRO_NAMES.has(cmdName) || macros.has(cmdName)) continue;
    const paramSpec = match[2] ?? '';
    const argCount = (paramSpec.match(/#[1-9]/g) ?? []).length;
    const openBraceIdx = match.index + match[0].length - 1;
    const bodyArg = readBracedArg(stripped, openBraceIdx, false);
    if (!bodyArg) continue;
    macros.set(cmdName, {
      name: cmdName,
      argCount,
      body: bodyArg.value,
    });
  }

  // 3. `\newenvironment` / `\renewenvironment`
  const envRegex = /\\(?:newenvironment|renewenvironment)\*?\s*\{([^}]+)\}/g;
  while ((match = envRegex.exec(stripped)) !== null) {
    const envName = match[1].trim();
    if (!envName || PROTECTED_MACRO_NAMES.has(envName)) continue;
    let cursor = match.index + match[0].length;
    let argCount = 0;
    let defaultFirstArg: string | undefined;
    const countOpt = readOptionalBracketValue(stripped, cursor);
    if (countOpt) {
      const parsedCount = Number(countOpt.value.trim());
      if (Number.isInteger(parsedCount) && parsedCount >= 0 && parsedCount <= 9) {
        argCount = parsedCount;
        cursor = countOpt.nextIndex;
        const defaultOpt = readOptionalBracketValue(stripped, cursor);
        if (defaultOpt) {
          defaultFirstArg = defaultOpt.value;
          cursor = defaultOpt.nextIndex;
        }
      }
    }
    const beginArg = readBracedArg(stripped, cursor, false);
    if (!beginArg) continue;
    const endArg = readBracedArg(stripped, beginArg.nextIndex, false);
    if (!endArg) continue;
    envs.set(envName, {
      name: envName,
      argCount,
      defaultFirstArg,
      beginBody: beginArg.value,
      endBody: endArg.value,
    });
  }

  return { macros, envs };
}

function expandBodyWithDefs(
  body: string,
  macros: Map<string, ParsedMacroDef>,
  envs: Map<string, ParsedEnvDef>,
): string {
  let current = body;
  const maxLen = 512 * 1024;

  for (let pass = 0; pass < 5; pass += 1) {
    let changed = false;

    // Expand \begin{env}...\end{env}
    if (envs.size > 0) {
      let out = '';
      let idx = 0;
      while (idx < current.length) {
        const beginIdx = current.indexOf('\\begin{', idx);
        if (beginIdx < 0) {
          out += current.slice(idx);
          break;
        }
        out += current.slice(idx, beginIdx);
        const nameArg = readBracedArg(current, beginIdx + 6, false);
        if (!nameArg) {
          out += '\\begin{';
          idx = beginIdx + 7;
          continue;
        }
        const envName = nameArg.value.trim();
        const def = envs.get(envName);
        if (!def) {
          out += current.slice(beginIdx, nameArg.nextIndex);
          idx = nameArg.nextIndex;
          continue;
        }
        let cursor = nameArg.nextIndex;
        const args: string[] = [];
        let startArgIdx = 0;
        if (def.argCount > 0 && def.defaultFirstArg !== undefined) {
          const opt = readOptionalBracketValue(current, cursor);
          if (opt) {
            args.push(opt.value);
            cursor = opt.nextIndex;
          } else {
            args.push(def.defaultFirstArg);
          }
          startArgIdx = 1;
        }
        let ok = true;
        for (let a = startArgIdx; a < def.argCount; a += 1) {
          const arg = readBracedArg(current, cursor, false);
          if (!arg) {
            ok = false;
            break;
          }
          args.push(arg.value);
          cursor = arg.nextIndex;
        }
        if (!ok) {
          out += current.slice(beginIdx, nameArg.nextIndex);
          idx = nameArg.nextIndex;
          continue;
        }
        changed = true;
        out += substituteMacroParams(def.beginBody, args);
        idx = cursor;
      }

      out = out.replace(/\\end\{([^}]+)\}/g, (full, envName: string) => {
        const def = envs.get(envName.trim());
        if (!def) return full;
        changed = true;
        return def.endBody;
      });
      current = out;
    }

    // Expand \macroName calls
    if (macros.size > 0) {
      let out = '';
      let idx = 0;
      while (idx < current.length) {
        const slashIdx = current.indexOf('\\', idx);
        if (slashIdx < 0) {
          out += current.slice(idx);
          break;
        }
        out += current.slice(idx, slashIdx);
        if (slashIdx + 1 >= current.length) {
          out += '\\';
          break;
        }
        const nextChar = current[slashIdx + 1];
        if (!/[a-zA-Z@]/.test(nextChar)) {
          out += current.slice(slashIdx, slashIdx + 2);
          idx = slashIdx + 2;
          continue;
        }
        let nameEnd = slashIdx + 1;
        while (nameEnd < current.length && /[a-zA-Z@]/.test(current[nameEnd])) {
          nameEnd += 1;
        }
        const cmdName = current.slice(slashIdx + 1, nameEnd);
        let cursor = nameEnd;
        if (current[cursor] === '*') cursor += 1;

        const def = macros.get(cmdName);
        if (!def || def.body.includes(`\\${cmdName}`)) {
          out += current.slice(slashIdx, cursor);
          idx = cursor;
          continue;
        }

        const args: string[] = [];
        let startArgIdx = 0;
        if (def.argCount > 0 && def.defaultFirstArg !== undefined) {
          const opt = readOptionalBracketValue(current, cursor);
          if (opt) {
            args.push(opt.value);
            cursor = opt.nextIndex;
          } else {
            args.push(def.defaultFirstArg);
          }
          startArgIdx = 1;
        }

        let ok = true;
        for (let a = startArgIdx; a < def.argCount; a += 1) {
          const arg = readBracedArg(current, cursor, false);
          if (!arg) {
            ok = false;
            break;
          }
          args.push(arg.value);
          cursor = arg.nextIndex;
        }

        if (!ok) {
          out += current.slice(slashIdx, cursor);
          idx = cursor;
          continue;
        }

        changed = true;
        out += substituteMacroParams(def.body, args);
        idx = cursor;
      }
      current = out;
    }

    if (!changed || current.length > maxLen) break;
  }

  return current;
}

/**
 * Expands user-defined preamble and local `.cls`/`.sty` `\newcommand`, `\renewcommand`,
 * `\providecommand`, `\def`, and `\newenvironment` macros across the document body.
 */
export function expandLatexUserMacros(source: string): string {
  const beginDocIdx = source.indexOf('\\begin{document}');
  if (beginDocIdx < 0) {
    const { macros, envs } = parseMacroAndEnvDefs(source);
    if (macros.size === 0 && envs.size === 0) return source;
    return expandBodyWithDefs(source, macros, envs);
  }

  const preamble = source.slice(0, beginDocIdx);
  const rest = source.slice(beginDocIdx);
  const { macros, envs } = parseMacroAndEnvDefs(preamble);
  if (macros.size === 0 && envs.size === 0) return source;

  const endDocIdx = rest.indexOf('\\end{document}');
  const innerBody = endDocIdx >= 0 ? rest.slice(0, endDocIdx) : rest;
  const trailer = endDocIdx >= 0 ? rest.slice(endDocIdx) : '';
  const expanded = expandBodyWithDefs(innerBody, macros, envs);
  return `${preamble}${expanded}${trailer}`;
}

/**
 * Sanitizes a LaTeX `\href` / `\url` target and allows only safe `https:`, `http:`, `mailto:`, `tel:` protocols.
 */
export function sanitizeLatexHrefUrl(rawUrl: string): string {
  let url = rawUrl
    .trim()
    .replace(/\\nolinkurl\{([^}]*)\}/g, '$1')
    .replace(/\\([%#&_~])/g, '$1')
    .replace(/[{}]/g, '')
    .trim();

  if (!url) return '';
  if (/^(?:javascript|data|vbscript|file):/i.test(url)) return '';
  if (/^(?:https?|mailto|tel):/i.test(url)) return url;

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) {
    return `mailto:${url}`;
  }
  if (/^(?:www\.)?[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/.test(url) && !/\s/.test(url)) {
    return `https://${url.replace(/^\/+/, '')}`;
  }

  return '';
}

const MATH_TOKEN_MAP: Record<string, string> = {
  bullet: '•',
  cdot: '·',
  circ: '◦',
  star: '★',
  times: '×',
  div: '÷',
  pm: '±',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  rightarrow: '→',
  to: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  infty: '∞',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  pi: 'π',
  sigma: 'σ',
  omega: 'ω',
  Sigma: 'Σ',
  Delta: 'Δ',
  Omega: 'Ω',
  quad: ' ',
  qquad: '  ',
  mid: '|',
  vert: '|',
  percent: '%',
};

function convertMathInlineToText(mathContent: string): string {
  let out = mathContent.trim();
  out = out
    .replace(/\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt)\{([^}]*)\}/g, '$1')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\([a-zA-Z]+)/g, (_full, name: string) => MATH_TOKEN_MAP[name] ?? '')
    .replace(/\^\{([^}]*)\}/g, '$1')
    .replace(/_\{([^}]*)\}/g, '$1')
    .replace(/[\^_]([a-zA-Z0-9])/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ');
  return out;
}

const FA_NAME_TO_ICON: Array<[RegExp, LatexInlineIcon]> = [
  [/phone|mobile|call/i, 'phone'],
  [/envelope|mail|at/i, 'email'],
  [/linkedin/i, 'linkedin'],
  [/github|gitlab|code-?branch/i, 'github'],
  [/globe|internet|earth|home-?page|world/i, 'globe'],
  [/map-?marker|location|pin|home/i, 'location'],
  [/calendar|clock|date/i, 'calendar'],
  [/external-?link|link|chain/i, 'link'],
];

function mapFontAwesomeToIcon(cmdOrName: string): LatexInlineIcon | null {
  const clean = cmdOrName.replace(/^fa/i, '').trim();
  for (const [pattern, icon] of FA_NAME_TO_ICON) {
    if (pattern.test(clean)) return icon;
  }
  return 'link';
}

const SIZE_SM_CMDS = new Set(['tiny', 'scriptsize', 'footnotesize', 'small']);
const SIZE_LG_CMDS = new Set(['large', 'Large']);
const SIZE_XL_CMDS = new Set(['LARGE', 'huge', 'Huge']);
const SILENT_SINGLE_ARG_CMDS = new Set([
  'vspace',
  'hspace',
  'label',
  'phantom',
  'hphantom',
  'vphantom',
  'rule',
  'definecolor',
  'colorlet',
  'pagestyle',
  'thispagestyle',
  'pagenumbering',
  'hypersetup',
  'geometry',
  'setlength',
  'addtolength',
  'setlist',
  'bibliographystyle',
  'bibliography',
]);

function sameStyle(a: LatexInlineStyle, b: LatexInlineStyle): boolean {
  return (
    Boolean(a.bold) === Boolean(b.bold) &&
    Boolean(a.italic) === Boolean(b.italic) &&
    Boolean(a.underline) === Boolean(b.underline) &&
    Boolean(a.mono) === Boolean(b.mono) &&
    Boolean(a.smallCaps) === Boolean(b.smallCaps) &&
    a.color === b.color &&
    a.href === b.href &&
    a.scale === b.scale &&
    a.icon === b.icon
  );
}

function appendRun(target: LatexInlineRun[], text: string, style: LatexInlineStyle) {
  if (!text) return;
  const last = target[target.length - 1];
  if (last && !last.icon && !style.icon && sameStyle(last, style)) {
    last.text += text;
    return;
  }
  target.push({ text, ...style });
}

function splitPlainTextWithBareUrls(
  text: string,
  baseStyle: LatexInlineStyle,
  out: LatexInlineRun[],
) {
  if (baseStyle.href || !/(?:https?:\/\/|mailto:|www\.)/i.test(text)) {
    appendRun(out, text, baseStyle);
    return;
  }

  const regex = /(https?:\/\/[^\s<>()]+|mailto:[^\s<>()]+|www\.[^\s<>()]+\.[^\s<>()]+)/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      appendRun(out, text.slice(lastIndex, match.index), baseStyle);
    }
    let matched = match[0];
    let trailingPunct = '';
    while (/[.,;:!?)]$/.test(matched)) {
      trailingPunct = matched.slice(-1) + trailingPunct;
      matched = matched.slice(0, -1);
    }
    const safeUrl = sanitizeLatexHrefUrl(matched);
    if (safeUrl) {
      appendRun(out, matched, { ...baseStyle, href: safeUrl });
    } else {
      appendRun(out, matched, baseStyle);
    }
    if (trailingPunct) {
      appendRun(out, trailingPunct, baseStyle);
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    appendRun(out, text.slice(lastIndex), baseStyle);
  }
}

export interface ParseInlineRunsOptions {
  preserveNewlines?: boolean;
}

/**
 * Parses arbitrary inline LaTeX markup (`\href`, `\url`, `\textbf`, `\textit`, `\underline`,
 * `\texttt`, `\textsc`, `\textcolor`, `$...$`, FontAwesome icons, scoped styles, escaped chars)
 * into styled inline runs for HTML preview and PDF link annotations.
 */
export function parseLatexInlineRuns(
  raw: string,
  colorMap: Record<string, string> = BUILTIN_LATEX_COLORS,
  options: ParseInlineRunsOptions = {},
): LatexInlineRun[] {
  const source = stripLatexComments(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/---/g, '—')
    .replace(/(\s)--(\s)/g, '$1–$2')
    .replace(/(\d)--(\d|[A-Za-z])/g, '$1–$2')
    .replace(/``/g, '“')
    .replace(/''/g, '”');

  const out: LatexInlineRun[] = [];

  const parseSegment = (
    input: string,
    start: number,
    end: number,
    initialStyle: LatexInlineStyle,
    transformCase?: 'upper' | 'lower',
  ) => {
    let style: LatexInlineStyle = { ...initialStyle };
    let cursor = start;

    const emitPlain = (segment: string) => {
      if (!segment) return;
      const collapsed = options.preserveNewlines
        ? segment.replace(/[ \t\f\v]+/g, ' ')
        : segment.replace(/\s+/g, ' ');
      const transformed =
        transformCase === 'upper'
          ? collapsed.toUpperCase()
          : transformCase === 'lower'
            ? collapsed.toLowerCase()
            : collapsed;
      splitPlainTextWithBareUrls(transformed, style, out);
    };

    while (cursor < end) {
      const ch = input[cursor];

      // 1. Scoped group `{ ... }`
      if (ch === '{') {
        const groupArg = readBracedArg(input, cursor, false);
        if (groupArg && groupArg.nextIndex <= end) {
          parseSegment(input, cursor + 1, groupArg.nextIndex - 1, { ...style }, transformCase);
          cursor = groupArg.nextIndex;
          continue;
        }
        cursor += 1;
        continue;
      }

      if (ch === '}') {
        cursor += 1;
        continue;
      }

      // 2. Non-breaking space `~`
      if (ch === '~') {
        emitPlain(' ');
        cursor += 1;
        continue;
      }

      // 3. Inline math `$ ... $`
      if (ch === '$') {
        if (input[cursor + 1] === '$') {
          const closeIdx = input.indexOf('$$', cursor + 2);
          if (closeIdx >= 0 && closeIdx < end) {
            emitPlain(convertMathInlineToText(input.slice(cursor + 2, closeIdx)));
            cursor = closeIdx + 2;
            continue;
          }
        }
        let closeIdx = cursor + 1;
        while (closeIdx < end) {
          if (input[closeIdx] === '$' && !isEscapedAt(input, closeIdx)) break;
          closeIdx += 1;
        }
        if (closeIdx < end && input[closeIdx] === '$') {
          emitPlain(convertMathInlineToText(input.slice(cursor + 1, closeIdx)));
          cursor = closeIdx + 1;
          continue;
        }
        emitPlain('$');
        cursor += 1;
        continue;
      }

      // 4. LaTeX command `\`
      if (ch === '\\') {
        if (cursor + 1 >= end) break;
        const nextChar = input[cursor + 1];

        // Escaped single punctuation
        if (nextChar === '\\') {
          if (input[cursor + 2] === '[') {
            const afterOpt = readOptionalBracketValue(input, cursor + 2);
            cursor = afterOpt ? afterOpt.nextIndex : cursor + 2;
          } else {
            cursor += 2;
          }
          emitPlain(options.preserveNewlines ? '\n' : ' ');
          continue;
        }

        if (nextChar === '(') {
          const closeMath = input.indexOf('\\)', cursor + 2);
          if (closeMath >= 0 && closeMath < end) {
            emitPlain(convertMathInlineToText(input.slice(cursor + 2, closeMath)));
            cursor = closeMath + 2;
            continue;
          }
        }

        if ('&%$#_{}'.includes(nextChar)) {
          emitPlain(nextChar);
          cursor += 2;
          continue;
        }

        if (nextChar === '~' || nextChar === '^') {
          if (input.slice(cursor + 2, cursor + 4) === '{}') {
            emitPlain(nextChar);
            cursor += 4;
          } else {
            emitPlain(nextChar);
            cursor += 2;
          }
          continue;
        }

        if (',;:! '.includes(nextChar)) {
          emitPlain(' ');
          cursor += 2;
          continue;
        }

        if (nextChar === '/') {
          cursor += 2;
          continue;
        }

        // Control word `\<letters>`
        if (/[a-zA-Z@]/.test(nextChar)) {
          let nameEnd = cursor + 1;
          while (nameEnd < end && /[a-zA-Z@]/.test(input[nameEnd])) {
            nameEnd += 1;
          }
          const cmd = input.slice(cursor + 1, nameEnd);
          let afterCmd = nameEnd;
          if (input[afterCmd] === '*') afterCmd += 1;
          cursor = afterCmd;

          // Consume trailing `{}` if e.g. `\LaTeX{}`
          const consumeEmptyParens = () => {
            if (input.slice(cursor, cursor + 2) === '{}') cursor += 2;
          };

          // Verbatim `\verb|...|`
          if (cmd === 'verb' && cursor < end) {
            const delim = input[cursor];
            const closeVerb = input.indexOf(delim, cursor + 1);
            if (closeVerb >= 0 && closeVerb < end) {
              appendRun(out, input.slice(cursor + 1, closeVerb), { ...style, mono: true });
              cursor = closeVerb + 1;
              continue;
            }
          }

          // Clickable links: \href[opt]{url}{label}
          if (cmd === 'href') {
            const urlArg = readBracedArg(input, cursor, true);
            const labelArg = urlArg ? readBracedArg(input, urlArg.nextIndex, false) : null;
            if (urlArg && labelArg && labelArg.nextIndex <= end) {
              const safeUrl = sanitizeLatexHrefUrl(urlArg.value);
              const linkStyle: LatexInlineStyle = safeUrl
                ? { ...style, href: safeUrl }
                : { ...style };
              const beforeLen = out.length;
              parseSegment(
                input,
                labelArg.nextIndex - labelArg.value.length - 1,
                labelArg.nextIndex - 1,
                linkStyle,
                transformCase,
              );
              if (out.length === beforeLen && safeUrl) {
                appendRun(out, safeUrl.replace(/^(?:mailto:|tel:)/i, ''), linkStyle);
              }
              cursor = labelArg.nextIndex;
              continue;
            }
          }

          // \url{url} or \nolinkurl{url}
          if (cmd === 'url' || cmd === 'nolinkurl') {
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              const safeUrl = sanitizeLatexHrefUrl(arg.value);
              const display = arg.value
                .trim()
                .replace(/\\([%#&_~])/g, '$1');
              appendRun(out, display || safeUrl, {
                ...style,
                ...(cmd === 'url' && safeUrl ? { href: safeUrl } : {}),
                ...(cmd === 'nolinkurl' && safeUrl ? { href: safeUrl } : {}),
              });
              cursor = arg.nextIndex;
              continue;
            }
          }

          // \mailto{addr} / \email{addr}
          if (cmd === 'mailto' || cmd === 'email') {
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              const addr = arg.value.trim();
              const safeUrl = sanitizeLatexHrefUrl(`mailto:${addr}`);
              appendRun(out, addr, { ...style, ...(safeUrl ? { href: safeUrl } : {}) });
              cursor = arg.nextIndex;
              continue;
            }
          }

          // \textcolor[opt]{color}{text}
          if (cmd === 'textcolor') {
            const colorArg = readBracedArg(input, cursor, true);
            const textArg = colorArg ? readBracedArg(input, colorArg.nextIndex, false) : null;
            if (colorArg && textArg && textArg.nextIndex <= end) {
              const hex = resolveLatexColorHex(colorArg.value, colorMap);
              parseSegment(
                input,
                textArg.nextIndex - textArg.value.length - 1,
                textArg.nextIndex - 1,
                hex ? { ...style, color: hex } : { ...style },
                transformCase,
              );
              cursor = textArg.nextIndex;
              continue;
            }
          }

          // Scoped \color{color}
          if (cmd === 'color') {
            const colorArg = readBracedArg(input, cursor, true);
            if (colorArg && colorArg.nextIndex <= end) {
              const hex = resolveLatexColorHex(colorArg.value, colorMap);
              if (hex) style = { ...style, color: hex };
              cursor = colorArg.nextIndex;
              continue;
            }
          }

          // Formatting brace commands
          const inlineStylePatch: Partial<LatexInlineStyle> | null =
            cmd === 'textbf'
              ? { bold: true }
              : cmd === 'textit' || cmd === 'emph'
                ? { italic: true }
                : cmd === 'underline' || cmd === 'ul'
                  ? { underline: true }
                  : cmd === 'texttt' || cmd === 'code'
                    ? { mono: true }
                    : cmd === 'textsc'
                      ? { smallCaps: true }
                      : null;

          if (inlineStylePatch) {
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              parseSegment(
                input,
                arg.nextIndex - arg.value.length - 1,
                arg.nextIndex - 1,
                { ...style, ...inlineStylePatch },
                transformCase,
              );
              cursor = arg.nextIndex;
              continue;
            }
          }

          if (cmd === 'MakeUppercase' || cmd === 'MakeTextUppercase' || cmd === 'uppercase') {
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              parseSegment(
                input,
                arg.nextIndex - arg.value.length - 1,
                arg.nextIndex - 1,
                { ...style },
                'upper',
              );
              cursor = arg.nextIndex;
              continue;
            }
          }

          if (cmd === 'MakeLowercase' || cmd === 'lowercase') {
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              parseSegment(
                input,
                arg.nextIndex - arg.value.length - 1,
                arg.nextIndex - 1,
                { ...style },
                'lower',
              );
              cursor = arg.nextIndex;
              continue;
            }
          }

          // Unwrap transparent inline wrappers `\textnormal`, `\textsf`, `\textrm`, `\mbox`, `\fbox`, etc.
          if (
            cmd === 'textnormal' ||
            cmd === 'textsf' ||
            cmd === 'textrm' ||
            cmd === 'text' ||
            cmd === 'mbox' ||
            cmd === 'fbox' ||
            cmd === 'boxed' ||
            cmd === 'centerline' ||
            cmd === 'textrm' ||
            cmd === 'mathrm' ||
            cmd === 'textls' ||
            cmd === 'enquote' ||
            cmd === 'say'
          ) {
            const arg = readBracedArg(input, cursor, true);
            if (arg && arg.nextIndex <= end) {
              parseSegment(
                input,
                arg.nextIndex - arg.value.length - 1,
                arg.nextIndex - 1,
                { ...style },
                transformCase,
              );
              cursor = arg.nextIndex;
              continue;
            }
          }

          // Style switch commands inside group: \bfseries, \bf, \itshape, \it, \scshape, \ttfamily...
          if (cmd === 'bfseries' || cmd === 'bf') {
            style = { ...style, bold: true };
            continue;
          }
          if (cmd === 'itshape' || cmd === 'it' || cmd === 'slshape') {
            style = { ...style, italic: true };
            continue;
          }
          if (cmd === 'scshape' || cmd === 'sc') {
            style = { ...style, smallCaps: true };
            continue;
          }
          if (cmd === 'ttfamily' || cmd === 'tt') {
            style = { ...style, mono: true };
            continue;
          }
          if (cmd === 'mdseries' || cmd === 'upshape' || cmd === 'normalfont') {
            style = { ...style, bold: false, italic: false, smallCaps: false, mono: false };
            continue;
          }

          // Size commands (brace arg OR switch)
          if (SIZE_SM_CMDS.has(cmd) || SIZE_LG_CMDS.has(cmd) || SIZE_XL_CMDS.has(cmd) || cmd === 'normalsize') {
            const scaleVal: LatexInlineStyle['scale'] = SIZE_SM_CMDS.has(cmd)
              ? 'sm'
              : SIZE_LG_CMDS.has(cmd)
                ? 'lg'
                : SIZE_XL_CMDS.has(cmd)
                  ? 'xl'
                  : undefined;
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              parseSegment(
                input,
                arg.nextIndex - arg.value.length - 1,
                arg.nextIndex - 1,
                { ...style, scale: scaleVal },
                transformCase,
              );
              cursor = arg.nextIndex;
              continue;
            }
            style = { ...style, scale: scaleVal };
            continue;
          }

          // FontAwesome icons
          if (cmd === 'faIcon') {
            const arg = readBracedArg(input, cursor, false);
            if (arg && arg.nextIndex <= end) {
              const icon = mapFontAwesomeToIcon(arg.value);
              if (icon) out.push({ text: '', ...style, icon });
              cursor = arg.nextIndex;
              continue;
            }
          }
          if (/^fa[A-Z]/.test(cmd)) {
            consumeEmptyParens();
            const icon = mapFontAwesomeToIcon(cmd);
            if (icon) out.push({ text: '', ...style, icon });
            continue;
          }

          // Common typographic macros
          if (cmd === 'LaTeX') {
            consumeEmptyParens();
            emitPlain('LaTeX');
            continue;
          }
          if (cmd === 'TeX') {
            consumeEmptyParens();
            emitPlain('TeX');
            continue;
          }
          if (cmd === 'copyright') {
            consumeEmptyParens();
            emitPlain('©');
            continue;
          }
          if (cmd === 'textregistered') {
            consumeEmptyParens();
            emitPlain('®');
            continue;
          }
          if (cmd === 'texttrademark') {
            consumeEmptyParens();
            emitPlain('™');
            continue;
          }
          if (cmd === 'textbullet' || cmd === 'bullet') {
            consumeEmptyParens();
            emitPlain('•');
            continue;
          }
          if (cmd === 'textbar') {
            consumeEmptyParens();
            emitPlain('|');
            continue;
          }
          if (cmd === 'textendash') {
            consumeEmptyParens();
            emitPlain('–');
            continue;
          }
          if (cmd === 'textemdash') {
            consumeEmptyParens();
            emitPlain('—');
            continue;
          }
          if (cmd === 'textellipsis' || cmd === 'dots' || cmd === 'ldots') {
            consumeEmptyParens();
            emitPlain('...');
            continue;
          }
          if (cmd === 'textbackslash') {
            consumeEmptyParens();
            emitPlain('\\');
            continue;
          }
          if (cmd === 'textasciitilde') {
            consumeEmptyParens();
            emitPlain('~');
            continue;
          }
          if (cmd === 'textasciicircum') {
            consumeEmptyParens();
            emitPlain('^');
            continue;
          }
          if (cmd === 'slash') {
            emitPlain('/');
            continue;
          }
          if (cmd === 'newline' || cmd === 'par') {
            emitPlain(options.preserveNewlines ? '\n' : ' ');
            continue;
          }
          if (cmd === 'quad' || cmd === 'qquad' || cmd === 'enspace' || cmd === 'thinspace' || cmd === 'hfill') {
            emitPlain(' ');
            continue;
          }
          if (cmd === 'today') {
            emitPlain(
              new Date().toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              }),
            );
            continue;
          }

          if (cmd === 'begin' || cmd === 'end') {
            const envArg = readBracedArg(input, cursor, false);
            if (envArg && envArg.nextIndex <= end) {
              cursor = envArg.nextIndex;
              if (cmd === 'begin') {
                const afterOpt = readOptionalBracketValue(input, cursor);
                if (afterOpt && afterOpt.nextIndex <= end) cursor = afterOpt.nextIndex;
                // Consume required argument for e.g. \begin{tabular}{lll} or \begin{minipage}{0.48\textwidth}
                if (
                  /^(?:tabular\*?|tabularx|longtable|array|minipage|paracol|multicols|adjustbox|tcolorbox)$/.test(
                    envArg.value.trim(),
                  )
                ) {
                  const reqArg = readBracedArg(input, cursor, false);
                  if (reqArg && reqArg.nextIndex <= end) cursor = reqArg.nextIndex;
                  const afterWidthOpt = readOptionalBracketValue(input, cursor);
                  if (afterWidthOpt && afterWidthOpt.nextIndex <= end) cursor = afterWidthOpt.nextIndex;
                  if (envArg.value.trim() === 'tabular*' || envArg.value.trim() === 'tabularx') {
                    const specArg = readBracedArg(input, cursor, false);
                    if (specArg && specArg.nextIndex <= end) cursor = specArg.nextIndex;
                  }
                }
              }
            }
            continue;
          }

          if (cmd === 'multicolumn') {
            const spanArg = readBracedArg(input, cursor, false);
            const alignArg = spanArg ? readBracedArg(input, spanArg.nextIndex, false) : null;
            const contentArg = alignArg ? readBracedArg(input, alignArg.nextIndex, false) : null;
            if (contentArg && contentArg.nextIndex <= end) {
              parseSegment(
                input,
                contentArg.nextIndex - contentArg.value.length - 1,
                contentArg.nextIndex - 1,
                { ...style },
                transformCase,
              );
              cursor = contentArg.nextIndex;
              continue;
            }
          }

          // Silently consume layout/non-text commands with optional/required arguments
          if (SILENT_SINGLE_ARG_CMDS.has(cmd)) {
            if (cmd === 'rule') {
              const first = readBracedArg(input, cursor, true);
              const second = first ? readBracedArg(input, first.nextIndex, false) : null;
              if (second && second.nextIndex <= end) cursor = second.nextIndex;
              continue;
            }
            const arg = readBracedArg(input, cursor, true);
            if (arg && arg.nextIndex <= end) cursor = arg.nextIndex;
            continue;
          }

          // Unknown formatting wrapper with `{inner}` -> render inner cleanly
          const unknownArg = readBracedArg(input, cursor, false);
          if (unknownArg && unknownArg.nextIndex <= end) {
            parseSegment(
              input,
              unknownArg.nextIndex - unknownArg.value.length - 1,
              unknownArg.nextIndex - 1,
              { ...style },
              transformCase,
            );
            cursor = unknownArg.nextIndex;
          }
          continue;
        }

        // Unrecognized backslash symbol -> consume backslash
        cursor += 2;
        continue;
      }

      // 5. Regular plain text run up to next special delimiter
      let textEnd = cursor + 1;
      while (textEnd < end) {
        const nextCh = input[textEnd];
        if (nextCh === '\\' || nextCh === '{' || nextCh === '}' || nextCh === '$' || nextCh === '~') {
          break;
        }
        textEnd += 1;
      }
      emitPlain(input.slice(cursor, textEnd));
      cursor = textEnd;
    }
  };

  parseSegment(source, 0, source.length, {});

  // Trim leading/trailing pure whitespace while keeping non-empty icon runs
  while (out.length > 0 && !out[0].icon && !out[0].text.trim()) {
    out.shift();
  }
  if (out.length > 0 && !out[0].icon) {
    out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, '') };
  }
  while (out.length > 0 && !out[out.length - 1].icon && !out[out.length - 1].text.trim()) {
    out.pop();
  }
  if (out.length > 0 && !out[out.length - 1].icon) {
    out[out.length - 1] = {
      ...out[out.length - 1],
      text: out[out.length - 1].text.replace(/\s+$/, ''),
    };
  }

  return out;
}

export function runsToPlainText(runs: LatexInlineRun[]): string {
  return runs.map((r) => r.text).join('').replace(/[ \t]+/g, ' ').trim();
}

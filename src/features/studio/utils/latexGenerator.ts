import { getTemplateMeta } from '@/features/templates/constants/templates';
import type {
  AchievementItem,
  BuiltinSectionId,
  CertificationItem,
  CustomSectionItem,
  EducationItem,
  ExperienceItem,
  LatexDiagnostic,
  LinkItem,
  ProjectItem,
  ResumeDocument,
  SectionId,
} from '@/features/studio/types/resume';
import {
  extractCustomItemId,
  getSectionDisplayLabel,
  isCustomSectionId,
} from './sectionStatus';

export function isEscapedAt(text: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

export function stripLatexComments(source: string): string {
  return source
    .split('\n')
    .map((line) => {
      for (let i = 0; i < line.length; i += 1) {
        if (line[i] === '%' && !isEscapedAt(line, i)) {
          // Do not strip percent-encoding like %20 inside \href{...}, \url{...}, or \nolinkurl{...}
          const prefix = line.slice(0, i);
          if (/\\(?:href|url|nolinkurl)(?:\[[^\]]*\])?\{[^}]*$/.test(prefix)) {
            continue;
          }
          return prefix;
        }
      }
      return line;
    })
    .join('\n');
}

function skipWhitespace(str: string, start: number): number {
  let idx = start;
  while (idx < str.length && /\s/.test(str[idx])) {
    idx += 1;
  }
  return idx;
}

function skipOptionalBracketArg(str: string, start: number): number {
  const idx = skipWhitespace(str, start);
  if (idx >= str.length || str[idx] !== '[') return start;
  let depth = 0;
  for (let i = idx; i < str.length; i += 1) {
    if (isEscapedAt(str, i)) continue;
    if (str[i] === '[') depth += 1;
    else if (str[i] === ']') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return start;
}

export function readBracedArg(
  str: string,
  start: number,
  allowOptionalBefore = true,
): { value: string; nextIndex: number } | null {
  let idx = skipWhitespace(str, start);
  if (allowOptionalBefore && str[idx] === '[') {
    idx = skipWhitespace(str, skipOptionalBracketArg(str, idx));
  }
  if (idx >= str.length || str[idx] !== '{') return null;

  let depth = 0;
  const contentStart = idx + 1;
  for (let i = idx; i < str.length; i += 1) {
    if (isEscapedAt(str, i)) continue;
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { value: str.slice(contentStart, i), nextIndex: i + 1 };
      }
    }
  }
  return null;
}

export function readCommandChainArgs(
  str: string,
  startAfterCmd: number,
  count: number,
): { args: string[]; nextIndex: number } | null {
  const args: string[] = [];
  let cursor = startAfterCmd;
  for (let i = 0; i < count; i += 1) {
    const arg = readBracedArg(str, cursor, i === 0);
    if (!arg) return null;
    args.push(arg.value);
    cursor = arg.nextIndex;
  }
  return { args, nextIndex: cursor };
}

function replaceBalancedCommands(
  input: string,
  cmdNames: string[],
  argCount: number,
  replacer: (args: string[], cmdName: string) => string,
): string {
  const pattern = new RegExp(`\\\\(${cmdNames.join('|')})\\*?(?![a-zA-Z])`, 'g');
  let output = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    const cmdStart = match.index;
    const afterCmd = pattern.lastIndex;
    if (cmdStart > 0 && isEscapedAt(input, cmdStart)) {
      continue;
    }
    const chain = readCommandChainArgs(input, afterCmd, argCount);
    if (!chain) continue;
    output += input.slice(lastIndex, cmdStart) + replacer(chain.args, match[1]);
    lastIndex = chain.nextIndex;
    pattern.lastIndex = chain.nextIndex;
  }

  output += input.slice(lastIndex);
  return output;
}

const ENV_WITH_REQUIRED_SPEC_ARGS = new Set([
  'tabular',
  'tabular*',
  'tabularx',
  'longtable',
  'array',
  'minipage',
  'paracol',
  'multicols',
  'tcolorbox',
  'adjustbox',
]);

/**
 * Strips `\begin{env}[opt]{arg1}[opt]{arg2}` tags using brace-balanced scanning so
 * nested-brace column specs like `{@{}Xr@{}}` or `{@{\extracolsep{\fill}}lr}` never leak.
 */
export function stripEnvironmentBeginTags(source: string, replacement = ' '): string {
  const rx = /\\begin\{([^}]+)\}/g;
  let out = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = rx.exec(source)) !== null) {
    if (match.index > 0 && isEscapedAt(source, match.index)) continue;
    const envName = match[1].trim();
    let cursor = skipOptionalBracketArg(source, rx.lastIndex);
    if (ENV_WITH_REQUIRED_SPEC_ARGS.has(envName)) {
      const arg1 = readBracedArg(source, cursor, false);
      if (arg1) {
        cursor = skipOptionalBracketArg(source, arg1.nextIndex);
        if (envName === 'tabular*' || envName === 'tabularx') {
          const arg2 = readBracedArg(source, cursor, false);
          if (arg2) {
            cursor = arg2.nextIndex;
          }
        }
      }
    }
    out += source.slice(lastIndex, match.index) + replacement;
    lastIndex = cursor;
    rx.lastIndex = cursor;
  }

  out += source.slice(lastIndex);
  return out;
}

const WRAPPER_TEXT_COMMANDS = [
  'textbf',
  'textit',
  'emph',
  'underline',
  'textsc',
  'textsf',
  'texttt',
  'textrm',
  'textnormal',
  'MakeUppercase',
  'MakeLowercase',
  'MakeTextUppercase',
  'uppercase',
  'lowercase',
  'textls',
  'centerline',
  'text',
  'mathrm',
  'mathbf',
  'mathit',
  'mbox',
  'fbox',
  'small',
  'footnotesize',
  'scriptsize',
  'tiny',
  'normalsize',
  'large',
  'Large',
  'LARGE',
  'huge',
  'Huge',
  'subsection',
  'subsubsection',
  'paragraph',
  'subparagraph',
  'resumeItem',
  'resumeSubItem',
  'resumeItemHeading',
  'cvlistitem',
  'heading',
  'name',
  'tagline',
  'position',
];

const DISCARD_SINGLE_ARG_COMMANDS = [
  'vspace',
  'hspace',
  'color',
  'pagestyle',
  'thispagestyle',
  'fancyhf',
  'faIcon',
  'includegraphics',
  'hypersetup',
  'geometry',
  'pagenumbering',
  'setmainfont',
  'setsansfont',
  'setmonofont',
  'lstset',
  'bibliographystyle',
  'bibliography',
  'phantom',
  'hphantom',
  'vphantom',
];

export function cleanLatexText(raw: string, preserveNewlines = false): string {
  let text = stripLatexComments(raw);

  // Protect literal escaped braces and common TeX symbols before unwrapping macros
  text = text
    .replace(/\\textbackslash\{\}/g, '\\')
    .replace(/\\textasciitilde\{\}/g, '~')
    .replace(/\\textasciicircum\{\}/g, '^')
    .replace(/\\\{/g, '\uE001')
    .replace(/\\\}/g, '\uE002')
    .replace(/\\LaTeX(?![a-zA-Z])/g, 'LaTeX')
    .replace(/\\TeX(?![a-zA-Z])/g, 'TeX')
    .replace(/\\copyright(?![a-zA-Z])/g, '©')
    .replace(/\\textregistered(?![a-zA-Z])/g, '®')
    .replace(/\\texttrademark(?![a-zA-Z])/g, '™')
    .replace(/\\textendash(?![a-zA-Z])/g, '–')
    .replace(/\\textemdash(?![a-zA-Z])/g, '—')
    .replace(/\\(?:textellipsis|dots|ldots)(?![a-zA-Z])/g, '...')
    .replace(/\\slash(?![a-zA-Z])/g, '/');

  // Drop preamble/layout declaration lines that slip inside snippets
  text = text
    .replace(/\\definecolor(?:\{[^}]*\}){3}/g, '')
    .replace(/\\colorlet\{[^}]*\}\{[^}]*\}/g, '')
    .replace(/\\rule(?:\[[^\]]*\])?(?:\{[^}]*\}){2}/g, '')
    .replace(/\\(?:titleformat|titlespacing|setlength|addtolength|renewcommand|newcommand|providecommand|setlist|newenvironment)\*?(?:\[[^\]]*\])*(?:\{[^}]*\}){1,4}/g, '');

  for (let pass = 0; pass < 6; pass += 1) {
    const before = text;
    text = replaceBalancedCommands(text, ['href'], 2, ([url, label]) => label.trim() || url.trim());
    text = replaceBalancedCommands(text, ['url'], 1, ([url]) => url.trim());
    text = replaceBalancedCommands(text, ['textcolor'], 2, ([, inner]) => inner);
    text = replaceBalancedCommands(text, ['resumeSubheading'], 4, (args) =>
      args.filter((a) => a.trim()).join(' — '),
    );
    text = replaceBalancedCommands(text, ['resumeProjectHeading', 'datedsubsection', 'datedline'], 2, (args) =>
      args.filter((a) => a.trim()).join(' | '),
    );
    text = replaceBalancedCommands(text, ['resumeSubSubheading'], 2, (args) =>
      args.filter((a) => a.trim()).join(' — '),
    );
    text = replaceBalancedCommands(text, ['cvitem', 'cvline'], 2, ([label, desc]) =>
      label.trim() ? `${label.trim()}: ${desc.trim()}` : desc.trim(),
    );
    text = replaceBalancedCommands(text, ['cvdoubleitem'], 4, ([l1, d1, l2, d2]) =>
      [l1.trim() ? `${l1.trim()}: ${d1.trim()}` : d1.trim(), l2.trim() ? `${l2.trim()}: ${d2.trim()}` : d2.trim()]
        .filter(Boolean)
        .join(' | '),
    );
    text = replaceBalancedCommands(text, ['cventry'], 6, (args) =>
      args.filter((a) => a.trim()).join(' — '),
    );
    text = replaceBalancedCommands(text, ['multicolumn'], 3, ([, , content]) => content);
    text = replaceBalancedCommands(text, DISCARD_SINGLE_ARG_COMMANDS, 1, () => '');
    text = replaceBalancedCommands(text, WRAPPER_TEXT_COMMANDS, 1, ([inner]) => inner);
    if (text === before) break;
  }

  text = stripEnvironmentBeginTags(text, ' ')
    .replace(/\\end\{[^}]*\}/g, ' ')
    .replace(/\$\s*\\bullet\s*\$|\\textbullet(?![a-zA-Z])|\\bullet(?![a-zA-Z])/g, '•')
    .replace(/\$\s*\|\s*\$|\\textbar(?![a-zA-Z])/g, '|')
    .replace(/\$\s*\\cdot\s*\$|\\cdot(?![a-zA-Z])/g, '•')
    .replace(/\\(?:newline|par)(?![a-zA-Z])/g, preserveNewlines ? '\n' : ' ')
    .replace(
      /\\(?:small|footnotesize|scriptsize|tiny|normalsize|large|Large|LARGE|huge|Huge|bfseries|scshape|itshape|mdseries|upshape|rmfamily|sffamily|ttfamily|bf|it|sc|rm|sf|tt|raggedright|raggedleft|centering|noindent|smallskip|medskip|bigskip|vfill|hfill|hrule|hline|toprule|bottomrule|midrule|titlerule|hrulefill|tabularnewline|resumeSubHeadingListStart|resumeSubHeadingListEnd|resumeItemListStart|resumeItemListEnd|quad|qquad|enspace|thinspace|sloppy|raggedbottom|newpage|pagebreak|clearpage|columnbreak|switchcolumn)(?![a-zA-Z])/g,
      ' ',
    )
    .replace(/\\fa[A-Z][a-zA-Z]*\*?(?:\{[^}]*\})?/g, ' ')
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, ' ')
    .replace(/\\\\(?:\[[^\]]*\])?/g, preserveNewlines ? '\n' : ' ')
    .replace(/(?<!\\)&/g, ' | ')
    .replace(/\\([&%$#_])/g, '$1')
    .replace(/\\~/g, '~')
    .replace(/~/g, ' ')
    .replace(/\\[a-zA-Z@]+\*?/g, ' ')
    .replace(/\\(?=[A-Za-z])/g, '')
    .replace(/[{}]/g, '')
    .replace(/\uE001/g, '{')
    .replace(/\uE002/g, '}')
    .replace(/---/g, '—')
    .replace(/(\s)--(\s)/g, '$1–$2')
    .replace(/(\d)--(\d|[A-Za-z])/g, '$1–$2');

  if (preserveNewlines) {
    return text
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
      .join('\n')
      .trim();
  }

  return text.replace(/\s+/g, ' ').trim();
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

function extractLinksFromLatex(raw: string): {
  links: LinkItem[];
  mailto?: string;
  tel?: string;
} {
  const links: LinkItem[] = [];
  const seenUrls = new Set<string>();
  let mailto: string | undefined;
  let tel: string | undefined;

  const hrefPattern = /\\href(?![a-zA-Z])/g;
  let match: RegExpExecArray | null;
  while ((match = hrefPattern.exec(raw)) !== null) {
    if (isEscapedAt(raw, match.index)) continue;
    const chain = readCommandChainArgs(raw, hrefPattern.lastIndex, 2);
    if (!chain) continue;
    const rawUrl = chain.args[0].trim();
    const label = cleanLatexText(chain.args[1]);
    if (rawUrl.toLowerCase().startsWith('mailto:')) {
      mailto = mailto ?? rawUrl.slice('mailto:'.length).trim();
    } else if (rawUrl.toLowerCase().startsWith('tel:')) {
      tel = tel ?? rawUrl.slice('tel:'.length).trim();
    } else if (/^(https?:\/\/|www\.|[a-z0-9-]+\.(com|org|net|io|dev|edu|in|co)\b)/i.test(rawUrl)) {
      const normalized = normalizeUrl(rawUrl);
      if (!seenUrls.has(normalized)) {
        seenUrls.add(normalized);
        links.push({
          label: label || normalized.replace(/^https?:\/\//, ''),
          url: normalized,
        });
      }
    }
    hrefPattern.lastIndex = chain.nextIndex;
  }

  const urlPattern = /\\url(?![a-zA-Z])/g;
  while ((match = urlPattern.exec(raw)) !== null) {
    if (isEscapedAt(raw, match.index)) continue;
    const arg = readBracedArg(raw, urlPattern.lastIndex);
    if (!arg) continue;
    const normalized = normalizeUrl(arg.value);
    if (normalized && !seenUrls.has(normalized)) {
      seenUrls.add(normalized);
      links.push({
        label: normalized.replace(/^https?:\/\//, ''),
        url: normalized,
      });
    }
    urlPattern.lastIndex = arg.nextIndex;
  }

  return { links, mailto, tel };
}

function escapeLatex(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

export function renderResumeSectionLatex(secId: SectionId, doc: ResumeDocument): string[] {
  const { summary, education, experience, projects, skills, certifications, achievements, custom } =
    doc.data;
  const title = escapeLatex(getSectionDisplayLabel(secId, doc));

  if (isCustomSectionId(secId)) {
    const item = custom.find((c) => c.id === extractCustomItemId(secId));
    if (!item || (!item.heading.trim() && !item.items.trim())) return [];
    const lines = item.items
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const bulletLines = lines.filter((l) => l.startsWith('•') || l.startsWith('- '));
    if (bulletLines.length > 0 && bulletLines.length === lines.length) {
      return [
        `\\section*{${title}}`,
        '\\begin{itemize}',
        ...bulletLines.map((b) => `  \\item ${escapeLatex(b.replace(/^[•-]\s*/, ''))}`),
        '\\end{itemize}',
      ];
    }
    return [`\\section*{${title}}`, lines.map((l) => escapeLatex(l)).join(' \\\\\n')];
  }

  switch (secId) {
    case 'personal':
    case 'links':
      return [];
    case 'summary':
      return summary.trim() ? [`\\section*{${title}}`, escapeLatex(summary.trim())] : [];
    case 'education':
      return education.length
        ? [
            `\\section*{${title}}`,
            ...education.map(
              (e) =>
                `\\textbf{${escapeLatex(e.school)}} \\hfill ${escapeLatex(e.period)} \\\\\n${escapeLatex(e.degree)}${e.gpa ? ` (GPA: ${escapeLatex(e.gpa)})` : ''}`,
            ),
          ]
        : [];
    case 'experience':
      return experience.length
        ? [
            `\\section*{${title}}`,
            ...experience.flatMap((ex) => {
              const bulletLines = ex.bullets
                .split('\n')
                .map((b) => b.trim())
                .filter(Boolean)
                .map((b) => `  \\item ${escapeLatex(b)}`);
              return [
                `\\textbf{${escapeLatex(ex.role)} --- ${escapeLatex(ex.company)}} \\hfill ${escapeLatex(ex.period)}`,
                ...(bulletLines.length ? ['\\begin{itemize}', ...bulletLines, '\\end{itemize}'] : []),
              ];
            }),
          ]
        : [];
    case 'projects':
      return projects.length
        ? [
            `\\section*{${title}}`,
            ...projects.map(
              (pr) =>
                `\\textbf{${escapeLatex(pr.name)}} (${escapeLatex(pr.stack)})${pr.bullets ? ` \\\\\n${escapeLatex(pr.bullets)}` : ''}`,
            ),
          ]
        : [];
    case 'skills':
      if (!skills.languages && !skills.frameworks && !skills.tools) return [];
      return [
        `\\section*{${title}}`,
        ...(skills.languages ? [`\\textbf{Languages:} ${escapeLatex(skills.languages)} \\\\`] : []),
        ...(skills.frameworks ? [`\\textbf{Frameworks:} ${escapeLatex(skills.frameworks)} \\\\`] : []),
        ...(skills.tools ? [`\\textbf{Tools:} ${escapeLatex(skills.tools)}`] : []),
      ];
    case 'certifications':
      return certifications.length
        ? [
            `\\section*{${title}}`,
            ...certifications.map(
              (c) => `\\textbf{${escapeLatex(c.name)}} --- ${escapeLatex(c.issuer)} (${escapeLatex(c.year)})`,
            ),
          ]
        : [];
    case 'achievements':
      return achievements.length
        ? [
            `\\section*{${title}}`,
            ...achievements.map((a) => `\\textbf{${escapeLatex(a.title)}} --- ${escapeLatex(a.detail)}`),
          ]
        : [];
  }
}

export function renderResumeMainWrapper(
  doc: ResumeDocument,
  bodyLines: string[],
): string {
  const { personal, links } = doc.data;
  const meta = getTemplateMeta(doc.template);

  const fontSize = doc.template === 'compact' ? '9pt' : '10pt';
  const margin = doc.template === 'compact' ? '0.45in' : '0.6in';
  const headerAlign = doc.template === 'minimal' ? 'flushleft' : 'center';

  const linkJoined = links
    .map((l) => (l.url && /^https?:\/\//i.test(l.url) ? `\\href{${l.url}}{${escapeLatex(l.label)}}` : escapeLatex(l.label)))
    .filter(Boolean)
    .join(' $|$ ');
  const contactParts = [
    escapeLatex(personal.email),
    escapeLatex(personal.phone),
    escapeLatex(personal.location),
    linkJoined,
  ]
    .filter(Boolean)
    .join(' $|$ ');

  return [
    `% Template: ${meta.name}`,
    `\\documentclass[${fontSize},a4paper]{article}`,
    `\\usepackage[margin=${margin}]{geometry}`,
    `\\usepackage{hyperref}`,
    ...(meta.hasColor ? [`\\usepackage{xcolor}`, `\\definecolor{accent}{HTML}{${meta.accentHex.replace('#', '')}}`] : []),
    `\\begin{document}`,
    `\\begin{${headerAlign}}`,
    `  {\\LARGE \\textbf{${escapeLatex(personal.fullName)}}} \\\\`,
    ...(personal.headline ? [`  ${escapeLatex(personal.headline)} \\\\`] : []),
    `  ${contactParts}`,
    `\\end{${headerAlign}}`,
    '',
    ...bodyLines,
    '',
    `\\end{document}`,
  ].join('\n');
}

export function generateLatexFromResume(doc: ResumeDocument): string {
  const orderedBody = doc.sectionOrder.flatMap((id) => renderResumeSectionLatex(id, doc));
  return renderResumeMainWrapper(doc, orderedBody);
}

export function validateLatexSource(source: string): LatexDiagnostic | null {
  const normalized = source.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const uncommented = stripLatexComments(normalized);
  const hasBeginDoc = /\\begin\{document\}/.test(uncommented);
  const hasEndDoc = /\\end\{document\}/.test(uncommented);

  // When a full document is pasted, validate braces inside \begin{document} onwards so preamble TeX hacks don't block compile
  let startLine = 0;
  if (hasBeginDoc) {
    const docStartIdx = lines.findIndex((l) => /\\begin\{document\}/.test(stripLatexComments(l)));
    if (docStartIdx >= 0) startLine = docStartIdx;
  }

  const openStack: Array<{ line: number; context: string }> = [];
  let inSkippedBlock: 'iffalse' | 'verbatim' | 'comment' | null = null;

  for (let i = startLine; i < lines.length; i += 1) {
    const line = lines[i];
    const cleanLine = stripLatexComments(line);

    if (inSkippedBlock === 'iffalse') {
      if (/\\fi(?![a-zA-Z])/.test(cleanLine)) inSkippedBlock = null;
      continue;
    }
    if (inSkippedBlock === 'verbatim') {
      if (/\\end\{verbatim\*?\}/.test(cleanLine)) inSkippedBlock = null;
      continue;
    }
    if (inSkippedBlock === 'comment') {
      if (/\\end\{comment\}/.test(cleanLine)) inSkippedBlock = null;
      continue;
    }

    if (/^\s*\\iffalse(?![a-zA-Z])/.test(cleanLine) && !/\\fi(?![a-zA-Z])/.test(cleanLine)) {
      inSkippedBlock = 'iffalse';
      continue;
    }
    if (/\\begin\{verbatim\*?\}/.test(cleanLine) && !/\\end\{verbatim\*?\}/.test(cleanLine)) {
      inSkippedBlock = 'verbatim';
      continue;
    }
    if (/\\begin\{comment\}/.test(cleanLine) && !/\\end\{comment\}/.test(cleanLine)) {
      inSkippedBlock = 'comment';
      continue;
    }

    for (let c = 0; c < line.length; c += 1) {
      if (line.startsWith('\\verb', c) && c + 5 < line.length && !/[a-zA-Z]/.test(line[c + 5])) {
        const delim = line[c + 5];
        const endVerb = line.indexOf(delim, c + 6);
        if (endVerb > c + 5) {
          c = endVerb;
          continue;
        }
      }
      const ch = line[c];
      if (isEscapedAt(line, c)) continue;
      if (ch === '%') {
        if (/\\(?:href|url|nolinkurl)(?:\[[^\]]*\])?\{[^}]*$/.test(line.slice(0, c))) {
          continue;
        }
        break; // Ignore LaTeX comments when validating braces
      }
      if (ch === '{') {
        openStack.push({ line: i + 1, context: line.trim() });
      } else if (ch === '}') {
        if (openStack.length === 0) {
          const fixedLines = [...lines];
          fixedLines[i] = line.slice(0, c) + line.slice(c + 1);
          return {
            line: i + 1,
            title: `Line ${i + 1}: Unexpected closing brace '}'`,
            suggestion: `Remove the extra '}' on line ${i + 1}, then press Ctrl+Enter to recompile.`,
            fixedSource: fixedLines.join('\n'),
          };
        }
        openStack.pop();
      }
    }
  }

  if (openStack.length > 0) {
    const unclosed = openStack[openStack.length - 1];
    const fixedLines = [...lines];
    const idx = unclosed.line - 1;
    const parenIdx = fixedLines[idx].indexOf(' (');
    if (parenIdx > 0) {
      fixedLines[idx] = fixedLines[idx].slice(0, parenIdx) + '}' + fixedLines[idx].slice(parenIdx);
    } else {
      fixedLines[idx] = `${fixedLines[idx]}}`;
    }

    return {
      line: unclosed.line,
      title: `Line ${unclosed.line}: Missing closing brace '}' in ${unclosed.context.slice(0, 32)}`,
      suggestion: `Add a closing '}' on line ${unclosed.line}, then press Ctrl+Enter to recompile.`,
      fixedSource: fixedLines.join('\n'),
    };
  }

  // Only enforce \end{document} when \begin{document} was started; standalone section snippets compile directly
  if (hasBeginDoc && !hasEndDoc) {
    return {
      line: lines.length,
      title: `Line ${lines.length}: Missing \\end{document} closing tag`,
      suggestion: 'Append \\end{document} at the end of your LaTeX source.',
      fixedSource: `${normalized.trimEnd()}\n\\end{document}`,
    };
  }

  return null;
}

interface ParsedLatexSection {
  heading: string;
  rawContent: string;
}

interface ExtractedSubheading {
  kind: 'subheading4' | 'project2' | 'cventry6';
  args: string[];
  trailingRaw: string;
}

export function looksLikeDatePeriod(value: string): boolean {
  const cleaned = cleanLatexText(value);
  return (
    /\b(?:19|20)\d{2}\b/.test(cleaned) ||
    /\b(?:present|current|ongoing|expected|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\b/i.test(
      cleaned,
    )
  );
}

const BUILTIN_SECTION_COMMANDS = [
  'section',
  'Section',
  'cvsection',
  'cvSection',
  'rSection',
  'ressection',
  'resSection',
  'resumeSection',
  'resheading',
  'resHeading',
  'sectiontitle',
  'sectionTitle',
  'sectionheading',
  'sectionHeading',
  'mysection',
  'cvheading',
  'cvheader',
  'topic',
  'sectionbox',
];

const BUILTIN_SECTION_ENVS = [
  'rSection',
  'cvsection',
  'cvSection',
  'resumeSection',
  'ressection',
  'section',
];

const IGNORED_PREAMBLE_TEXT_MACROS = new Set([
  'textbf',
  'textit',
  'emph',
  'underline',
  'textsc',
  'small',
  'resumeItem',
  'resumeSubItem',
  'resumeSubheading',
  'resumeProjectHeading',
  'resumeSubSubheading',
  'cventry',
  'cvitem',
  'cvline',
  'cvdoubleitem',
  'href',
  'name',
  'address',
  'phone',
  'email',
]);

function discoverCustomSectionMacros(preamble: string): {
  commands: string[];
  environments: string[];
} {
  const cleanPreamble = stripLatexComments(preamble);
  const commands = new Set<string>();
  const environments = new Set<string>();

  const cmdDefRegex = /\\(?:new|renew|provide)command\*?\s*\{\\([a-zA-Z]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = cmdDefRegex.exec(cleanPreamble)) !== null) {
    const name = match[1];
    if (IGNORED_PREAMBLE_TEXT_MACROS.has(name)) continue;
    const afterOpt = cleanPreamble.slice(cmdDefRegex.lastIndex, cmdDefRegex.lastIndex + 320);
    const hasHeadingHint =
      /section|head|title|topic|sec\b/i.test(name) ||
      /\\(?:section|subsection|titlerule|hrule|Large|LARGE|huge|MakeUppercase|scshape)/.test(
        afterOpt,
      );
    if (hasHeadingHint) {
      commands.add(name);
    }
  }

  const defRegex = /\\def\\([a-zA-Z]+)#1/g;
  while ((match = defRegex.exec(cleanPreamble)) !== null) {
    const name = match[1];
    if (IGNORED_PREAMBLE_TEXT_MACROS.has(name)) continue;
    if (/section|head|title|topic/i.test(name)) {
      commands.add(name);
    }
  }

  const envDefRegex = /\\(?:new|renew)environment\*?\s*\{([a-zA-Z]+)\}/g;
  while ((match = envDefRegex.exec(cleanPreamble)) !== null) {
    const envName = match[1];
    const afterOpt = cleanPreamble.slice(envDefRegex.lastIndex, envDefRegex.lastIndex + 240);
    if (
      /section|head|block|topic/i.test(envName) ||
      /\\(?:section|Large|LARGE|bfseries|titlerule|hrule)/.test(afterOpt)
    ) {
      environments.add(envName);
    }
  }

  return {
    commands: Array.from(commands),
    environments: Array.from(environments),
  };
}

interface SectionMarker {
  headingStart: number;
  heading: string;
  contentStart: number;
  envName?: string;
}

function findCommandSectionMarkers(
  cleanBody: string,
  cmdNames: string[],
): SectionMarker[] {
  const escapedNames = cmdNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const secCmdRegex = new RegExp(`\\\\(?:${escapedNames.join('|')})\\*?(?![a-zA-Z])`, 'g');
  const markers: SectionMarker[] = [];
  let match: RegExpExecArray | null;

  while ((match = secCmdRegex.exec(cleanBody)) !== null) {
    if (isEscapedAt(cleanBody, match.index)) continue;
    const arg = readBracedArg(cleanBody, secCmdRegex.lastIndex, true);
    if (!arg) continue;
    const cleanedHeading = cleanLatexText(arg.value).replace(/:$/, '').trim();
    if (!cleanedHeading) continue;
    markers.push({
      headingStart: match.index,
      heading: cleanedHeading,
      contentStart: arg.nextIndex,
    });
    secCmdRegex.lastIndex = arg.nextIndex;
  }

  return markers;
}

function findEnvironmentSectionMarkers(
  cleanBody: string,
  envNames: string[],
): SectionMarker[] {
  const escapedEnvs = envNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const envRegex = new RegExp(`\\\\begin\\{(${escapedEnvs.join('|')})\\}`, 'g');
  const markers: SectionMarker[] = [];
  let match: RegExpExecArray | null;

  while ((match = envRegex.exec(cleanBody)) !== null) {
    if (isEscapedAt(cleanBody, match.index)) continue;
    const envName = match[1];
    const arg = readBracedArg(cleanBody, envRegex.lastIndex, true);
    const cleanedHeading = arg ? cleanLatexText(arg.value).replace(/:$/, '').trim() : '';
    if (!cleanedHeading) continue;
    markers.push({
      headingStart: match.index,
      heading: cleanedHeading,
      contentStart: arg ? arg.nextIndex : envRegex.lastIndex,
      envName,
    });
    envRegex.lastIndex = arg ? arg.nextIndex : envRegex.lastIndex;
  }

  return markers;
}

function findVisualHeadingMarkers(cleanBody: string): SectionMarker[] {
  // Detect visual un-macro'd AI headers like "\noindent\textbf{\large LANGUAGES}\hrule" or "{\Large \bfseries Open Source} \\ \titlerule"
  const lines = cleanBody.split('\n');
  const markers: SectionMarker[] = [];
  let offset = 0;
  let itemizeDepth = 0;
  let centerOrTabularDepth = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineStart = offset;
    const lineEnd = offset + line.length;
    offset = lineEnd + 1;

    if (/\\begin\{(?:itemize|enumerate)\}/.test(line)) itemizeDepth += 1;
    if (/\\end\{(?:itemize|enumerate)\}/.test(line)) itemizeDepth = Math.max(0, itemizeDepth - 1);
    if (/\\begin\{(?:center|flushleft)\}/.test(line)) centerOrTabularDepth += 1;
    if (/\\end\{(?:center|flushleft)\}/.test(line)) {
      centerOrTabularDepth = Math.max(0, centerOrTabularDepth - 1);
    }

    if (itemizeDepth > 0 || centerOrTabularDepth > 0) continue;

    const hasVisualSizeOrRule =
      /\\(?:Large|LARGE|huge|large|scshape|MakeUppercase|MakeTextUppercase|uppercase)(?![a-zA-Z])/.test(
        line,
      ) ||
      /\\(?:hrule|titlerule|hrulefill|rule\{)/.test(line) ||
      (i + 1 < lines.length &&
        /^\s*(?:\\vspace\*?\{[^}]*\}\s*)*\\(?:hrule|titlerule|hrulefill|rule\{)/.test(
          lines[i + 1],
        ));

    if (!hasVisualSizeOrRule) continue;

    const cleaned = cleanLatexText(line).replace(/:$/, '').trim();
    const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
    if (
      cleaned.length >= 2 &&
      cleaned.length <= 48 &&
      wordCount >= 1 &&
      wordCount <= 6 &&
      !cleaned.includes('@') &&
      !cleaned.includes('|') &&
      !/\d{4}/.test(cleaned)
    ) {
      markers.push({
        headingStart: lineStart,
        heading: cleaned,
        contentStart: lineEnd,
      });
    }
  }

  return markers;
}

export function extractSectionsFromBody(
  body: string,
  preambleRaw = '',
): {
  headerRaw: string;
  sections: ParsedLatexSection[];
} {
  const cleanBody = stripLatexComments(body);
  const discovered = discoverCustomSectionMacros(preambleRaw);

  const commandList = Array.from(new Set([...BUILTIN_SECTION_COMMANDS, ...discovered.commands]));
  const envList = Array.from(new Set([...BUILTIN_SECTION_ENVS, ...discovered.environments]));

  let markers: SectionMarker[] = [
    ...findCommandSectionMarkers(cleanBody, commandList),
    ...findEnvironmentSectionMarkers(cleanBody, envList),
  ].sort((a, b) => a.headingStart - b.headingStart);

  // Deduplicate markers that overlap at the same start offset
  markers = markers.filter(
    (m, idx) => idx === 0 || m.headingStart >= markers[idx - 1].contentStart,
  );

  // Fallback 1: If no \section-level headings were used, treat \subsection headings as top-level sections
  if (markers.length === 0) {
    markers = findCommandSectionMarkers(cleanBody, ['subsection']);
  }

  // Fallback 2: Un-macro'd styled headings followed by \hrule / \titlerule or \Large font directives
  if (markers.length === 0) {
    markers = findVisualHeadingMarkers(cleanBody);
  }

  if (markers.length === 0) {
    return { headerRaw: cleanBody, sections: [] };
  }

  const headerRaw = cleanBody.slice(0, markers[0].headingStart);
  const sections: ParsedLatexSection[] = markers.map((marker, idx) => {
    const end = idx + 1 < markers.length ? markers[idx + 1].headingStart : cleanBody.length;
    let slice = cleanBody.slice(marker.contentStart, end).trim();
    if (marker.envName) {
      const envEndRegex = new RegExp(`\\\\end\\{${marker.envName}\\}\\s*$`);
      slice = slice.replace(envEndRegex, '').trim();
    }
    return {
      heading: marker.heading,
      rawContent: slice,
    };
  });

  return { headerRaw, sections };
}

export function extractBulletLines(rawBlock: string): string[] {
  const bullets: string[] = [];

  // 1. \resumeItem{...} or \resumeSubItem{...} with balanced braces
  const resumeItemRegex = /\\(?:resumeItem|resumeSubItem)(?![a-zA-Z])/g;
  let match: RegExpExecArray | null;
  while ((match = resumeItemRegex.exec(rawBlock)) !== null) {
    if (isEscapedAt(rawBlock, match.index)) continue;
    const arg = readBracedArg(rawBlock, resumeItemRegex.lastIndex, true);
    if (!arg) continue;
    const cleaned = cleanLatexText(arg.value);
    if (cleaned) bullets.push(cleaned);
    resumeItemRegex.lastIndex = arg.nextIndex;
  }

  if (bullets.length > 0) return bullets;

  // 2. Standard \item entries inside itemize/enumerate
  const itemRegex = /\\item(?![a-zA-Z])/g;
  const itemPositions: Array<{ start: number; after: number }> = [];
  while ((match = itemRegex.exec(rawBlock)) !== null) {
    if (isEscapedAt(rawBlock, match.index)) continue;
    itemPositions.push({ start: match.index, after: itemRegex.lastIndex });
  }

  for (let i = 0; i < itemPositions.length; i += 1) {
    const start = skipOptionalBracketArg(rawBlock, itemPositions[i].after);
    const end = i + 1 < itemPositions.length ? itemPositions[i + 1].start : rawBlock.length;
    const slice = rawBlock.slice(start, end).replace(/\\end\{(?:itemize|enumerate)\}[\s\S]*/, '');
    const cleaned = cleanLatexText(slice);
    if (cleaned) bullets.push(cleaned);
  }

  return bullets;
}

export function extractSubheadings(rawContent: string): ExtractedSubheading[] {
  const subRegex = /\\(resumeSubheading|resumeProjectHeading|datedsubsection|datedline|cventry)(?![a-zA-Z])/g;
  const hits: Array<{ kind: ExtractedSubheading['kind']; cmdStart: number; args: string[]; nextIndex: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = subRegex.exec(rawContent)) !== null) {
    if (isEscapedAt(rawContent, match.index)) continue;
    const cmd = match[1];
    const argCount =
      cmd === 'resumeProjectHeading' || cmd === 'datedsubsection' || cmd === 'datedline'
        ? 2
        : cmd === 'cventry'
          ? 6
          : 4;
    const kind: ExtractedSubheading['kind'] =
      cmd === 'resumeProjectHeading' || cmd === 'datedsubsection' || cmd === 'datedline'
        ? 'project2'
        : cmd === 'cventry'
          ? 'cventry6'
          : 'subheading4';
    const chain = readCommandChainArgs(rawContent, subRegex.lastIndex, argCount);
    if (!chain) continue;
    hits.push({
      kind,
      args: chain.args,
      cmdStart: match.index,
      nextIndex: chain.nextIndex,
    });
    subRegex.lastIndex = chain.nextIndex;
  }

  return hits.map((hit, idx) => {
    const trailingEnd = idx + 1 < hits.length ? hits[idx + 1].cmdStart : rawContent.length;
    return {
      kind: hit.kind,
      args: hit.args,
      trailingRaw: rawContent.slice(hit.nextIndex, trailingEnd),
    };
  });
}

function classifyHeading(heading: string): BuiltinSectionId | null {
  const h = heading
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!h) return null;
  if (/\b(summary|objective|profile|about me|about|bio)\b/.test(h)) return 'summary';
  if (/\b(education|academic|qualifications|academics)\b/.test(h)) return 'education';
  if (/\b(experience|employment|work history|career|internships?)\b/.test(h)) return 'experience';
  if (/\b(projects?)\b/.test(h)) return 'projects';
  if (/\b(skills?|technical skills?|competencies|technologies|tech stack)\b/.test(h)) return 'skills';
  if (/\b(certifications?|certificates?|licenses?|credentials)\b/.test(h)) return 'certifications';
  if (/\b(achievements?|awards?|honors?|honours?|accomplishments?)\b/.test(h)) return 'achievements';
  return null;
}

function createCustomSectionId(
  heading: string,
  index: number,
  existingCustom: CustomSectionItem[],
  usedCustomIds: Set<string>,
): string {
  const normalizedHeading = heading.trim().toLowerCase();
  const existing = existingCustom.find(
    (c) =>
      c.heading.trim().toLowerCase() === normalizedHeading && !usedCustomIds.has(c.id),
  );
  if (existing) {
    usedCustomIds.add(existing.id);
    return existing.id;
  }
  const slug = normalizedHeading
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  let candidate = `latex-${slug || 'sec'}-${index}`;
  while (usedCustomIds.has(candidate)) {
    candidate = `${candidate}-x`;
  }
  usedCustomIds.add(candidate);
  return candidate;
}

function parseHeaderSection(
  headerRaw: string,
  doc: ResumeDocument,
  fallbackDoc: ResumeDocument,
): void {
  const cleanedHeaderRaw = stripLatexComments(headerRaw);
  const { links: hrefLinks, mailto, tel } = extractLinksFromLatex(cleanedHeaderRaw);

  // Extract explicit \name{First}{Last} / \firstname + \familyname / bold title from top or preamble metadata
  const nameCmdMatch = cleanedHeaderRaw.match(/\\name(?:\[[^\]]*\])?/);
  let extractedName = '';
  if (nameCmdMatch && nameCmdMatch.index !== undefined) {
    const arg1 = readBracedArg(cleanedHeaderRaw, nameCmdMatch.index + nameCmdMatch[0].length);
    if (arg1) {
      const arg2 = readBracedArg(cleanedHeaderRaw, arg1.nextIndex, false);
      extractedName = [cleanLatexText(arg1.value), arg2 ? cleanLatexText(arg2.value) : '']
        .filter(Boolean)
        .join(' ');
    }
  } else {
    const firstM = cleanedHeaderRaw.match(/\\firstname\{([^}]*)\}/);
    const lastM = cleanedHeaderRaw.match(/\\familyname\{([^}]*)\}/);
    if (firstM || lastM) {
      extractedName = [firstM ? cleanLatexText(firstM[1]) : '', lastM ? cleanLatexText(lastM[1]) : '']
        .filter(Boolean)
        .join(' ');
    }
  }

  // Strip wrapper commands to inspect visual lines cleanly
  const headerLines = cleanLatexText(cleanedHeaderRaw, true)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (!extractedName) {
    const firstBoldIdx = cleanedHeaderRaw.search(/\\textbf(?![a-zA-Z])/);
    if (firstBoldIdx >= 0) {
      const arg = readBracedArg(cleanedHeaderRaw, firstBoldIdx + '\\textbf'.length);
      if (arg) {
        const candidate = cleanLatexText(arg.value);
        if (candidate && !candidate.includes('@') && candidate.length <= 64) {
          extractedName = candidate;
        }
      }
    }
  }

  if (!extractedName && headerLines[0]) {
    const firstLineSegments = headerLines[0].split('|').map((s) => s.trim()).filter(Boolean);
    extractedName = firstLineSegments[0] ?? headerLines[0];
  }

  const combinedHeaderText = headerLines.join(' | ');
  const emailMatch = combinedHeaderText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const phoneMatch = combinedHeaderText.match(
    /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/,
  );

  const detectedEmail = mailto || emailMatch?.[0] || '';
  const detectedPhone = tel || phoneMatch?.[0]?.trim() || '';

  // Also catch bare domains typed without \href in pipe-separated contact rows
  const extraDomainLinks: LinkItem[] = [];
  const allPipeTokens = combinedHeaderText
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of allPipeTokens) {
    if (
      /^(?:https?:\/\/)?(?:www\.)?(?:github\.com|linkedin\.com|gitlab\.com|leetcode\.com|kaggle\.com|portfolio|x\.com|twitter\.com|[a-z0-9-]+\.(?:dev|io|me|app))[^\s]*/i.test(
        token,
      ) &&
      !hrefLinks.some((l) => l.label.includes(token) || l.url.includes(token))
    ) {
      extraDomainLinks.push({ label: token, url: normalizeUrl(token) });
    }
  }

  const finalLinks = [...hrefLinks, ...extraDomainLinks];

  // Look for headline and location among non-contact header tokens
  let detectedHeadline = '';
  let detectedLocation = '';

  const nonNameLines = headerLines.slice(extractedName === headerLines[0] ? 1 : 0);
  for (const line of nonNameLines) {
    const hasContactPipe = line.includes('|') || line.includes('@') || /\d{5,}/.test(line);
    if (!hasContactPipe && !detectedHeadline && line.length <= 96 && !line.startsWith('http')) {
      detectedHeadline = line;
    } else if (line.includes('|')) {
      const tokens = line.split('|').map((t) => t.trim()).filter(Boolean);
      for (const tok of tokens) {
        const isEmail = Boolean(detectedEmail && tok.includes(detectedEmail)) || tok.includes('@');
        const isPhone = Boolean(detectedPhone && tok.includes(detectedPhone)) || /^\+?[\d\s().-]{7,}$/.test(tok);
        const isLink = finalLinks.some((l) => tok.includes(l.label) || l.url.includes(tok));
        if (!isEmail && !isPhone && !isLink && tok !== extractedName) {
          if (!detectedLocation) {
            detectedLocation = tok;
          } else if (!detectedHeadline) {
            detectedHeadline = tok;
          }
        }
      }
    }
  }

  if (extractedName) {
    doc.data.personal = {
      fullName: extractedName,
      headline: detectedHeadline,
      email: detectedEmail,
      phone: detectedPhone,
      location: detectedLocation,
      photoUrl: fallbackDoc.data.personal.photoUrl ?? '',
    };
    doc.data.links = finalLinks;
  }
}

function parseEducationSection(rawContent: string): EducationItem[] {
  const subs = extractSubheadings(rawContent);
  if (subs.length > 0) {
    return subs.map((sub) => {
      const a0 = cleanLatexText(sub.args[0] ?? '');
      const a1 = cleanLatexText(sub.args[1] ?? '');
      const a2 = cleanLatexText(sub.args[2] ?? '');
      const a3 = cleanLatexText(sub.args[3] ?? '');

      let school = a0;
      let period = a1;
      let degree = a2;
      if (sub.kind === 'subheading4') {
        if (looksLikeDatePeriod(a1)) {
          period = a1;
          degree = a2;
          if (a3 && !/gpa/i.test(a3)) {
            school = `${a0} (${a3})`;
          }
        } else {
          school = a1 ? `${a0}, ${a1}` : a0;
          degree = a2;
          period = a3;
        }
      } else if (sub.kind === 'cventry6') {
        period = a0;
        degree = a1;
        school = a2;
      }

      const trailingCleaned = cleanLatexText(
        sub.trailingRaw.replace(/\\end\{(?:itemize|enumerate)\}[\s\S]*/, ''),
      );
      const gpaSource = `${a2} ${a3} ${trailingCleaned}`;
      const gpaMatch = gpaSource.match(/(?:GPA|CGPA)\s*[:=]?\s*([0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9.]+)?)/i);
      const cleanDegree = degree.replace(/\(?(?:GPA|CGPA)\s*[:=]?\s*[0-9./\s]+\)?/i, '').trim();

      return {
        school,
        degree: cleanDegree,
        period,
        gpa: gpaMatch ? gpaMatch[1].replace(/\s+/g, '') : '',
      };
    });
  }

  const lines = cleanLatexText(rawContent, true)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Pair Froggie / 2-line education blocks separated by lines or \hfill
  const rawBlocks = rawContent
    .split(/\n\s*\n|(?=(?:\\textbf|\\noindent\s*\\textbf)\{)/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (rawBlocks.length >= 1 && rawContent.includes('\\textbf')) {
    return rawBlocks.map((block) => {
      const blockLines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      const line1 = blockLines[0] ?? '';
      const hfillIdx = line1.indexOf('\\hfill');
      const leftRaw = hfillIdx >= 0 ? line1.slice(0, hfillIdx) : line1;
      const rightRaw = hfillIdx >= 0 ? line1.slice(hfillIdx + '\\hfill'.length) : '';
      const restRaw = blockLines.slice(1).join(' ');
      const restCleaned = cleanLatexText(restRaw);
      const gpaMatch = restCleaned.match(/\(?(?:GPA|CGPA)\s*[:=]?\s*([^)]+)\)?/i);
      const degreeCleaned = restCleaned.replace(/\(?(?:GPA|CGPA)\s*[:=]?[^)]+\)?/gi, '').trim();

      return {
        school: cleanLatexText(leftRaw),
        period: cleanLatexText(rightRaw),
        degree: degreeCleaned,
        gpa: gpaMatch ? gpaMatch[1].trim() : '',
      };
    });
  }

  const entries: EducationItem[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    entries.push({
      school: lines[i] ?? '',
      degree: lines[i + 1] ?? '',
      period: '',
      gpa: '',
    });
  }
  return entries;
}

function parseExperienceSection(rawContent: string): ExperienceItem[] {
  const subs = extractSubheadings(rawContent);
  if (subs.length > 0) {
    return subs.map((sub) => {
      const a0 = cleanLatexText(sub.args[0] ?? '');
      const a1 = cleanLatexText(sub.args[1] ?? '');
      const a2 = cleanLatexText(sub.args[2] ?? '');
      const a3 = cleanLatexText(sub.args[3] ?? '');

      let role = a0;
      let period = a1;
      let company = a2;

      if (sub.kind === 'subheading4') {
        if (looksLikeDatePeriod(a1)) {
          role = a0;
          period = a1;
          company = a3 ? `${a2}, ${a3}` : a2;
        } else {
          company = a1 ? `${a0}, ${a1}` : a0;
          role = a2;
          period = a3;
        }
      } else if (sub.kind === 'cventry6') {
        period = a0;
        role = a1;
        company = a2;
      }

      const bullets = extractBulletLines(sub.trailingRaw);
      const fallbackText =
        bullets.length === 0 ? cleanLatexText(sub.trailingRaw, true) : '';

      return {
        role,
        company,
        period,
        bullets: bullets.length > 0 ? bullets.join('\n') : fallbackText,
      };
    });
  }

  const blocks = rawContent
    .split(/(?=\\textbf(?![a-zA-Z])\{)/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const firstLine = lines[0] ?? '';
    const hfillIdx = firstLine.indexOf('\\hfill');
    const leftRaw = hfillIdx >= 0 ? firstLine.slice(0, hfillIdx) : firstLine;
    const rightRaw = hfillIdx >= 0 ? firstLine.slice(hfillIdx + '\\hfill'.length) : '';
    const leftCleaned = cleanLatexText(leftRaw);

    let role = leftCleaned;
    let company = '';
    if (leftCleaned.includes('—')) {
      const parts = leftCleaned.split('—');
      role = (parts[0] ?? '').trim();
      company = parts.slice(1).join('—').trim();
    } else if (leftCleaned.includes('–')) {
      const parts = leftCleaned.split('–');
      role = (parts[0] ?? '').trim();
      company = parts.slice(1).join('–').trim();
    }

    // If company wasn't on line 1, inspect non-bullet lines before \begin{itemize}
    const itemizeStart = block.indexOf('\\begin{itemize}');
    const preBulletLines = (itemizeStart >= 0 ? block.slice(0, itemizeStart) : block)
      .split('\n')
      .slice(1)
      .map((l) => cleanLatexText(l))
      .filter((l) => l.length > 0 && !l.startsWith('•'));
    if (!company && preBulletLines.length > 0) {
      company = preBulletLines.join(', ');
    }

    const bullets = extractBulletLines(block);
    return {
      role,
      company,
      period: cleanLatexText(rightRaw),
      bullets: bullets.join('\n'),
    };
  });
}

function parseProjectsSection(
  rawContent: string,
  fallbackProjects: ProjectItem[],
): ProjectItem[] {
  const subs = extractSubheadings(rawContent);
  if (subs.length > 0) {
    return subs.map((sub, idx) => {
      const { links } = extractLinksFromLatex(sub.args.join(' '));
      const a0 = cleanLatexText(sub.args[0] ?? '');
      const a1 = cleanLatexText(sub.args[1] ?? '');

      let name = a0;
      let stack = '';
      if (a0.includes('|')) {
        const parts = a0.split('|').map((p) => p.trim()).filter(Boolean);
        name = parts[0] ?? a0;
        stack = parts.slice(1).join(' | ');
      } else {
        const parenMatch = a0.match(/^(.+?)\s*\(([^)]+)\)$/);
        if (parenMatch) {
          name = parenMatch[1].trim();
          stack = parenMatch[2].trim();
        }
      }
      if (!stack && a1 && !looksLikeDatePeriod(a1)) {
        stack = a1;
      } else if (stack && a1) {
        stack = `${stack} (${a1})`;
      } else if (!stack && a1) {
        stack = a1;
      }

      const bullets = extractBulletLines(sub.trailingRaw);
      const fallbackText =
        bullets.length === 0 ? cleanLatexText(sub.trailingRaw, true) : '';

      return {
        name,
        stack,
        link: links[0]?.url ?? fallbackProjects[idx]?.link ?? '',
        bullets: bullets.length > 0 ? bullets.join('\n') : fallbackText,
      };
    });
  }

  const blocks = rawContent
    .split(/(?=\\textbf(?![a-zA-Z])\{)/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const { links } = extractLinksFromLatex(block);
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const firstLine = lines[0] ?? '';
    const boldIdx = firstLine.search(/\\textbf(?![a-zA-Z])/);
    let name = cleanLatexText(firstLine);
    let stack = '';

    if (boldIdx >= 0) {
      const nameArg = readBracedArg(firstLine, boldIdx + '\\textbf'.length);
      if (nameArg) {
        name = cleanLatexText(nameArg.value);
        const remainder = cleanLatexText(firstLine.slice(nameArg.nextIndex));
        const paren = remainder.match(/^\(([^)]*)\)/);
        stack = paren ? paren[1].trim() : remainder.replace(/^[|—:\s]+/, '').trim();
      }
    }

    const bullets = extractBulletLines(block);
    const nonBulletBody = lines
      .slice(1)
      .filter((l) => !l.includes('\\begin{') && !l.includes('\\end{') && !l.trim().startsWith('\\item'))
      .map((l) => cleanLatexText(l))
      .filter(Boolean);

    return {
      name,
      stack,
      link: links[0]?.url ?? fallbackProjects[idx]?.link ?? '',
      bullets: bullets.length > 0 ? bullets.join('\n') : nonBulletBody.join(' '),
    };
  });
}

function parseSkillsSection(rawContent: string): {
  languages: string;
  frameworks: string;
  tools: string;
} {
  const result = { languages: '', frameworks: '', tools: '' };
  const cleanedLines = cleanLatexText(rawContent, true)
    .split('\n')
    .map((l) => l.replace(/^[•-]\s*/, '').trim())
    .filter(Boolean);

  const uncategorized: string[] = [];

  for (const line of cleanedLines) {
    const colonIdx = line.indexOf(':');
    const pipeIdx = colonIdx < 0 ? line.indexOf('|') : -1;
    const splitIdx =
      colonIdx > 0 && colonIdx < 42
        ? colonIdx
        : pipeIdx > 0 && pipeIdx < 28 && !line.slice(0, pipeIdx).includes(',')
          ? pipeIdx
          : -1;

    if (splitIdx > 0) {
      const key = line.slice(0, splitIdx).trim().toLowerCase();
      const val = line.slice(splitIdx + 1).trim();
      if (!val) continue;
      if (/lang|programming|core/.test(key) && !result.languages) {
        result.languages = val;
      } else if (/framework|librar|stack|web|backend|frontend/.test(key) && !result.frameworks) {
        result.frameworks = val;
      } else {
        result.tools = result.tools ? `${result.tools}; ${line}` : val;
      }
    } else {
      uncategorized.push(line);
    }
  }

  if (uncategorized.length > 0) {
    const joined = uncategorized.join(', ');
    if (!result.languages) {
      result.languages = joined;
    } else if (!result.tools) {
      result.tools = joined;
    } else {
      result.tools = `${result.tools}; ${joined}`;
    }
  }

  return result;
}

function formatGenericSectionItems(rawContent: string): string {
  const subs = extractSubheadings(rawContent);
  if (subs.length > 0) {
    const lines: string[] = [];
    for (const sub of subs) {
      const cleanedArgs = sub.args.map((a) => cleanLatexText(a)).filter(Boolean);
      if (cleanedArgs.length > 0) {
        lines.push(cleanedArgs.join(' — '));
      }
      const bullets = extractBulletLines(sub.trailingRaw);
      bullets.forEach((b) => lines.push(`• ${b}`));
      if (bullets.length === 0) {
        const extra = cleanLatexText(sub.trailingRaw, true);
        if (extra) lines.push(extra);
      }
    }
    return lines.join('\n').trim();
  }

  const bullets = extractBulletLines(rawContent);
  if (bullets.length > 0) {
    return bullets.map((b) => `• ${b}`).join('\n');
  }

  return cleanLatexText(rawContent, true);
}

export function parseLatexToResumeDocument(
  source: string,
  fallbackDoc: ResumeDocument,
): ResumeDocument {
  const normalizedSource = source.replace(/\r\n?/g, '\n');
  const uncommentedSource = stripLatexComments(normalizedSource);
  const doc = JSON.parse(JSON.stringify(fallbackDoc)) as ResumeDocument;

  const beginIdx = uncommentedSource.search(/\\begin\{document\}/);
  let preambleRaw = '';
  let body = '';
  if (beginIdx >= 0) {
    preambleRaw = uncommentedSource.slice(0, beginIdx);
    const afterBegin = uncommentedSource.slice(beginIdx + '\\begin{document}'.length);
    const endIdx = afterBegin.search(/\\end\{document\}/);
    body = (endIdx >= 0 ? afterBegin.slice(0, endIdx) : afterBegin).trim();
  } else {
    // Strip any standalone preamble lines if a snippet omitted \begin{document}
    const lines = uncommentedSource.split('\n');
    const firstNonPreambleIdx = lines.findIndex(
      (l) =>
        l.trim().length > 0 &&
        !/^\s*\\(?:documentclass|usepackage|newcommand|renewcommand|providecommand|titleformat|titlespacing|pagestyle|thispagestyle|fancyhf|hypersetup|setlength|addtolength|definecolor|colorlet|setlist|raggedbottom|geometry|input|include)(?![a-zA-Z])/.test(
          l,
        ),
    );
    preambleRaw = firstNonPreambleIdx > 0 ? lines.slice(0, firstNonPreambleIdx).join('\n') : uncommentedSource;
    body = (firstNonPreambleIdx >= 0 ? lines.slice(firstNonPreambleIdx).join('\n') : uncommentedSource).trim();
  }

  const { headerRaw, sections } = extractSectionsFromBody(body, preambleRaw);
  const metadataCommands = (preambleRaw.match(/\\(?:name|firstname|familyname|title|tagline|position|email|phone|mobile|address|homepage|social)(?:\[[^\]]*\])*(?:\{[^}]*\}){1,3}/g) ?? []).join('\n');
  parseHeaderSection(
    metadataCommands ? `${metadataCommands}\n${headerRaw}` : headerRaw,
    doc,
    fallbackDoc,
  );

  if (sections.length === 0) {
    const fallbackText = cleanLatexText(body.replace(/\\makecv(?:title|header)|\\maketitle/g, ''), true);
    if (fallbackText) {
      doc.data.summary = fallbackText.slice(0, 600);
    }
    return doc;
  }

  // Reset section arrays cleanly so absent Froggie placeholders don't leak into an external resume
  doc.data.summary = '';
  doc.data.education = [];
  doc.data.experience = [];
  doc.data.projects = [];
  doc.data.skills = { languages: '', frameworks: '', tools: '' };
  doc.data.certifications = [];
  doc.data.achievements = [];

  const parsedOrder: SectionId[] = ['personal', 'links'];
  const parsedCustom: CustomSectionItem[] = [];
  const nextLabels: Partial<Record<BuiltinSectionId, string>> = {
    personal: fallbackDoc.sectionLabels?.personal,
    links: fallbackDoc.sectionLabels?.links,
  };
  const usedBuiltins = new Set<BuiltinSectionId>();
  const usedCustomIds = new Set<string>();
  let customCounter = 0;

  for (const sec of sections) {
    const rawHeading = sec.heading;
    const rawContent = sec.rawContent;
    const headingNorm = rawHeading.toLowerCase();

    // If the external resume defines contact/links as an explicit \section{Contact}, fold it into header data cleanly
    if (/^(?:contact(?:\s+info(?:rmation)?)?|personal\s+details)$/.test(headingNorm)) {
      parseHeaderSection(rawContent, doc, doc);
      continue;
    }

    const classified = classifyHeading(rawHeading);

    // Avoid overwriting if an external AI resume has two similarly named sections (e.g. Research Experience + Work Experience)
    const targetBuiltin = classified && !usedBuiltins.has(classified) ? classified : null;

    if (targetBuiltin) {
      usedBuiltins.add(targetBuiltin);
      parsedOrder.push(targetBuiltin);
      nextLabels[targetBuiltin] = rawHeading;
    }

    switch (targetBuiltin) {
      case 'summary': {
        doc.data.summary = cleanLatexText(rawContent, true).replace(/\n+/g, ' ');
        break;
      }
      case 'education': {
        doc.data.education = parseEducationSection(rawContent);
        break;
      }
      case 'experience': {
        doc.data.experience = parseExperienceSection(rawContent);
        break;
      }
      case 'projects': {
        doc.data.projects = parseProjectsSection(rawContent, fallbackDoc.data.projects);
        break;
      }
      case 'skills': {
        doc.data.skills = parseSkillsSection(rawContent);
        break;
      }
      case 'certifications': {
        const subs = extractSubheadings(rawContent);
        if (subs.length > 0) {
          doc.data.certifications = subs.map((sub): CertificationItem => ({
            name: cleanLatexText(sub.args[0] ?? ''),
            issuer: cleanLatexText(sub.args[2] ?? sub.args[1] ?? ''),
            year: looksLikeDatePeriod(sub.args[1] ?? '')
              ? cleanLatexText(sub.args[1] ?? '')
              : cleanLatexText(sub.args[3] ?? ''),
          }));
          break;
        }
        const bullets = extractBulletLines(rawContent);
        const lines =
          bullets.length > 0
            ? bullets
            : cleanLatexText(rawContent, true)
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
        doc.data.certifications = lines.map((line): CertificationItem => {
          const yearMatch = line.match(/\(([^)]+)\)\s*$/);
          const withoutYear = line.replace(/\([^)]+\)\s*$/, '').trim();
          const splitParts = withoutYear.split(/\s*[—–|-]\s*/);
          return {
            name: splitParts[0]?.trim() || withoutYear,
            issuer: splitParts.slice(1).join(' — ').trim(),
            year: yearMatch ? yearMatch[1].trim() : '',
          };
        });
        break;
      }
      case 'achievements': {
        const subs = extractSubheadings(rawContent);
        if (subs.length > 0) {
          doc.data.achievements = subs.map((sub): AchievementItem => ({
            title: cleanLatexText(sub.args[0] ?? ''),
            detail: sub.args
              .slice(1)
              .map((a) => cleanLatexText(a))
              .filter(Boolean)
              .join(' — '),
          }));
          break;
        }
        const bullets = extractBulletLines(rawContent);
        const lines =
          bullets.length > 0
            ? bullets
            : cleanLatexText(rawContent, true)
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
        doc.data.achievements = lines.map((line): AchievementItem => {
          const splitParts = line.split(/\s*[—–:]\s*/);
          return {
            title: splitParts[0]?.trim() || line,
            detail: splitParts.slice(1).join(' — ').trim(),
          };
        });
        break;
      }
      default: {
        customCounter += 1;
        const customId = createCustomSectionId(
          rawHeading,
          customCounter,
          fallbackDoc.data.custom,
          usedCustomIds,
        );
        parsedOrder.push(`custom:${customId}`);
        parsedCustom.push({
          id: customId,
          heading: rawHeading,
          items: formatGenericSectionItems(rawContent),
        });
        break;
      }
    }
  }

  doc.sectionOrder = parsedOrder;
  doc.sectionLabels = nextLabels;
  doc.data.custom = parsedCustom;

  return doc;
}

export interface LatexToken {
  type: 'command' | 'brace' | 'comment' | 'text';
  value: string;
}

export function tokenizeLatexLine(line: string): LatexToken[] {
  const tokens: LatexToken[] = [];
  const pattern = /(%.*$)|(\\[a-zA-Z]+\*?)|([{}])/gm;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: line.slice(lastIndex, match.index) });
    }
    if (match[1]) {
      tokens.push({ type: 'comment', value: match[1] });
    } else if (match[2]) {
      tokens.push({ type: 'command', value: match[2] });
    } else if (match[3]) {
      tokens.push({ type: 'brace', value: match[3] });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'text', value: line.slice(lastIndex) });
  }

  if (tokens.length === 0) {
    tokens.push({ type: 'text', value: ' ' });
  }

  return tokens;
}

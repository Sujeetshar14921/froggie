import type { ProjectFile } from '@/features/studio/types/resume';
import { isProjectImageFile, normalizeProjectPath } from './latexProject';

export interface TextEditResult {
  content: string;
  selectionStart: number;
  selectionEnd: number;
}

export type HeadingStyle =
  | 'normal'
  | 'section'
  | 'section*'
  | 'subsection'
  | 'subsubsection'
  | 'paragraph'
  | 'large';

export type MathInsertMode = 'inline' | 'display' | 'equation' | 'frac' | 'sum' | 'sqrt';
export type TableStyle = 'bordered' | 'clean' | 'fullwidth';
export type ListInsertMode = 'itemize' | 'enumerate' | 'item';

function clampRange(content: string, start: number, end: number): [number, number] {
  const s = Math.max(0, Math.min(content.length, start));
  const e = Math.max(s, Math.min(content.length, end));
  return [s, e];
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractSingleBalancedCommandArg(text: string, command: string): string | null {
  const prefix = `\\${command}{`;
  if (!text.startsWith(prefix) || !text.endsWith('}')) return null;
  let depth = 0;
  for (let i = prefix.length - 1; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return i === text.length - 1 ? text.slice(prefix.length, -1) : null;
      }
    }
  }
  return null;
}

function hasBalancedBraces(text: string): boolean {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\\') {
      i += 1;
      continue;
    }
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

export function insertSnippetAtSelection(
  content: string,
  start: number,
  end: number,
  snippet: string,
  cursorOffset = snippet.length,
  selectLength = 0,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  const nextContent = `${content.slice(0, s)}${snippet}${content.slice(e)}`;
  const selStart = s + Math.max(0, Math.min(snippet.length, cursorOffset));
  const selEnd = Math.min(nextContent.length, selStart + Math.max(0, selectLength));
  return { content: nextContent, selectionStart: selStart, selectionEnd: selEnd };
}

export function wrapOrToggleCommand(
  content: string,
  start: number,
  end: number,
  command: string,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  const before = content.slice(0, s);
  const selected = content.slice(s, e);
  const after = content.slice(e);
  const prefix = `\\${command}{`;

  // Toggle off if the selection itself is a single `\cmd{...}` wrapper
  const inner = extractSingleBalancedCommandArg(selected, command);
  if (inner !== null) {
    return {
      content: `${before}${inner}${after}`,
      selectionStart: s,
      selectionEnd: s + inner.length,
    };
  }

  // Toggle off if the selection sits right inside `\cmd{...}`
  if (before.endsWith(prefix) && after.startsWith('}') && hasBalancedBraces(selected)) {
    const unwrapStart = s - prefix.length;
    return {
      content: `${before.slice(0, -prefix.length)}${selected}${after.slice(1)}`,
      selectionStart: unwrapStart,
      selectionEnd: unwrapStart + selected.length,
    };
  }

  const wrapped = `${prefix}${selected}}`;
  const innerStart = s + prefix.length;
  return {
    content: `${before}${wrapped}${after}`,
    selectionStart: innerStart,
    selectionEnd: innerStart + selected.length,
  };
}

const HEADING_WRAPPER_COMMANDS = [
  'section*',
  'subsection*',
  'subsubsection*',
  'section',
  'subsection',
  'subsubsection',
  'paragraph',
];

function stripHeadingWrapper(text: string): string {
  const trimmed = text.trim();
  for (const cmd of HEADING_WRAPPER_COMMANDS) {
    const inner = extractSingleBalancedCommandArg(trimmed, cmd);
    if (inner !== null) return inner;
  }
  const bfLarge = extractSingleBalancedCommandArg(trimmed, 'textbf');
  if (bfLarge !== null && bfLarge.startsWith('\\large ')) {
    return bfLarge.slice('\\large '.length);
  }
  const largeOnly = extractSingleBalancedCommandArg(trimmed, 'large');
  if (largeOnly !== null) return largeOnly;
  return trimmed;
}

export function applyHeadingCommand(
  content: string,
  start: number,
  end: number,
  style: HeadingStyle,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  let rangeStart = s;
  let rangeEnd = e;

  // When nothing is selected, operate on the full current line
  if (s === e) {
    const prevNl = content.lastIndexOf('\n', Math.max(0, s - 1));
    rangeStart = prevNl < 0 ? 0 : prevNl + 1;
    const nextNl = content.indexOf('\n', s);
    rangeEnd = nextNl < 0 ? content.length : nextNl;
  }

  const rawSegment = content.slice(rangeStart, rangeEnd);
  const leadingWs = rawSegment.match(/^\s*/)?.[0] ?? '';
  const trailingWs = rawSegment.match(/\s*$/)?.[0] ?? '';
  const stripped = stripHeadingWrapper(rawSegment);

  if (style === 'normal') {
    const replacement = `${leadingWs}${stripped}${trailingWs}`;
    return {
      content: `${content.slice(0, rangeStart)}${replacement}${content.slice(rangeEnd)}`,
      selectionStart: rangeStart + leadingWs.length,
      selectionEnd: rangeStart + leadingWs.length + stripped.length,
    };
  }

  const innerText = stripped || 'Heading';
  const wasPlaceholder = stripped.length === 0;
  const formatted =
    style === 'large' ? `\\textbf{\\large ${innerText}}` : `\\${style}{${innerText}}`;
  const replacement = `${leadingWs}${formatted}${trailingWs}`;
  const innerOffset = leadingWs.length + formatted.indexOf(innerText);

  return {
    content: `${content.slice(0, rangeStart)}${replacement}${content.slice(rangeEnd)}`,
    selectionStart: rangeStart + (wasPlaceholder ? innerOffset : formatted.length),
    selectionEnd:
      rangeStart + (wasPlaceholder ? innerOffset + innerText.length : formatted.length),
  };
}

export function insertOrWrapMath(
  content: string,
  start: number,
  end: number,
  mode: MathInsertMode,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  const selected = content.slice(s, e);

  if (mode === 'inline') {
    if (selected.startsWith('$') && selected.endsWith('$') && selected.length >= 2) {
      const unwrapped = selected.slice(1, -1);
      return insertSnippetAtSelection(content, s, e, unwrapped, 0, unwrapped.length);
    }
    const snippet = `$${selected}$`;
    return insertSnippetAtSelection(content, s, e, snippet, 1, selected.length);
  }

  if (mode === 'display') {
    const body = selected.trim() || 'x = y';
    const snippet = `\\[\n  ${body}\n\\]`;
    return insertSnippetAtSelection(content, s, e, snippet, 5, selected.trim() ? 0 : body.length);
  }

  if (mode === 'equation') {
    const body = selected.trim() || 'E = mc^2';
    const snippet = `\\begin{equation}\n  ${body}\n\\end{equation}`;
    return insertSnippetAtSelection(content, s, e, snippet, 19, selected.trim() ? 0 : body.length);
  }

  if (mode === 'frac') {
    const num = selected.trim() || 'a';
    const snippet = `\\frac{${num}}{b}`;
    return insertSnippetAtSelection(content, s, e, snippet, 6, num.length);
  }

  if (mode === 'sum') {
    const body = selected.trim() || 'x_i';
    const snippet = `\\sum_{i=1}^{n} ${body}`;
    return insertSnippetAtSelection(content, s, e, snippet, snippet.length - body.length, body.length);
  }

  const rad = selected.trim() || 'x';
  const snippet = `\\sqrt{${rad}}`;
  return insertSnippetAtSelection(content, s, e, snippet, 6, rad.length);
}

export function insertHyperlink(
  content: string,
  start: number,
  end: number,
  rawUrl: string,
  rawLabel: string,
): TextEditResult {
  const url = rawUrl.trim() || 'https://example.com';
  const label = rawLabel.trim();
  const snippet = label ? `\\href{${url}}{${label}}` : `\\url{${url}}`;
  return insertSnippetAtSelection(content, start, end, snippet);
}

export function toggleLatexLineComments(
  content: string,
  start: number,
  end: number,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  const lineStart = content.lastIndexOf('\n', Math.max(0, s - 1)) + 1;
  const effectiveEnd = e > lineStart && content[e - 1] === '\n' ? e - 1 : e;
  const nextNl = content.indexOf('\n', effectiveEnd);
  const lineEnd = nextNl < 0 ? content.length : nextNl;

  const block = content.slice(lineStart, lineEnd);
  const blockLines = block.split('\n');
  const nonEmpty = blockLines.filter((line) => line.trim().length > 0);
  const shouldUncomment =
    nonEmpty.length > 0
      ? nonEmpty.every((line) => /^\s*%/.test(line))
      : /^\s*%/.test(blockLines[0] ?? '');

  if (blockLines.length === 1 && blockLines[0].trim().length === 0) {
    if (shouldUncomment) {
      const cleaned = blockLines[0].replace(/^(\s*)%\s?/, '$1');
      return {
        content: `${content.slice(0, lineStart)}${cleaned}${content.slice(lineEnd)}`,
        selectionStart: lineStart + cleaned.length,
        selectionEnd: lineStart + cleaned.length,
      };
    }
    const commented = `${blockLines[0]}% `;
    return {
      content: `${content.slice(0, lineStart)}${commented}${content.slice(lineEnd)}`,
      selectionStart: lineStart + commented.length,
      selectionEnd: lineStart + commented.length,
    };
  }

  const transformed = blockLines.map((line) => {
    if (line.trim().length === 0) return line;
    return shouldUncomment
      ? line.replace(/^(\s*)%\s?/, '$1')
      : line.replace(/^(\s*)/, '$1% ');
  });
  const nextBlock = transformed.join('\n');

  return {
    content: `${content.slice(0, lineStart)}${nextBlock}${content.slice(lineEnd)}`,
    selectionStart: lineStart,
    selectionEnd: lineStart + nextBlock.length,
  };
}

export function insertReviewCommentNote(
  content: string,
  start: number,
  end: number,
  rawNote: string,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  const note = rawNote.trim() || 'TODO: Add note here';
  const prevNl = content.lastIndexOf('\n', Math.max(0, s - 1));
  const beforeOnLine = content.slice(prevNl + 1, s);
  const needsLeadingSpace = beforeOnLine.trim().length > 0 && !/\s$/.test(beforeOnLine);
  const snippet = `${needsLeadingSpace ? ' ' : ''}% ${note}`;
  return insertSnippetAtSelection(content, s, e, snippet);
}

export function insertLatexList(
  content: string,
  start: number,
  end: number,
  mode: ListInsertMode,
): TextEditResult {
  const [s, e] = clampRange(content, start, end);
  if (mode === 'item') {
    const prevNl = content.lastIndexOf('\n', Math.max(0, s - 1));
    const beforeOnLine = content.slice(prevNl + 1, s);
    const prefix = beforeOnLine.trim().length > 0 ? '\n  \\item ' : '\\item ';
    return insertSnippetAtSelection(content, s, e, prefix);
  }

  const selected = content.slice(s, e).trim();
  if (selected) {
    const items = selected
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^(?:\\item\s+|[-*•]\s+|\d+[.)]\s+)/, ''))
      .filter(Boolean);
    const body = (items.length > 0 ? items : [selected]).map((item) => `  \\item ${item}`).join('\n');
    const snippet = `\\begin{${mode}}\n${body}\n\\end{${mode}}`;
    return insertSnippetAtSelection(content, s, e, snippet);
  }

  const lead = `\\begin{${mode}}\n  \\item `;
  const snippet = `${lead}\n\\end{${mode}}`;
  return insertSnippetAtSelection(content, s, e, snippet, lead.length, 0);
}

export function buildLatexTableSnippet(
  rawRows: number,
  rawCols: number,
  options: { style: TableStyle; includeHeader: boolean; wrapTableEnv: boolean },
): { snippet: string; requiredPackage?: 'tabularx' } {
  const rows = Math.max(1, Math.min(10, Math.round(rawRows)));
  const cols = Math.max(1, Math.min(8, Math.round(rawCols)));
  const { style, includeHeader, wrapTableEnv } = options;

  const isBordered = style === 'bordered';
  const isFullWidth = style === 'fullwidth';
  const colSpec = isBordered
    ? `|${Array.from({ length: cols }, () => 'c').join('|')}|`
    : isFullWidth
      ? `@{}${Array.from({ length: cols }, (_, idx) => (idx === 0 ? 'X' : 'l')).join(' ')}@{}`
      : Array.from({ length: cols }, () => 'l').join(' ');

  const lines: string[] = [];
  if (isFullWidth) {
    lines.push(`\\begin{tabularx}{\\linewidth}{${colSpec}}`);
  } else {
    lines.push(`\\begin{tabular}{${colSpec}}`);
  }

  if (isBordered) lines.push('  \\hline');

  for (let r = 0; r < rows; r += 1) {
    const isHeaderRow = includeHeader && r === 0;
    const cells = Array.from({ length: cols }, (_, c) =>
      isHeaderRow ? `\\textbf{Column ${c + 1}}` : `Item ${r + (includeHeader ? 0 : 1)}.${c + 1}`,
    ).join(' & ');
    lines.push(`  ${cells} \\\\`);
    if (isBordered || isHeaderRow) {
      lines.push('  \\hline');
    }
  }

  lines.push(isFullWidth ? '\\end{tabularx}' : '\\end{tabular}');

  if (!wrapTableEnv) {
    return {
      snippet: lines.join('\n'),
      ...(isFullWidth ? { requiredPackage: 'tabularx' } : {}),
    };
  }

  const wrapped = [
    '\\begin{table}[htbp]',
    '  \\centering',
    ...lines.map((line) => `  ${line}`),
    '  \\caption{Summary Table}',
    '  \\label{tab:summary}',
    '\\end{table}',
  ];

  return {
    snippet: wrapped.join('\n'),
    ...(isFullWidth ? { requiredPackage: 'tabularx' } : {}),
  };
}

export interface ProjectLabelMatch {
  label: string;
  filePath: string;
}

export interface ProjectCitationMatch {
  key: string;
  filePath: string;
}

export function extractProjectLabels(files: ProjectFile[]): ProjectLabelMatch[] {
  const seen = new Set<string>();
  const results: ProjectLabelMatch[] = [];
  const rx = /\\label\{([^}\s]+)\}/g;

  for (const file of files) {
    if (isProjectImageFile(file)) continue;
    for (const match of file.content.matchAll(rx)) {
      const label = match[1]?.trim();
      if (!label || seen.has(label)) continue;
      seen.add(label);
      results.push({ label, filePath: file.path });
    }
  }
  return results;
}

export function extractProjectCitations(files: ProjectFile[]): ProjectCitationMatch[] {
  const seen = new Set<string>();
  const results: ProjectCitationMatch[] = [];
  const bibEntryRx = /^@\w+\{\s*([^,\s]+)\s*,/gm;
  const bibItemRx = /\\bibitem(?:\[[^\]]*\])?\{([^}\s]+)\}/g;

  for (const file of files) {
    if (isProjectImageFile(file)) continue;
    for (const match of file.content.matchAll(bibEntryRx)) {
      const key = match[1]?.trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      results.push({ key, filePath: file.path });
    }
    for (const match of file.content.matchAll(bibItemRx)) {
      const key = match[1]?.trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      results.push({ key, filePath: file.path });
    }
  }
  return results;
}

export function isPackageLoadedInProject(files: ProjectFile[], packageName: string): boolean {
  const pkgRx = new RegExp(
    `\\\\(?:usepackage|RequirePackage)(?:\\[[^\\]]*\\])?\\{[^}]*\\b${escapeRegex(packageName)}\\b[^}]*\\}`,
  );
  return files.some((f) => !isProjectImageFile(f) && pkgRx.test(f.content));
}

export function ensurePackageInEntryContent(entryContent: string, packageName: string): string {
  const pkgRx = new RegExp(
    `\\\\(?:usepackage|RequirePackage)(?:\\[[^\\]]*\\])?\\{[^}]*\\b${escapeRegex(packageName)}\\b[^}]*\\}`,
  );
  if (pkgRx.test(entryContent)) return entryContent;

  const pkgLine = `\\usepackage{${packageName}}`;
  const lastUsePkgMatch = Array.from(
    entryContent.matchAll(/^\\usepackage(?:\[[^\]]*\])?\{[^}]+\}.*$/gm),
  ).pop();
  if (lastUsePkgMatch && lastUsePkgMatch.index !== undefined) {
    const insertAt = lastUsePkgMatch.index + lastUsePkgMatch[0].length;
    return `${entryContent.slice(0, insertAt)}\n${pkgLine}${entryContent.slice(insertAt)}`;
  }

  const beginDocMatch = entryContent.match(/^\\begin\{document\}/m);
  if (beginDocMatch && beginDocMatch.index !== undefined) {
    return `${entryContent.slice(0, beginDocMatch.index)}${pkgLine}\n${entryContent.slice(beginDocMatch.index)}`;
  }

  return entryContent;
}

export function findEntryFileForPackage(files: ProjectFile[], entryFile: string): ProjectFile | undefined {
  const normEntry = normalizeProjectPath(entryFile).toLowerCase();
  return (
    files.find((f) => normalizeProjectPath(f.path).toLowerCase() === normEntry) ??
    files.find((f) => !isProjectImageFile(f) && /\\begin\{document\}/.test(f.content))
  );
}

import type { LatexIssueItem } from '@/features/studio/types/ai';
import type { LatexDiagnostic, ProjectFile } from '@/features/studio/types/resume';
import { isProjectImageFile, normalizeProjectPath } from './latexProject';

function isEscaped(line: string, index: number): boolean {
  let slashCount = 0;
  for (let i = index - 1; i >= 0 && line[i] === '\\'; i -= 1) {
    slashCount += 1;
  }
  return slashCount % 2 === 1;
}

function isPercentInsideUrlArg(prefix: string): boolean {
  return /\\(?:href|url|nolinkurl)(?:\[[^\]]*\])?\{[^}]*$/.test(prefix);
}

function stripLineComment(line: string): string {
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '%' && !isEscaped(line, i)) {
      const prefix = line.slice(0, i);
      if (isPercentInsideUrlArg(prefix)) continue;
      return prefix;
    }
  }
  return line;
}

const SKIP_PERCENT_WARNING_LINE = /^%|\\(?:url|href|nolinkurl)\{/;

/**
 * Scans an active `.tex` buffer in real time for common LaTeX typing mistakes
 * and returns line-accurate issues ready for AI repair.
 */
export function scanLatexFileIssues(
  rawSource: string,
  filePath: string,
  isEntryFile: boolean,
): LatexIssueItem[] {
  if (isProjectImageFile({ path: filePath, content: rawSource })) return [];
  if (/\.(cls|sty|def|cfg|bib|bst|lco|ldf)$/i.test(filePath)) return [];

  const source = rawSource.replace(/\r\n?/g, '\n');
  if (!source.trim()) return [];

  const lines = source.split('\n');
  const hasBeginDoc = lines.some((l) => /\\begin\{document\}/.test(stripLineComment(l)));
  const startLine = hasBeginDoc
    ? Math.max(0, lines.findIndex((l) => /\\begin\{document\}/.test(stripLineComment(l))))
    : 0;

  const issues: LatexIssueItem[] = [];
  const braceStack: Array<{ line: number; col: number; context: string }> = [];
  const envStack: Array<{ name: string; line: number }> = [];
  let inTabularEnv = false;
  let skippedBlock: 'iffalse' | 'verbatim' | 'comment' | null = null;

  for (let i = startLine; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    const clean = stripLineComment(line);

    if (skippedBlock === 'iffalse') {
      if (/\\fi(?![a-zA-Z])/.test(clean)) skippedBlock = null;
      continue;
    }
    if (skippedBlock === 'verbatim') {
      if (/\\end\{verbatim\*?\}/.test(clean)) skippedBlock = null;
      continue;
    }
    if (skippedBlock === 'comment') {
      if (/\\end\{comment\}/.test(clean)) skippedBlock = null;
      continue;
    }

    if (/^\s*\\iffalse(?![a-zA-Z])/.test(clean) && !/\\fi(?![a-zA-Z])/.test(clean)) {
      skippedBlock = 'iffalse';
      continue;
    }
    if (/\\begin\{verbatim\*?\}/.test(clean) && !/\\end\{verbatim\*?\}/.test(clean)) {
      skippedBlock = 'verbatim';
      continue;
    }
    if (/\\begin\{comment\}/.test(clean) && !/\\end\{comment\}/.test(clean)) {
      skippedBlock = 'comment';
      continue;
    }

    if (
      /\\begin\{(?:tabular\*?|tabularx|longtable|array|align\*?|matrix|pmatrix|bmatrix|vmatrix|cases|split|gather|eqnarray|IEEEeqnarray|flalign)\}/.test(
        clean,
      )
    ) {
      inTabularEnv = true;
    }

    // Check unbalanced braces per line (skipping inline \verb|...| and URLs with % encoding)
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
      if (isEscaped(line, c)) continue;
      if (ch === '%') {
        const insideHrefOrUrl = isPercentInsideUrlArg(line.slice(0, c));
        if (insideHrefOrUrl) continue;
        if (
          c > 0 &&
          /\d/.test(line[c - 1]) &&
          !SKIP_PERCENT_WARNING_LINE.test(trimmed) &&
          issues.length < 8
        ) {
          issues.push({
            id: `unescaped-pct-${i + 1}`,
            filePath,
            line: i + 1,
            severity: 'warning',
            title: `Line ${i + 1}: Unescaped '%' after number truncates line`,
            description:
              'In LaTeX, a bare "%" turns everything after it into a comment. Escape it as "\\%" so metrics render completely.',
            fixLabel: 'Fix with AI',
          });
        }
        break;
      }

      if (ch === '{') {
        braceStack.push({ line: i + 1, col: c, context: trimmed.slice(0, 42) });
      } else if (ch === '}') {
        if (braceStack.length === 0 && issues.length < 8) {
          issues.push({
            id: `extra-brace-${i + 1}-${c}`,
            filePath,
            line: i + 1,
            severity: 'error',
            title: `Line ${i + 1}: Unexpected closing brace '}'`,
            description: 'Extra closing curly brace with no matching opening "{".',
            fixLabel: 'Fix with AI',
          });
        } else {
          braceStack.pop();
        }
      }
    }

    // Track \begin{env} and \end{env} pairs cleanly
    const envMatches = clean.matchAll(/\\(begin|end)\{([a-zA-Z0-9*]+)\}/g);
    for (const m of envMatches) {
      const kind = m[1];
      const envName = m[2];
      if (kind === 'begin') {
        envStack.push({ name: envName, line: i + 1 });
      } else {
        const last = envStack[envStack.length - 1];
        if (!last) {
          if (issues.length < 8) {
            issues.push({
              id: `stray-end-${envName}-${i + 1}`,
              filePath,
              line: i + 1,
              severity: 'error',
              title: `Line ${i + 1}: Unexpected \\end{${envName}}`,
              description: `Found \\end{${envName}} without a matching \\begin{${envName}}.`,
              fixLabel: 'Fix with AI',
            });
          }
        } else if (last.name !== envName) {
          if (issues.length < 8) {
            issues.push({
              id: `mismatch-end-${envName}-${i + 1}`,
              filePath,
              line: i + 1,
              severity: 'error',
              title: `Line ${i + 1}: Mismatched \\end{${envName}} (expected \\end{${last.name}})`,
              description: `Opened \\begin{${last.name}} on line ${last.line}, so LaTeX expects \\end{${last.name}}.`,
              fixLabel: 'Fix with AI',
            });
          }
          envStack.pop();
        } else {
          envStack.pop();
        }
      }
    }

    // Detect unescaped '&' outside tables / macro definitions
    if (
      !inTabularEnv &&
      !/\\(?:href|url|nolinkurl|begin|end|newcommand|renewcommand|providecommand|def)\b/.test(
        clean,
      ) &&
      issues.length < 8
    ) {
      for (let c = 0; c < clean.length; c += 1) {
        if (clean[c] === '&' && !isEscaped(clean, c)) {
          issues.push({
            id: `unescaped-amp-${i + 1}`,
            filePath,
            line: i + 1,
            severity: 'warning',
            title: `Line ${i + 1}: Unescaped '&' character outside table`,
            description:
              'Bare "&" is reserved for table alignment in LaTeX. Use "\\&" in role titles, company names, or text.',
            fixLabel: 'Fix with AI',
          });
          break;
        }
      }
    }

    if (
      /\\end\{(?:tabular\*?|tabularx|longtable|array|align\*?|matrix|pmatrix|bmatrix|vmatrix|cases|split|gather|eqnarray|IEEEeqnarray|flalign)\}/.test(
        clean,
      )
    ) {
      inTabularEnv = false;
    }
  }

  for (const open of braceStack) {
    if (issues.length >= 8) break;
    issues.push({
      id: `unclosed-brace-${open.line}-${open.col}`,
      filePath,
      line: open.line,
      severity: 'error',
      title: `Line ${open.line}: Missing closing '}'`,
      description: `Opening brace in "${open.context}" is not closed.`,
      fixLabel: 'Fix with AI',
    });
  }

  for (let idx = envStack.length - 1; idx >= 0 && issues.length < 8; idx -= 1) {
    const unclosed = envStack[idx];
    const isDocEnv = unclosed.name === 'document';
    if (isDocEnv && !isEntryFile) continue;

    issues.push({
      id: `unclosed-env-${unclosed.name}-${unclosed.line}`,
      filePath,
      line: unclosed.line,
      severity: 'error',
      title: `Line ${unclosed.line}: Unclosed \\begin{${unclosed.name}}`,
      description: `Missing \\end{${unclosed.name}} closing tag for block opened on line ${unclosed.line}.`,
      fixLabel: 'Fix with AI',
    });
  }

  return issues.sort((a, b) => a.line - b.line);
}

/**
 * Scans all `.tex` files across the project, prioritizing the currently active file and entry file.
 */
export function scanProjectLatexIssues(
  files: ProjectFile[],
  entryFile: string,
  priorityFilePath?: string,
): LatexIssueItem[] {
  if (!files || files.length === 0) return [];
  const normEntry = normalizeProjectPath(entryFile);
  const normPriority = priorityFilePath ? normalizeProjectPath(priorityFilePath) : '';

  const texFiles = files.filter((f) => f.path.toLowerCase().endsWith('.tex'));
  const targetFiles = texFiles.length > 0 ? texFiles : files;

  const ordered = [...targetFiles].sort((a, b) => {
    const aNorm = normalizeProjectPath(a.path);
    const bNorm = normalizeProjectPath(b.path);
    if (aNorm === normPriority && bNorm !== normPriority) return -1;
    if (bNorm === normPriority && aNorm !== normPriority) return 1;
    if (aNorm === normEntry && bNorm !== normEntry) return -1;
    if (bNorm === normEntry && aNorm !== normEntry) return 1;
    return aNorm.localeCompare(bNorm);
  });

  const collected: LatexIssueItem[] = [];
  for (const file of ordered) {
    const fileIssues = scanLatexFileIssues(
      file.content,
      file.path,
      normalizeProjectPath(file.path) === normEntry,
    );
    collected.push(...fileIssues);
    if (collected.length >= 12) break;
  }

  return collected.slice(0, 12);
}

/**
 * Merges compile/structural `LatexDiagnostic` errors with real-time syntax issues without duplicates.
 */
export function mergeLatexDiagnosticWithIssues(
  issues: LatexIssueItem[],
  globalDiagnostic: LatexDiagnostic | null,
  fallbackFilePath: string,
): LatexIssueItem[] {
  const merged: LatexIssueItem[] = [...issues];
  const diagFile = globalDiagnostic?.filePath || fallbackFilePath;
  if (
    globalDiagnostic &&
    !issues.some(
      (it) =>
        (it.line === globalDiagnostic.line &&
          normalizeProjectPath(it.filePath) === normalizeProjectPath(diagFile)) ||
        it.title === globalDiagnostic.title,
    )
  ) {
    merged.unshift({
      id: `compile-diag-${globalDiagnostic.line}`,
      filePath: diagFile,
      line: globalDiagnostic.line,
      severity: 'error',
      title: globalDiagnostic.title,
      description: globalDiagnostic.suggestion,
      fixLabel: 'Fix with AI',
    });
  }
  return merged;
}

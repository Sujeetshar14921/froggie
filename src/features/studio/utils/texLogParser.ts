import type { LatexIssueItem } from '@/features/studio/types/ai';
import type { LatexDiagnostic, ProjectFile } from '@/features/studio/types/resume';
import { mergeLatexDiagnosticWithIssues } from './latexDiagnostics';
import { DEFAULT_ENTRY_FILE, isProjectImageFile, normalizeProjectPath } from './latexProject';

export type TexLogLevel = 'error' | 'warning' | 'info';

export interface TexLogEntry {
  id: string;
  level: TexLogLevel;
  title: string;
  description: string;
  filePath: string;
  displayFilePath: string;
  line: number;
  rawExcerpt?: string;
  canAiFix: boolean;
}

export interface ParsedTexLogsResult {
  entries: TexLogEntry[];
  errors: TexLogEntry[];
  warnings: TexLogEntry[];
  infos: TexLogEntry[];
}

function buildProjectPathMatcher(files: ProjectFile[]) {
  const textPaths = files
    .filter((f) => !isProjectImageFile(f))
    .map((f) => normalizeProjectPath(f.path));

  const byLower = new Map<string, string>();
  const byBase = new Map<string, string[]>();

  for (const p of textPaths) {
    byLower.set(p.toLowerCase(), p);
    const base = (p.split('/').pop() ?? p).toLowerCase();
    const list = byBase.get(base) ?? [];
    list.push(p);
    byBase.set(base, list);
  }

  return (rawRef: string): { path: string; isProjectFile: boolean } => {
    const cleaned = rawRef.trim().replace(/^"+|"+$/g, '').replace(/\\/g, '/');
    const withoutDot = normalizeProjectPath(cleaned);
    if (!withoutDot) return { path: '', isProjectFile: false };

    const direct = byLower.get(withoutDot.toLowerCase());
    if (direct) return { path: direct, isProjectFile: true };

    // Handle absolute workdir paths like /tmp/froggie-tex-xxxx/sections/experience.tex
    const lowerCleaned = cleaned.toLowerCase();
    for (const known of textPaths) {
      const kLower = known.toLowerCase();
      if (lowerCleaned.endsWith(`/${kLower}`) || lowerCleaned === kLower) {
        return { path: known, isProjectFile: true };
      }
    }

    const base = (withoutDot.split('/').pop() ?? withoutDot).toLowerCase();
    const baseMatches = byBase.get(base);
    if (baseMatches && baseMatches.length === 1) {
      return { path: baseMatches[0], isProjectFile: true };
    }

    return { path: withoutDot, isProjectFile: false };
  };
}

function orderLogLinesWithFileLogFirst(logText: string): string[] {
  const lines = logText.split('\n');
  const texBannerIdx = lines.findIndex((line) =>
    /^This is (?:XeTeX|pdfTeX|pdfeTeX|LuaTeX|LuaHBTeX|e-TeX|TeX), Version/i.test(line.trim()),
  );
  if (texBannerIdx <= 0) return lines;
  return [...lines.slice(texBannerIdx), ...lines.slice(0, texBannerIdx)];
}
function formatDisplayPath(filePath: string): string {
  const clean = normalizeProjectPath(filePath);
  if (!clean) return `./${DEFAULT_ENTRY_FILE}`;
  return clean.startsWith('./') ? clean : `./${clean}`;
}

export function parseTexCompileLogs(options: {
  compileLog?: string;
  issues: LatexIssueItem[];
  globalDiagnostic: LatexDiagnostic | null;
  activeFilePath: string;
  files: ProjectFile[];
  entryFile?: string;
}): ParsedTexLogsResult {
  const entryFallback = normalizeProjectPath(options.entryFile || options.activeFilePath || DEFAULT_ENTRY_FILE) || DEFAULT_ENTRY_FILE;
  const resolvePath = buildProjectPathMatcher(options.files);

  const rawEntries: TexLogEntry[] = [];
  const seenKeys = new Set<string>();

  const pushEntry = (candidate: Omit<TexLogEntry, 'displayFilePath'>) => {
    const cleanFile = normalizeProjectPath(candidate.filePath) || entryFallback;
    const cleanLine = Math.max(1, Number(candidate.line) || 1);
    const titleNorm = candidate.title.trim().replace(/\s+/g, ' ');
    const dedupeKey =
      candidate.level === 'info'
        ? `info|${titleNorm.toLowerCase()}`
        : `${candidate.level}|${cleanFile.toLowerCase()}|${cleanLine}|${titleNorm.slice(0, 72).toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    rawEntries.push({
      ...candidate,
      title: titleNorm,
      filePath: cleanFile,
      displayFilePath: formatDisplayPath(cleanFile),
      line: cleanLine,
    });
  };

  // 1. Parse raw TeX/Tectonic compiler output into structured Errors, Warnings, and Info (Overfull/Underfull etc.)
  const logText = (options.compileLog ?? '').replace(/\r\n?/g, '\n');
  if (logText.trim()) {
    const lines = orderLogLinesWithFileLogFirst(logText);
    const fileStack: Array<{ path: string; isProjectFile: boolean; depth: number }> = [];
    let parenDepth = 0;

    const getCurrentProjectFile = () => {
      for (let i = fileStack.length - 1; i >= 0; i -= 1) {
        if (fileStack[i].isProjectFile) return fileStack[i].path;
      }
      return entryFallback;
    };

    const fileOpenStartRx = /^\("?(?:\.\/|[A-Za-z]:[\\/]|\/)?([^\s()<>"]+\.(?:tex|cls|sty|bib|ltx|def|cfg))/i;
    const trackFileOpensInLine = (line: string) => {
      for (let idx = 0; idx < line.length; idx += 1) {
        const ch = line[idx];
        if (ch === '(') {
          parenDepth += 1;
          const match = fileOpenStartRx.exec(line.slice(idx));
          if (match?.[1]) {
            const matched = resolvePath(match[1]);
            fileStack.push({
              path: matched.path,
              isProjectFile: matched.isProjectFile,
              depth: parenDepth,
            });
          }
        } else if (ch === ')') {
          while (fileStack.length > 0 && fileStack[fileStack.length - 1].depth >= parenDepth) {
            fileStack.pop();
          }
          parenDepth = Math.max(0, parenDepth - 1);
        }
      }
    };

    for (let i = 0; i < lines.length; i += 1) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      trackFileOpensInLine(rawLine);

      // A) Overfull / Underfull \hbox / \vbox -> Info (matches Overleaf Logs panel)
      const boxMatch = trimmed.match(/^((?:Overfull|Underfull)\s+\\[hv]box\s+.+)$/);
      if (boxMatch) {
        const lineMatch = trimmed.match(/\bat lines?\s+(\d+)(?:--\d+)?/i);
        const lineNum = lineMatch ? Number(lineMatch[1]) : 1;
        const contextLines: string[] = [];
        for (let j = i + 1; j < Math.min(lines.length, i + 4); j += 1) {
          const nextTrim = lines[j].trim();
          if (!nextTrim) break;
          if (/^(?:Overfull|Underfull|LaTeX|Package|Class|error:|warning:|!|\()/i.test(nextTrim)) {
            break;
          }
          contextLines.push(lines[j]);
        }

        const currentFile = getCurrentProjectFile();
        pushEntry({
          id: `log-info-${i}`,
          level: 'info',
          title: boxMatch[1],
          description:
            currentFile === entryFallback
              ? `Typography box notice detected during compilation.`
              : `Typography box notice in ${currentFile}.`,
          filePath: currentFile,
          line: lineNum,
          rawExcerpt: [rawLine, ...contextLines].join('\n'),
          canAiFix: false,
        });
        continue;
      }

      // B) Tectonic explicit error: "error: ./sections/exp.tex:12: ..."
      const tectonicFileErr = trimmed.match(
        /^error:\s+(?:\.\/)?([^\n:]+\.(?:tex|cls|sty|ltx|bib)):(\d+):\s*(.+)$/i,
      );
      if (tectonicFileErr) {
        const resolved = resolvePath(tectonicFileErr[1]);
        const excerpt = lines.slice(i, Math.min(lines.length, i + 4)).join('\n');
        pushEntry({
          id: `log-err-tec-${i}`,
          level: 'error',
          title: tectonicFileErr[3].trim(),
          description: `Compiler error reported on line ${tectonicFileErr[2]}.`,
          filePath: resolved.path || entryFallback,
          line: Number(tectonicFileErr[2]) || 1,
          rawExcerpt: excerpt,
          canAiFix: resolved.isProjectFile || true,
        });
        continue;
      }

      // C) pdflatex -file-line-error: "./sections/exp.tex:12: ..."
      const pdflatexFileErr = trimmed.match(
        /^(?:\.\/)?([^\s:]+\.(?:tex|cls|sty|ltx|bib)):(\d+):\s*(.+)$/i,
      );
      if (pdflatexFileErr) {
        const resolved = resolvePath(pdflatexFileErr[1]);
        const excerpt = lines.slice(i, Math.min(lines.length, i + 4)).join('\n');
        pushEntry({
          id: `log-err-fl-${i}`,
          level: 'error',
          title: pdflatexFileErr[3].trim(),
          description: `Compiler error reported on line ${pdflatexFileErr[2]}.`,
          filePath: resolved.path || entryFallback,
          line: Number(pdflatexFileErr[2]) || 1,
          rawExcerpt: excerpt,
          canAiFix: true,
        });
        continue;
      }

      // D) Standard TeX `! Error message` + `l.<line>`
      if (trimmed.startsWith('! ')) {
        const message = trimmed.slice(2).trim();
        let errLine = 1;
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j += 1) {
          const lMatch = lines[j].trim().match(/^l\.(\d+)\s*(.*)$/);
          if (lMatch) {
            errLine = Number(lMatch[1]) || 1;
            break;
          }
        }
        const currentFile = getCurrentProjectFile();
        pushEntry({
          id: `log-err-bang-${i}`,
          level: 'error',
          title: message,
          description: `TeX halted while compiling ${currentFile} at line ${errLine}.`,
          filePath: currentFile,
          line: errLine,
          rawExcerpt: lines.slice(i, Math.min(lines.length, i + 5)).join('\n'),
          canAiFix: true,
        });
        continue;
      }

      // E) LaTeX / Package / Class Warning
      const warnMatch = trimmed.match(
        /^((?:LaTeX|Package\s+[^\s:]+|Class\s+[^\s:]+)\s+Warning:\s*.+)$/,
      );
      if (warnMatch) {
        const collected = [warnMatch[1]];
        for (let j = i + 1; j < Math.min(lines.length, i + 4); j += 1) {
          if (/^\s{2,}\S/.test(lines[j])) {
            collected.push(lines[j].trim());
          } else {
            break;
          }
        }
        const fullMsg = collected.join(' ');
        const inputLineMatch = fullMsg.match(/on input line (\d+)/i);
        const currentFile = getCurrentProjectFile();
        pushEntry({
          id: `log-warn-${i}`,
          level: 'warning',
          title: fullMsg,
          description: inputLineMatch
            ? `Reported at line ${inputLineMatch[1]} in ${currentFile}.`
            : `Compiler warning in ${currentFile}.`,
          filePath: currentFile,
          line: inputLineMatch ? Number(inputLineMatch[1]) : 1,
          rawExcerpt: lines.slice(i, Math.min(lines.length, i + collected.length)).join('\n'),
          canAiFix: true,
        });
        continue;
      }

      // F) Missing character / font notice or Tectonic warning
      if (/^Missing character:/i.test(trimmed) || /^warning:\s+/i.test(trimmed)) {
        if (!/^warning:\s+halted/i.test(trimmed)) {
          const currentFile = getCurrentProjectFile();
          const lineMatch = trimmed.match(/\bline\s+(\d+)/i);
          pushEntry({
            id: `log-warn-misc-${i}`,
            level: 'warning',
            title: trimmed.replace(/^warning:\s+/i, ''),
            description: `Compiler notice in ${currentFile}.`,
            filePath: currentFile,
            line: lineMatch ? Number(lineMatch[1]) : 1,
            rawExcerpt: rawLine,
            canAiFix: false,
          });
        }
        continue;
      }

      // G) Generic Tectonic `error: ...`
      if (/^error:\s+/i.test(trimmed) && !/halted on potentially fatal error/i.test(trimmed)) {
        const currentFile = getCurrentProjectFile();
        pushEntry({
          id: `log-err-gen-${i}`,
          level: 'error',
          title: trimmed.replace(/^error:\s+/i, ''),
          description: `Compilation stopped in ${currentFile}.`,
          filePath: currentFile,
          line: 1,
          rawExcerpt: lines.slice(i, Math.min(lines.length, i + 4)).join('\n'),
          canAiFix: true,
        });
      }
    }
  }

  // 2. Merge live syntax issues & backend diagnostic (deduplicated against raw log entries)
  const mergedStaticIssues = mergeLatexDiagnosticWithIssues(
    options.issues,
    options.globalDiagnostic,
    options.activeFilePath || entryFallback,
  );
  for (const issue of mergedStaticIssues) {
    const resolved = resolvePath(issue.filePath || entryFallback);
    const diagExcerpt =
      options.globalDiagnostic &&
      issue.id === `compile-diag-${options.globalDiagnostic.line}`
        ? options.globalDiagnostic.logSnippet
        : undefined;
    pushEntry({
      id: `static-${issue.id}`,
      level: issue.severity === 'error' ? 'error' : 'warning',
      title: issue.title,
      description: issue.description,
      filePath: resolved.path || entryFallback,
      line: issue.line,
      rawExcerpt: diagExcerpt,
      canAiFix: true,
    });
  }

  const levelPriority: Record<TexLogLevel, number> = { error: 0, warning: 1, info: 2 };
  const sorted = [...rawEntries].sort(
    (a, b) => levelPriority[a.level] - levelPriority[b.level] || a.line - b.line,
  );

  return {
    entries: sorted,
    errors: sorted.filter((e) => e.level === 'error'),
    warnings: sorted.filter((e) => e.level === 'warning'),
    infos: sorted.filter((e) => e.level === 'info'),
  };
}

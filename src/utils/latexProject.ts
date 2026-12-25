import type {
  DocumentKind,
  ProjectFile,
  ProjectOutlineEntry,
  ResumeDocument,
} from '../types/resume';
import {
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  ENTRY_FILE_TO_DOCUMENT_TYPE,
  getEntryFileBasename,
  normalizeProjectPath,
  resolveDocumentKindFromEntryFile,
  RESUME_ENTRY_FILE,
} from './documentKind';
import {
  renderResumeMainWrapper,
  renderResumeSectionLatex,
} from './latexGenerator';
import { getSectionDisplayLabel } from './sectionStatus';

export {
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  ENTRY_FILE_TO_DOCUMENT_TYPE,
  getEntryFileBasename,
  normalizeProjectPath,
  resolveDocumentKindFromEntryFile,
  RESUME_ENTRY_FILE,
};

export function isStandaloneProjectFile(file: Pick<ProjectFile, 'path' | 'content'>): boolean {
  return /\\documentclass|\\begin\{document\}/.test(file.content);
}

export function resolvePreviewDocumentSource(
  files: ProjectFile[],
  entryFile: string,
): { effectiveEntry: string; source: string; documentKind: DocumentKind } {
  const targetEntry = entryFile || DEFAULT_ENTRY_FILE;
  return {
    effectiveEntry: targetEntry,
    source: resolveProjectSource(files, targetEntry),
    documentKind: resolveDocumentKindFromEntryFile(targetEntry),
  };
}

export function ensureTexExtension(path: string): string {
  const normalized = normalizeProjectPath(path);
  if (!normalized) return 'untitled.tex';
  return /\.(tex|cls|sty|bib)$/i.test(normalized) ? normalized : `${normalized}.tex`;
}

function slugifySectionFileName(heading: string): string {
  const slug = heading
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `${slug || 'section'}.tex`;
}

function formatInputDirective(filePath: string): string {
  const clean = normalizeProjectPath(filePath).replace(/\.tex$/i, '');
  return `\\input{${clean}}`;
}

export function buildProjectFilesFromResume(doc: ResumeDocument): {
  files: ProjectFile[];
  folders: string[];
} {
  const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
  const files: ProjectFile[] = [];
  const inputLines: string[] = [];
  const usedPaths = new Set<string>([entryFile]);

  for (const secId of doc.sectionOrder) {
    if (secId === 'personal' || secId === 'links') continue;
    const sectionLines = renderResumeSectionLatex(secId, doc);
    if (sectionLines.length === 0) continue;

    const label = getSectionDisplayLabel(secId, doc);
    let filePath = `sections/${slugifySectionFileName(label)}`;
    let counter = 2;
    while (usedPaths.has(filePath)) {
      filePath = `sections/${slugifySectionFileName(label).replace(/\.tex$/, '')}_${counter}.tex`;
      counter += 1;
    }
    usedPaths.add(filePath);
    files.push({
      path: filePath,
      content: `${sectionLines.join('\n')}\n`,
    });
    inputLines.push(formatInputDirective(filePath));
  }

  const mainContent = renderResumeMainWrapper(doc, inputLines);
  return {
    files: [{ path: entryFile, content: mainContent }, ...files],
    folders: ['sections'],
  };
}

function findMatchingProjectFile(
  files: ProjectFile[],
  rawTarget: string,
): ProjectFile | undefined {
  const clean = normalizeProjectPath(rawTarget);
  const candidates = [clean, `${clean}.tex`];
  for (const c of candidates) {
    const found = files.find((f) => normalizeProjectPath(f.path).toLowerCase() === c.toLowerCase());
    if (found) return found;
  }
  return undefined;
}

/**
 * Recursively resolves modular LaTeX \input{...} and \include{...} directives from entryFile.
 */
export function resolveProjectSource(
  files: ProjectFile[],
  entryFile = DEFAULT_ENTRY_FILE,
): string {
  const root =
    findMatchingProjectFile(files, entryFile) ??
    files[0];
  if (!root) return '';

  const visit = (file: ProjectFile, stack: Set<string>): string => {
    const normalizedPath = normalizeProjectPath(file.path).toLowerCase();
    if (stack.has(normalizedPath)) {
      return `% Skipped circular \\input{${file.path}}`;
    }
    const nextStack = new Set(stack);
    nextStack.add(normalizedPath);

    return file.content.replace(
      /^([ \t]*)\\(?:input|include)\{([^}]+)\}/gm,
      (full, indent: string, target: string) => {
        const trimmedTarget = target.trim();
        const child = findMatchingProjectFile(files, trimmedTarget);
        if (!child) return full;
        const resolvedChild = visit(child, nextStack).trimEnd();
        return indent
          ? resolvedChild
              .split('\n')
              .map((line) => `${indent}${line}`)
              .join('\n')
          : resolvedChild;
      },
    );
  };

  return visit(root, new Set<string>());
}

/**
 * Checks whether a project file is referenced via \input{...} or \include{...} in entryFile.
 */
export function isFileIncludedInEntry(
  files: ProjectFile[],
  targetPath: string,
  entryFile = DEFAULT_ENTRY_FILE,
): boolean {
  const norm = normalizeProjectPath(targetPath).toLowerCase();
  if (norm === normalizeProjectPath(entryFile).toLowerCase()) return true;
  const entry = findMatchingProjectFile(files, entryFile);
  if (!entry) return false;
  const pattern = /\\(?:input|include)\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(entry.content)) !== null) {
    const resolved = findMatchingProjectFile(files, match[1]);
    if (resolved && normalizeProjectPath(resolved.path).toLowerCase() === norm) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts navigable section headings along with their exact filePath and 1-based line number.
 */
export function extractProjectOutline(
  files: ProjectFile[],
  entryFile = DEFAULT_ENTRY_FILE,
): ProjectOutlineEntry[] {
  const outline: ProjectOutlineEntry[] = [];
  const visited = new Set<string>();
  const headingLineRegex =
    /\\(?:section\*?|Section|cvsection|cvSection|rSection|ressection|resumeSection|resheading|sectiontitle|sectionheading|mysection|cvheading|begin\{(?:rSection|cvsection|cvSection|resumeSection)\})\{([^}]*)\}/;

  const scanFile = (file: ProjectFile) => {
    const key = normalizeProjectPath(file.path).toLowerCase();
    if (visited.has(key)) return;
    visited.add(key);

    const lines = file.content.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith('%')) continue;

      const inputMatch = line.match(/\\(?:input|include)\{([^}]+)\}/);
      if (inputMatch) {
        const child = findMatchingProjectFile(files, inputMatch[1]);
        if (child) scanFile(child);
        continue;
      }

      const hMatch = line.match(headingLineRegex);
      if (hMatch && hMatch[1]) {
        const cleanHeading = hMatch[1]
          .replace(/\\(?:textbf|textit|emph|textsc|large|Large|LARGE|bf|sc)\{([^}]*)\}/g, '$1')
          .replace(/\\([&%$#_{}])/g, '$1')
          .replace(/[{}]/g, '')
          .trim();
        if (cleanHeading) {
          outline.push({
            heading: cleanHeading,
            filePath: file.path,
            line: i + 1,
          });
        }
      }
    }
  };

  const entry = findMatchingProjectFile(files, entryFile);
  if (entry) scanFile(entry);
  for (const file of files) {
    scanFile(file);
  }

  return outline;
}

/**
 * Splits a monolithic pasted single-file LaTeX document (e.g. from ChatGPT/Claude) into modular sections/*.tex + resume.tex.
 */
export function splitMonolithicLatexIntoProject(
  rawSource: string,
  entryFile = DEFAULT_ENTRY_FILE,
): { files: ProjectFile[]; folders: string[] } {
  const normalized = rawSource.replace(/\r\n?/g, '\n');

  // Locate explicit top-level section lines cleanly
  const lines = normalized.split('\n');
  const startLineIndices: Array<{ lineIdx: number; heading: string }> = [];
  const lineHeadingRegex =
    /^\s*(?:\\begin\{(rSection|cvsection|cvSection)\}|\\(?:section\*?|Section|cvsection|cvSection|rSection|resSection|resumeSection|resheading|sectiontitle|sectionheading|mysection|cvheading))\{([^}]*)\}/;

  let insidePreamble = /\\begin\{document\}/.test(normalized);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/\\begin\{document\}/.test(line)) {
      insidePreamble = false;
      continue;
    }
    if (insidePreamble || line.trim().startsWith('%')) continue;
    const match = line.match(lineHeadingRegex);
    if (match) {
      startLineIndices.push({
        lineIdx: i,
        heading: match[2].replace(/\\[a-zA-Z]+\s*|\{|\}/g, '').trim() || `section_${i}`,
      });
    }
  }

  if (startLineIndices.length < 2) {
    return {
      files: [{ path: entryFile, content: normalized }],
      folders: ['sections'],
    };
  }

  const endDocIdx = lines.findIndex((l) => /\\end\{document\}/.test(l));
  const lastSectionEnd = endDocIdx >= 0 ? endDocIdx : lines.length;
  const headerPrefixLines = lines.slice(0, startLineIndices[0].lineIdx);
  const trailerLines = endDocIdx >= 0 ? lines.slice(endDocIdx) : [];

  const sectionFiles: ProjectFile[] = [];
  const inputDirectives: string[] = [];
  const usedPaths = new Set<string>([entryFile]);

  for (let idx = 0; idx < startLineIndices.length; idx += 1) {
    const cur = startLineIndices[idx];
    const nextStart =
      idx + 1 < startLineIndices.length ? startLineIndices[idx + 1].lineIdx : lastSectionEnd;
    const chunk = lines.slice(cur.lineIdx, nextStart).join('\n').trim();
    if (!chunk) continue;

    let filePath = `sections/${slugifySectionFileName(cur.heading)}`;
    let suffix = 2;
    while (usedPaths.has(filePath)) {
      filePath = `sections/${slugifySectionFileName(cur.heading).replace(/\.tex$/, '')}_${suffix}.tex`;
      suffix += 1;
    }
    usedPaths.add(filePath);
    sectionFiles.push({ path: filePath, content: `${chunk}\n` });
    inputDirectives.push(formatInputDirective(filePath));
  }

  const nextMainContent = [
    ...headerPrefixLines,
    ...inputDirectives,
    ...trailerLines,
  ].join('\n');

  return {
    files: [{ path: entryFile, content: nextMainContent }, ...sectionFiles],
    folders: ['sections'],
  };
}

export function buildNewSectionStub(filePath: string): string {
  const baseName = normalizeProjectPath(filePath)
    .split('/')
    .pop()
    ?.replace(/\.(tex|cls|sty|bib)$/i, '') ?? 'Custom Section';
  const title = baseName
    .split(/[_-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return `\\section*{${title || 'Custom Section'}}\n\\begin{itemize}\n  \\item Add details here\n\\end{itemize}\n`;
}

export function insertInputIntoMain(mainContent: string, targetPath: string): string {
  const directive = formatInputDirective(targetPath);
  if (mainContent.includes(directive)) return mainContent;
  const endIdx = mainContent.lastIndexOf('\\end{document}');
  if (endIdx >= 0) {
    const before = mainContent.slice(0, endIdx).trimEnd();
    const after = mainContent.slice(endIdx);
    return `${before}\n${directive}\n\n${after}`;
  }
  return `${mainContent.trimEnd()}\n${directive}\n`;
}

export function removeInputFromMain(mainContent: string, targetPath: string): string {
  const bare = normalizeProjectPath(targetPath).replace(/\.tex$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^\\s*\\\\(?:input|include)\\{${bare}(?:\\.tex)?\\}\\s*\\n?`, 'gm');
  return mainContent.replace(pattern, '');
}

export function updateInputInMain(
  mainContent: string,
  oldPath: string,
  newPath: string,
): string {
  const bareOld = normalizeProjectPath(oldPath).replace(/\.tex$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\\\(input|include)\\{${bareOld}(?:\\.tex)?\\}`, 'g');
  const bareNew = normalizeProjectPath(newPath).replace(/\.tex$/i, '');
  return mainContent.replace(pattern, `\\$1{${bareNew}}`);
}

function escapeTexInline(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1');
}

interface BuildCoverLetterLatexOptions {
  fullName?: string;
  contactLine?: string;
  targetRole?: string;
  skillsHighlight?: string;
  sourceLabel?: string;
  concise?: boolean;
}

export function buildCoverLetterLatex(options: BuildCoverLetterLatexOptions): string {
  const name = escapeTexInline(options.fullName?.trim() || 'Candidate Name');
  const contact = options.contactLine?.trim() || 'candidate@email.com $|$ +91-00000-00000';
  const role = escapeTexInline(options.targetRole?.trim() || 'Software Engineering Role');
  const skills = escapeTexInline(options.skillsHighlight?.trim() || 'distributed systems and modern web architecture');
  const sourceNote = escapeTexInline(options.sourceLabel?.trim() || 'workspace resume');
  const todayStr = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const bodyParagraphs = options.concise
    ? [
        `I am excited to apply for the ${role} position. Backed by hands-on experience in ${skills}, I specialize in shipping reliable, latency-sensitive software and collaborating cleanly across engineering teams.`,
        '',
        `As outlined in my ${sourceNote}, I focus on building scalable services with measurable uptime and performance improvements. I would welcome the opportunity to discuss how I can contribute immediately to your roadmap.`,
      ]
    : [
        `I am writing to express strong interest in your ${role} opening. Across my engineering experience detailed in ${sourceNote}, I have designed and delivered production systems centered around ${skills}, combining clean architecture with measurable reliability gains.`,
        '',
        'In my recent work, I emphasized performance optimization, automated verification, and cross-functional collaboration—reducing bottlenecks while keeping codebases well-structured and maintainable. I am eager to bring this same ownership mindset to your engineering team.',
        '',
        'Thank you for your time and consideration. I look forward to discussing how my background aligns with your goals.',
      ];

  return [
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage[margin=0.8in]{geometry}',
    '\\usepackage{hyperref}',
    '\\begin{document}',
    '',
    '\\begin{flushleft}',
    `{\\LARGE \\textbf{${name}}} \\\\`,
    `${contact}`,
    '\\end{flushleft}',
    '\\hrule',
    '',
    todayStr,
    '',
    '\\textbf{Hiring Manager} \\\\',
    `${role} Team`,
    '',
    'Dear Hiring Manager,',
    '',
    ...bodyParagraphs,
    '',
    'Sincerely, \\\\',
    `\\textbf{${name}}`,
    '',
    '\\end{document}',
    '',
  ].join('\n');
}

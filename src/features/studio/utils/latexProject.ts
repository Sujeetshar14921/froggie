import type {
  DocumentKind,
  ProjectFile,
  ProjectOutlineEntry,
  ResumeDocument,
} from '@/features/studio/types/resume';
import {
  ACADEMIC_ENTRY_FILE,
  BOOK_ENTRY_FILE,
  CERTIFICATE_ENTRY_FILE,
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  deriveFoldersFromFiles,
  ENTRY_FILE_TO_DOCUMENT_TYPE,
  getDocumentKindLabel,
  getEntryFileBasename,
  inferDocumentKind,
  MAIN_ENTRY_FILE,
  normalizeProjectPath,
  PRESENTATION_ENTRY_FILE,
  RESEARCH_PAPER_ENTRY_FILE,
  resolveDocumentKindFromEntryFile,
  RESUME_ENTRY_FILE,
} from './documentKind';
import {
  renderResumeMainWrapper,
  renderResumeSectionLatex,
} from './latexGenerator';
import { getSectionDisplayLabel } from './sectionStatus';

export {
  ACADEMIC_ENTRY_FILE,
  BOOK_ENTRY_FILE,
  CERTIFICATE_ENTRY_FILE,
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  deriveFoldersFromFiles,
  ENTRY_FILE_TO_DOCUMENT_TYPE,
  getDocumentKindLabel,
  getEntryFileBasename,
  inferDocumentKind,
  MAIN_ENTRY_FILE,
  normalizeProjectPath,
  PRESENTATION_ENTRY_FILE,
  RESEARCH_PAPER_ENTRY_FILE,
  resolveDocumentKindFromEntryFile,
  RESUME_ENTRY_FILE,
};

export function isStandaloneProjectFile(file: Pick<ProjectFile, 'path' | 'content'>): boolean {
  return /\\documentclass|\\begin\{document\}/.test(file.content);
}

export function resolvePreviewDocumentSource(
  files: ProjectFile[],
  entryFile: string,
  hints?: { title?: string; storedKind?: string },
): { effectiveEntry: string; source: string; documentKind: DocumentKind } {
  const targetEntry = entryFile || DEFAULT_ENTRY_FILE;
  const source = resolveProjectSource(files, targetEntry);
  return {
    effectiveEntry: targetEntry,
    source,
    documentKind: inferDocumentKind({
      entryFile: targetEntry,
      title: hints?.title,
      latexContent: source,
      storedKind: hints?.storedKind,
    }),
  };
}

export function ensureTexExtension(path: string): string {
  const normalized = normalizeProjectPath(path);
  if (!normalized) return 'untitled.tex';
  return /\.(tex|ltx|cls|sty|bib|bst|txt|md|cfg|def|lco|ldf|png|jpe?g|webp|gif|svg)$/i.test(
    normalized,
  )
    ? normalized
    : `${normalized}.tex`;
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

export function isProjectImageFile(file: Pick<ProjectFile, 'path' | 'content'>): boolean {
  return (
    /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(file.content ?? '') ||
    /\.(png|jpe?g|webp|gif|svg)$/i.test(file.path ?? '')
  );
}

/**
 * Checks whether a project asset path is designated as the template profile avatar (`avatar.jpg`, `avatar.png`, etc.).
 */
export function isAvatarImagePath(filePath: string): boolean {
  const base = normalizeProjectPath(filePath).split('/').pop() ?? '';
  return /^avatar\.(png|jpe?g|webp|gif|svg)$/i.test(base);
}

/**
 * Finds the project's template profile avatar image file (`avatar.jpg` / `avatar.png` / etc.).
 */
export function findAvatarImageFile(files: ProjectFile[]): ProjectFile | undefined {
  const avatars = files.filter(
    (f) => isAvatarImagePath(f.path) && (f.content ?? '').startsWith('data:image/'),
  );
  if (avatars.length === 0) return undefined;
  return (
    avatars.find((f) => /^(?:assets\/)?avatar\.(png|jpe?g|webp)$/i.test(normalizeProjectPath(f.path))) ??
    avatars[0]
  );
}

/**
 * Resolves the effective profile picture URL for photo templates (`avatar.*` file takes precedence unless explicitly overridden by a matching uploaded avatar).
 */
export function resolveAvatarPhotoUrl(files: ProjectFile[], fallbackPhotoUrl = ''): string {
  const avatars = files.filter(
    (f) => isAvatarImagePath(f.path) && (f.content ?? '').startsWith('data:image/'),
  );
  if (fallbackPhotoUrl && avatars.some((a) => a.content === fallbackPhotoUrl)) {
    return fallbackPhotoUrl;
  }
  const primary = findAvatarImageFile(files);
  if (primary) return primary.content;
  return fallbackPhotoUrl || '';
}

/**
 * Builds a lookup table from normalized asset path / basename / stem -> image data URL
 * so `\includegraphics{...}` resolves project images consistently in preview & PDF export.
 */
export function buildProjectImageMap(files: ProjectFile[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const file of files) {
    if (!isProjectImageFile(file) || !file.content.startsWith('data:image/')) continue;
    const norm = normalizeProjectPath(file.path).toLowerCase();
    const withoutExt = norm.replace(/\.[^.]+$/, '');
    const base = norm.split('/').pop() ?? norm;
    const baseNoExt = base.replace(/\.[^.]+$/, '');
    for (const key of [norm, withoutExt, base, baseNoExt]) {
      if (key && !map[key]) {
        map[key] = file.content;
      }
    }
  }
  return map;
}

const EXPLICIT_AVATAR_REF_REGEX =
  /^(?:.*\/)?(?:portrait|avatar|headshot|profile[-_ ]?(?:photo|pic|img|image))(?:\.[^.]+)?$/i;

/**
 * Resolves `\includegraphics{rawPath}` strictly against uploaded project images;
 * only explicit avatar/portrait references fall back to the template avatar.
 */
export function resolveProjectImageAssetUrl(
  rawPath: string,
  imageMap: Record<string, string>,
  fallbackPhotoUrl?: string,
): string | null {
  const cleanRaw = rawPath.trim().replace(/^["']|["']$/g, '');
  const norm = normalizeProjectPath(cleanRaw).toLowerCase();
  if (!norm) return fallbackPhotoUrl || null;
  const noExt = norm.replace(/\.[^.]+$/, '');
  const base = norm.split('/').pop() ?? norm;
  const baseNoExt = base.replace(/\.[^.]+$/, '');
  for (const candidate of [norm, noExt, base, baseNoExt]) {
    if (imageMap[candidate]) return imageMap[candidate];
  }
  if (fallbackPhotoUrl && EXPLICIT_AVATAR_REF_REGEX.test(norm)) {
    return fallbackPhotoUrl;
  }
  return null;
}

/**
 * Rewrites matching `\includegraphics[...]{oldPath}` directives inside LaTeX source when an asset is renamed.
 */
export function updateIncludeGraphicsInLatex(
  content: string,
  oldPath: string,
  newPath: string,
): string {
  const normOld = normalizeProjectPath(oldPath);
  const oldBase = normOld.split('/').pop() ?? normOld;
  const normNew = normalizeProjectPath(newPath);
  return content.replace(
    /(\\includegraphics(?:\[[^\]]*\])?\{)([^}]+)(\})/g,
    (full, prefix: string, rawTarget: string, suffix: string) => {
      const targetNorm = normalizeProjectPath(rawTarget.trim()).toLowerCase();
      if (targetNorm === normOld.toLowerCase() || targetNorm === oldBase.toLowerCase()) {
        return `${prefix}${normNew}${suffix}`;
      }
      return full;
    },
  );
}

function getParentDirectory(filePath: string): string {
  const norm = normalizeProjectPath(filePath);
  const slash = norm.lastIndexOf('/');
  return slash > 0 ? norm.slice(0, slash) : '';
}

function findMatchingProjectFile(
  files: ProjectFile[],
  rawTarget: string,
  fromFilePath?: string,
): ProjectFile | undefined {
  const clean = normalizeProjectPath(rawTarget);
  if (!clean) return undefined;
  const dir = fromFilePath ? getParentDirectory(fromFilePath) : '';
  const candidates: string[] = [];
  if (dir && !clean.startsWith(`${dir}/`)) {
    candidates.push(`${dir}/${clean}`, `${dir}/${clean}.tex`);
  }
  candidates.push(clean, `${clean}.tex`, `${clean}.ltx`);
  for (const c of candidates) {
    const found = files.find(
      (f) => !isProjectImageFile(f) && normalizeProjectPath(f.path).toLowerCase() === c.toLowerCase(),
    );
    if (found) return found;
  }
  return undefined;
}

function unwrapSubfileDocument(content: string): string {
  const docMatch = content.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  return docMatch ? docMatch[1].trim() : content;
}

function extractBalancedBraceBlock(source: string, startBraceIndex: number): number {
  let depth = 0;
  for (let i = startBraceIndex; i < source.length; i += 1) {
    if (source[i] === '\\' && i + 1 < source.length) {
      i += 1;
      continue;
    }
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractStyleMacroDefinitions(styleFiles: ProjectFile[]): string {
  const chunks: string[] = [];
  const defStartRegex =
    /\\(?:newcommand|renewcommand|providecommand|newenvironment|renewenvironment|definecolor|colorlet|DeclareRobustCommand)\*?(?=[{\s\\[])/g;

  for (const styleFile of styleFiles) {
    const src = styleFile.content.replace(/\r\n?/g, '\n');
    let match: RegExpExecArray | null;
    defStartRegex.lastIndex = 0;
    while ((match = defStartRegex.exec(src)) !== null) {
      const cmdStart = match.index;
      // Skip commented lines
      const lineStart = src.lastIndexOf('\n', cmdStart) + 1;
      if (/^\s*%/.test(src.slice(lineStart, cmdStart))) continue;

      let cursor = cmdStart + match[0].length;
      const maxScanEnd = Math.min(src.length, cmdStart + 4000);
      let argsToRead = match[0].includes('environment') ? 3 : match[0].includes('definecolor') ? 3 : 2;
      if (match[0].includes('colorlet')) argsToRead = 2;

      // Consume target command token for `\newcommand\foo` without braces
      while (cursor < maxScanEnd && /\s/.test(src[cursor])) cursor += 1;
      if (cursor < maxScanEnd && src[cursor] === '\\') {
        cursor += 1;
        while (cursor < maxScanEnd && /[a-zA-Z@]/.test(src[cursor])) cursor += 1;
        argsToRead -= 1;
      }

      let bracesRead = 0;
      let valid = true;
      while (bracesRead < argsToRead && cursor < maxScanEnd) {
        while (cursor < maxScanEnd && /[\s]/.test(src[cursor])) cursor += 1;
        if (src[cursor] === '[') {
          const closeBracket = src.indexOf(']', cursor);
          if (closeBracket < 0 || closeBracket > maxScanEnd) {
            valid = false;
            break;
          }
          cursor = closeBracket + 1;
          continue;
        }
        if (src[cursor] === '{') {
          const closeBrace = extractBalancedBraceBlock(src, cursor);
          if (closeBrace < 0) {
            valid = false;
            break;
          }
          cursor = closeBrace + 1;
          bracesRead += 1;
          continue;
        }
        valid = false;
        break;
      }

      if (valid && bracesRead >= argsToRead) {
        chunks.push(src.slice(cmdStart, cursor));
        defStartRegex.lastIndex = cursor;
      }
    }
  }

  return chunks.join('\n');
}

function collectStyleFilesForEntry(files: ProjectFile[], entryContent: string): ProjectFile[] {
  const styleCandidates = files.filter(
    (f) => !isProjectImageFile(f) && /\.(cls|sty|def|cfg|lco)$/i.test(f.path),
  );
  if (styleCandidates.length === 0) return [];

  const referencedNames = new Set<string>();
  const refRegex = /\\(?:documentclass|usepackage|LoadClass|RequirePackage)(?:\[[^\]]*\])?\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = refRegex.exec(entryContent)) !== null) {
    for (const part of m[1].split(',')) {
      const clean = normalizeProjectPath(part).replace(/\.(cls|sty)$/i, '').toLowerCase();
      if (clean) referencedNames.add(clean);
    }
  }

  const matched = styleCandidates.filter((f) => {
    const stem = normalizeProjectPath(f.path)
      .split('/')
      .pop()!
      .replace(/\.(cls|sty|def|cfg|lco)$/i, '')
      .toLowerCase();
    return referencedNames.has(stem) || referencedNames.size === 0;
  });

  return matched.length > 0 ? matched : styleCandidates;
}

/**
 * Recursively resolves modular LaTeX `\input{...}`, `\include{...}`, and `\subfile{...}`
 * directives from entryFile, plus custom macro/color definitions from local `.cls`/`.sty` files.
 */
export function resolveProjectSource(
  files: ProjectFile[],
  entryFile = DEFAULT_ENTRY_FILE,
): string {
  const textFiles = files.filter((f) => !isProjectImageFile(f));
  const root =
    findMatchingProjectFile(textFiles, entryFile) ??
    textFiles[0];
  if (!root) return '';

  const visit = (file: ProjectFile, stack: Set<string>, isSubfile = false): string => {
    const normalizedPath = normalizeProjectPath(file.path).toLowerCase();
    if (stack.has(normalizedPath)) {
      return `% Skipped circular \\input{${file.path}}`;
    }
    const nextStack = new Set(stack);
    nextStack.add(normalizedPath);

    const rawBody = isSubfile ? unwrapSubfileDocument(file.content) : file.content;

    return rawBody
      .split('\n')
      .map((line) => {
        // Ignore full-line comments when expanding file includes
        if (/^\s*%/.test(line)) return line;
        return line.replace(
          /^([ \t]*)\\(input|include|subfile)\{([^}]+)\}|\\(input|include|subfile)\{([^}]+)\}/g,
          (
            full,
            indent: string | undefined,
            cmdLead: string | undefined,
            targetLead: string | undefined,
            cmdInline: string | undefined,
            targetInline: string | undefined,
          ) => {
            const cmd = cmdLead ?? cmdInline ?? 'input';
            const trimmedTarget = (targetLead ?? targetInline ?? '').trim();
            const child = findMatchingProjectFile(textFiles, trimmedTarget, file.path);
            if (!child) return full;
            const resolvedChild = visit(child, nextStack, cmd === 'subfile').trimEnd();
            if (indent) {
              return resolvedChild
                .split('\n')
                .map((childLine) => `${indent}${childLine}`)
                .join('\n');
            }
            return resolvedChild;
          },
        );
      })
      .join('\n');
  };

  let resolved = visit(root, new Set<string>(), false);

  const styleDefs = extractStyleMacroDefinitions(collectStyleFilesForEntry(textFiles, resolved));
  if (styleDefs.trim()) {
    const beginDocIdx = resolved.indexOf('\\begin{document}');
    const injected = `\n% --- Resolved local .cls/.sty macros ---\n${styleDefs}\n`;
    if (beginDocIdx >= 0) {
      resolved = `${resolved.slice(0, beginDocIdx)}${injected}${resolved.slice(beginDocIdx)}`;
    } else {
      resolved = `${injected}${resolved}`;
    }
  }

  return resolved;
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
  const pattern = /\\(?:input|include|subfile)\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(entry.content)) !== null) {
    const resolved = findMatchingProjectFile(files, match[1], entry.path);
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
    if (isProjectImageFile(file)) return;
    const key = normalizeProjectPath(file.path).toLowerCase();
    if (visited.has(key)) return;
    visited.add(key);

    const lines = file.content.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith('%')) continue;

      const inputMatch = line.match(/\\(?:input|include|subfile)\{([^}]+)\}/);
      if (inputMatch) {
        const child = findMatchingProjectFile(files, inputMatch[1], file.path);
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

export function buildBlankCustomResumeLatex(options?: {
  fullName?: string;
  email?: string;
}): string {
  const name = escapeTexInline(options?.fullName?.trim() || 'Your Name');
  const emailRaw = (options?.email?.trim() || 'you@example.com').replace(/\\([&%$#_{}])/g, '$1');
  return [
    '% Custom Froggie LaTeX Resume (Template-Free)',
    '\\documentclass[10pt,a4paper]{article}',
    '\\usepackage[margin=0.6in]{geometry}',
    '\\usepackage{xcolor}',
    '\\usepackage[hidelinks]{hyperref}',
    '\\definecolor{accent}{HTML}{1E3A5F}',
    '\\hypersetup{colorlinks=true,urlcolor=accent}',
    '',
    '\\begin{document}',
    '',
    '\\begin{center}',
    `  {\\LARGE \\textbf{\\textcolor{accent}{${name}}}} \\\\[4pt]`,
    `  \\href{mailto:${emailRaw}}{${escapeTexInline(emailRaw)}} $|$ \\href{https://github.com/username}{GitHub} $|$ \\href{https://linkedin.com/in/username}{LinkedIn}`,
    '\\end{center}',
    '',
    '\\section*{Summary}',
    'Write any custom LaTeX structure here — single or multi-column, tables, links, colors, or page breaks.',
    '',
    '\\section*{Experience}',
    '\\textbf{Role Title} $|$ \\href{https://company.com}{Company Name} \\hfill Jan 2025 -- Present',
    '\\begin{itemize}',
    '  \\item Supports \\textbf{bold}, \\textit{italic}, \\underline{underline}, \\texttt{code}, \\textcolor{accent}{color}, and clickable \\href{https://example.com}{links}.',
    '\\end{itemize}',
    '',
    '\\end{document}',
    '',
  ].join('\n');
}

export function buildBlankCustomCoverLetterLatex(options?: {
  fullName?: string;
  email?: string;
}): string {
  const name = escapeTexInline(options?.fullName?.trim() || 'Your Name');
  const emailRaw = (options?.email?.trim() || 'you@example.com').replace(/\\([&%$#_{}])/g, '$1');
  const todayStr = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return [
    '% Custom Froggie LaTeX Cover Letter (Template-Free)',
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage[margin=0.8in]{geometry}',
    '\\usepackage{xcolor}',
    '\\usepackage{hyperref}',
    '\\definecolor{accent}{HTML}{1E3A5F}',
    '\\hypersetup{colorlinks=true,urlcolor=accent}',
    '',
    '\\begin{document}',
    '',
    '\\begin{flushleft}',
    `  {\\LARGE \\textbf{\\textcolor{accent}{${name}}}} \\\\[3pt]`,
    `  \\href{mailto:${emailRaw}}{${escapeTexInline(emailRaw)}} $|$ \\href{https://yourportfolio.com}{Portfolio}`,
    '\\end{flushleft}',
    '\\hrule',
    '\\medskip',
    '',
    todayStr,
    '',
    '\\textbf{Hiring Manager} \\\\',
    'Company Name',
    '',
    'Dear Hiring Manager,',
    '',
    'Write your custom cover letter freely using any LaTeX elements — clickable links like \\href{https://github.com/username}{GitHub}, \\textbf{bold emphasis}, bullet lists, or custom spacing.',
    '',
    'Sincerely, \\\\[8pt]',
    `\\textbf{${name}}`,
    '',
    '\\end{document}',
    '',
  ].join('\n');
}

/** Clean minimal `main.tex` document starter with zero resume-specific sections or layout limits. */
export function buildBlankMainTexLatex(options?: {
  title?: string;
}): string {
  const rawTitle = options?.title?.trim() || 'Untitled Document';
  const safeTitle = escapeTexInline(rawTitle.replace(/[_]+/g, ' '));
  return [
    `% Froggie AI Smart Studio: ${rawTitle}`,
    '\\documentclass[10pt,a4paper]{article}',
    '\\usepackage[margin=0.8in]{geometry}',
    '\\usepackage{xcolor}',
    '\\usepackage[hidelinks]{hyperref}',
    '\\setlength{\\parindent}{0pt}',
    '',
    '\\begin{document}',
    '',
    `{\\fontsize{17}{21}\\selectfont\\sffamily ${safeTitle}}`,
    '',
    '\\vspace{6pt}',
    'Write any LaTeX document here (article, notes, paper, book, certificate, resume, or letter).',
    '',
    '\\end{document}',
    '',
  ].join('\n');
}

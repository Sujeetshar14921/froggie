import { createBlankResumeDocument } from '../constants/initialResume';
import { registerServerTemplateMetas } from '../constants/templates';
import type { ProjectFile, ResumeDocument, ServerTemplateItem } from '../types/resume';
import { PersistentCacheStore } from '../utils/cacheManager';
import { parseLatexToResumeDocument } from '../utils/latexGenerator';
import {
  buildProjectFilesFromResume,
  canApplyTemplateToEntryFile,
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  getEntryFileBasename,
  inferDocumentKind,
  insertInputIntoMain,
  isProjectImageFile,
  normalizeProjectPath,
  resolveAvatarPhotoUrl,
  resolveDocumentKindFromEntryFile,
  resolveProjectSource,
  RESUME_ENTRY_FILE,
  splitMonolithicLatexIntoProject,
} from '../utils/latexProject';
import { apiFetchJson } from './apiClient';

const SERVER_TEMPLATES_CACHE_KEY = 'published-templates';

const serverTemplatesCache = new PersistentCacheStore<ServerTemplateItem[]>({
  maxEntries: 4,
  ttlMs: 1000 * 60 * 10,
});

export function clearServerTemplatesCache(): void {
  serverTemplatesCache.clear();
}

export async function fetchServerTemplates(forceRefresh = false): Promise<ServerTemplateItem[]> {
  if (!forceRefresh) {
    const cached = serverTemplatesCache.get(SERVER_TEMPLATES_CACHE_KEY);
    if (cached) {
      registerServerTemplateMetas(cached);
      return cached;
    }
  }

  const normalized = await apiFetchJson<ServerTemplateItem[]>('/templates', {
    auth: false,
  });

  if (Array.isArray(normalized)) {
    registerServerTemplateMetas(normalized);
    serverTemplatesCache.set(SERVER_TEMPLATES_CACHE_KEY, normalized);
    return normalized;
  }

  return [];
}

function buildFilesFromServerTemplate(tpl: ServerTemplateItem): {
  entryFile: string;
  folders: string[];
  files: ProjectFile[];
} {
  const entryFile = normalizeProjectPath(tpl.entryFile || DEFAULT_ENTRY_FILE);

  if (Array.isArray(tpl.files) && tpl.files.length > 0) {
    const normalizedFiles = tpl.files.map((f) => ({
      path: normalizeProjectPath(f.path),
      content: f.content ?? '',
    }));
    const folders = Array.isArray(tpl.folders)
      ? tpl.folders.map(normalizeProjectPath)
      : Array.from(
          new Set(
            normalizedFiles
              .map((f) => (f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : ''))
              .filter(Boolean),
          ),
        );
    return { entryFile, folders, files: normalizedFiles };
  }

  if (typeof tpl.texSource === 'string' && tpl.texSource.trim()) {
    return {
      entryFile,
      folders: [],
      files: [{ path: entryFile, content: tpl.texSource.replace(/\r\n?/g, '\n') }],
    };
  }

  const starter = buildProjectFilesFromResume(createBlankResumeDocument());
  return {
    entryFile: DEFAULT_ENTRY_FILE,
    folders: starter.folders,
    files: starter.files,
  };
}

function escapeTexHeaderText(raw: string): string {
  return raw
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function buildUserContactLatex(doc: ResumeDocument, lineBreakSeparated = false): string {
  const { personal, links } = doc.data;
  const parts: string[] = [];

  if (personal.email?.trim()) {
    const e = personal.email.trim();
    parts.push(`\\href{mailto:${e}}{${escapeTexHeaderText(e)}}`);
  }
  if (personal.phone?.trim()) {
    parts.push(escapeTexHeaderText(personal.phone.trim()));
  }
  if (personal.location?.trim()) {
    parts.push(escapeTexHeaderText(personal.location.trim()));
  }
  for (const link of links) {
    if (!link.label?.trim() && !link.url?.trim()) continue;
    const label = escapeTexHeaderText((link.label || link.url).trim());
    const url = link.url?.trim();
    if (url && /^https?:\/\//i.test(url)) {
      parts.push(`\\href{${url}}{${label}}`);
    } else if (url) {
      parts.push(`\\href{https://${url.replace(/^\/+/, '')}}{${label}}`);
    } else {
      parts.push(label);
    }
  }

  if (parts.length === 0) {
    return '\\href{mailto:you@example.com}{you@example.com}';
  }

  return lineBreakSeparated ? parts.join(' \\\\\n') : parts.join(' \\textbar{} ');
}

/**
 * Replaces the template's placeholder personal header block (`Your Name`, placeholder role, contact line)
 * inside `resume.tex` / `cover-letter.tex` with the user's real parsed details while keeping the
 * genuine LaTeX layout, colors, two-column `paracol` structure, and `\FroggieAvatar` intact.
 */
function applyUserHeaderToTemplateEntry(
  templateEntryContent: string,
  userDoc: ResumeDocument,
): string {
  const fullName = escapeTexHeaderText(userDoc.data.personal.fullName?.trim() || 'Your Name');
  const headline = escapeTexHeaderText(userDoc.data.personal.headline?.trim() || '');
  const isTwoColSidebar = /\\begin\{paracol\}/.test(templateEntryContent);
  const contactLatex = buildUserContactLatex(userDoc, isTwoColSidebar);

  const headerStartMarker = '% === FROGGIE_HEADER_START ===';
  const headerEndMarker = '% === FROGGIE_HEADER_END ===';
  const startIdx = templateEntryContent.indexOf(headerStartMarker);
  const endIdx = templateEntryContent.indexOf(headerEndMarker);

  if (startIdx >= 0 && endIdx > startIdx) {
    const before = templateEntryContent.slice(0, startIdx);
    let block = templateEntryContent.slice(startIdx, endIdx);
    const after = templateEntryContent.slice(endIdx);

    block = block.replace(/Your Name/g, fullName);

    // Replace seed headline text if user provided one
    if (headline) {
      block = block.replace(
        /(\{\\small(?:\\color\{[^}]+\})?\s+)([^}\n]+)(\})/,
        `$1${headline}$3`,
      );
    }

    // Replace the placeholder contact line(s) right before FROGGIE_HEADER_END
    block = block.replace(
      /\\href\{mailto:you@example\.com\}\{you@example\.com\}[\s\S]*?(?=\n?$)/,
      contactLatex,
    );

    return `${before}${block}${after}`;
  }

  return templateEntryContent.replace(/Your Name/g, fullName);
}

function hasEditedUserContent(doc: ResumeDocument): boolean {
  if (doc.data.personal.photoUrl?.trim()) return true;
  if (doc.data.personal.phone?.trim() || doc.data.personal.location?.trim()) return true;
  const headline = doc.data.personal.headline.trim();
  if (headline && headline !== 'Role / Professional Title') return true;
  const summary = doc.data.summary.trim();
  if (
    summary &&
    summary !==
      'Summarize your domain expertise, engineering focus, and measurable achievements in 2 concise lines.'
  ) {
    return true;
  }
  if (
    doc.data.education.some(
      (e) => e.school.trim() && e.school.trim() !== 'University / Institute',
    )
  ) {
    return true;
  }
  if (doc.data.experience.some((e) => e.company.trim() && e.company.trim() !== 'Company Name')) {
    return true;
  }
  if (doc.data.projects.some((p) => p.name.trim() && p.name.trim() !== 'Project Name')) {
    return true;
  }
  if (
    doc.data.skills.languages.trim() ||
    doc.data.skills.frameworks.trim() ||
    doc.data.skills.tools.trim()
  ) {
    return true;
  }
  if (
    doc.data.links.length > 0 ||
    doc.data.certifications.length > 0 ||
    doc.data.achievements.length > 0 ||
    doc.data.custom.length > 0
  ) {
    return true;
  }
  return false;
}

function hasNonStarterProjectFiles(doc: ResumeDocument): boolean {
  const files = doc.files ?? [];
  if (files.length === 0) return false;
  const nonEmpty = files.filter((f) => (f.content ?? '').trim().length > 0);
  if (nonEmpty.length === 0) return false;

  if (doc.template === 'custom-latex' || doc.template === 'custom-cover-letter') {
    return true;
  }

  const combined = nonEmpty.map((f) => f.content ?? '').join('\n');
  const isUntouchedBlankStarter =
    combined.includes('University / Institute') &&
    combined.includes('Job Title / Role') &&
    combined.includes('Project Name');

  return !isUntouchedBlankStarter;
}

function ensureUserContentSectionFiles(
  baseDoc: ResumeDocument,
  baseEntry: string,
): { files: ProjectFile[]; folders: string[]; parsedDoc: ResumeDocument } {
  const rawFiles =
    baseDoc.files && baseDoc.files.length > 0
      ? baseDoc.files
      : buildProjectFilesFromResume(baseDoc).files;
  const resolvedSource = resolveProjectSource(rawFiles, baseEntry);
  const parsedDoc = parseLatexToResumeDocument(resolvedSource, baseDoc);

  const nonEntryTexFiles = rawFiles.filter(
    (f) =>
      !isProjectImageFile(f) &&
      normalizeProjectPath(f.path).toLowerCase() !== normalizeProjectPath(baseEntry).toLowerCase(),
  );

  if (nonEntryTexFiles.length > 0) {
    return {
      files: rawFiles.map((f) => ({ path: normalizeProjectPath(f.path), content: f.content })),
      folders: baseDoc.folders ?? ['sections'],
      parsedDoc,
    };
  }

  // If user uploaded or pasted a monolithic single-file .tex, split sections out cleanly so template swap preserves all body sections
  const entryContent =
    rawFiles.find(
      (f) => normalizeProjectPath(f.path).toLowerCase() === normalizeProjectPath(baseEntry).toLowerCase(),
    )?.content ?? resolvedSource;
  const split = splitMonolithicLatexIntoProject(entryContent, baseEntry);
  if (split.files.some((f) => normalizeProjectPath(f.path) !== normalizeProjectPath(baseEntry))) {
    return {
      files: [
        ...split.files,
        ...rawFiles.filter((f) => isProjectImageFile(f)),
      ],
      folders: split.folders,
      parsedDoc,
    };
  }

  // Fallback for cover letters / single-section documents: build section files from parsed structured data
  const rebuilt = buildProjectFilesFromResume({ ...parsedDoc, entryFile: baseEntry });
  return {
    files: [
      ...rebuilt.files,
      ...rawFiles.filter((f) => isProjectImageFile(f)),
    ],
    folders: rebuilt.folders,
    parsedDoc,
  };
}

export function applyServerTemplateToDocument(
  baseDoc: ResumeDocument,
  tpl: ServerTemplateItem,
  newId?: string,
  newTitle?: string,
  options?: { preserveExistingContent?: boolean; enforceSameKind?: boolean },
): ResumeDocument {
  registerServerTemplateMetas([tpl]);

  const tplEntry = normalizeProjectPath(tpl.entryFile || DEFAULT_ENTRY_FILE);
  const baseEntry = normalizeProjectPath(baseDoc.entryFile || DEFAULT_ENTRY_FILE);
  const tplKind = resolveDocumentKindFromEntryFile(tplEntry);
  const baseLatexSample = (baseDoc.files ?? []).map((f) => f.content ?? '').join('\n');
  const baseKind = inferDocumentKind({
    entryFile: baseEntry,
    title: baseDoc.title,
    latexContent: baseLatexSample,
    storedKind: baseDoc.documentKind,
  });
  const enforceSameKind = options?.enforceSameKind ?? !newId;
  const baseEntryName = getEntryFileBasename(baseEntry);
  if (enforceSameKind && !canApplyTemplateToEntryFile(baseEntry, tplKind)) {
    if (tplKind === 'cover-letter') {
      throw new Error(
        `Cover Letter template apply karne ke liye main file ka naam "${COVER_LETTER_ENTRY_FILE}" hona mandatory hai (abhi "${baseEntryName}" hai).`,
      );
    }
    throw new Error(
      `Resume template apply karne ke liye main file ka naam "${RESUME_ENTRY_FILE}" hona mandatory hai (abhi "${baseEntryName}" hai).`,
    );
  }
  const isStrictKindMismatch =
    (baseKind === 'resume' || baseKind === 'cover-letter') && baseKind !== tplKind;

  if (enforceSameKind && isStrictKindMismatch) {
    if (baseKind === 'resume') {
      throw new Error('Resume project par sirf Resume template apply ho sakta hai.');
    }
    throw new Error('Cover Letter project par sirf Cover Letter template apply ho sakta hai.');
  }

  const finalKind =
    baseKind === 'resume' || baseKind === 'cover-letter' ? baseKind : tplKind;
  const shouldPreserve = options?.preserveExistingContent ?? !newId;
  const hasExistingContent =
    hasNonStarterProjectFiles(baseDoc) || hasEditedUserContent(baseDoc);

  const tplBundle = buildFilesFromServerTemplate({ ...tpl, entryFile: tplEntry });

  if (shouldPreserve && hasExistingContent) {
    const {
      files: userProjectFiles,
      folders: userFolders,
      parsedDoc,
    } = ensureUserContentSectionFiles(baseDoc, baseEntry);

    const userImageFiles = userProjectFiles.filter((f) => isProjectImageFile(f));
    const userSectionTexFiles = userProjectFiles.filter(
      (f) =>
        !isProjectImageFile(f) &&
        normalizeProjectPath(f.path).toLowerCase() !== normalizeProjectPath(baseEntry).toLowerCase() &&
        !/\.(cls|sty|def|cfg|lco)$/i.test(f.path),
    );

    const tplEntryRaw =
      tplBundle.files.find(
        (f) => normalizeProjectPath(f.path).toLowerCase() === tplEntry.toLowerCase(),
      )?.content ??
      tpl.texSource ??
      '';
    const tplStyleFiles = tplBundle.files.filter((f) =>
      /\.(cls|sty|def|cfg|lco)$/i.test(f.path),
    );

    // Build personalized entry `.tex` adopting the chosen template's real LaTeX preamble/columns/colors
    let personalizedEntry = applyUserHeaderToTemplateEntry(tplEntryRaw, parsedDoc);

    // Map user's section files against template \input{...} directives cleanly
    const finalTexFiles: ProjectFile[] = [];
    const seenPaths = new Set<string>([baseEntry.toLowerCase()]);

    for (const sf of userSectionTexFiles) {
      const cleanPath = normalizeProjectPath(sf.path);
      if (seenPaths.has(cleanPath.toLowerCase())) continue;
      seenPaths.add(cleanPath.toLowerCase());
      finalTexFiles.push({ path: cleanPath, content: sf.content });
    }

    // Add any missing sections required by template (like publications/certifications) only if user has none
    const tplExtraInputs: string[] = [];
    const inputRegex = /\\(?:input|include)\{([^}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = inputRegex.exec(personalizedEntry)) !== null) {
      const target = normalizeProjectPath(match[1]);
      const withExt = target.endsWith('.tex') ? target : `${target}.tex`;
      if (!seenPaths.has(withExt.toLowerCase())) {
        tplExtraInputs.push(withExt);
      }
    }

    // Drop broken template \input{...} lines when user doesn't have that optional section file
    for (const missingPath of tplExtraInputs) {
      const bare = missingPath.replace(/\.tex$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      personalizedEntry = personalizedEntry.replace(
        new RegExp(`^\\s*\\\\(?:input|include)\\{${bare}(?:\\.tex)?\\}\\s*\\n?`, 'gm'),
        '',
      );
    }

    // Append user's own sections that weren't referenced yet inside the template entry
    for (const sf of finalTexFiles) {
      if (!/\.tex$/i.test(sf.path)) continue;
      const bare = sf.path.replace(/\.tex$/i, '');
      const hasRef = new RegExp(`\\\\(?:input|include)\\{${bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\.tex)?\\}`).test(
        personalizedEntry,
      );
      if (!hasRef) {
        if (personalizedEntry.includes('\\end{paracol}')) {
          personalizedEntry = personalizedEntry.replace(
            '\\end{paracol}',
            `\\input{${bare}}\n\\end{paracol}`,
          );
        } else {
          personalizedEntry = insertInputIntoMain(personalizedEntry, sf.path);
        }
      }
    }

    const updatedFiles: ProjectFile[] = [
      { path: baseEntry, content: personalizedEntry },
      ...finalTexFiles,
      ...tplStyleFiles.filter((f) => !seenPaths.has(normalizeProjectPath(f.path).toLowerCase())),
      ...userImageFiles,
    ];

    const folderSet = new Set<string>([...userFolders, ...tplBundle.folders, 'sections']);
    for (const img of userImageFiles) {
      const slash = img.path.lastIndexOf('/');
      if (slash > 0) folderSet.add(img.path.slice(0, slash));
    }

    return {
      ...parsedDoc,
      id: baseDoc.id,
      title: newTitle?.trim() || baseDoc.title,
      documentKind: finalKind,
      template: tpl.id,
      entryFile: baseEntry,
      folders: Array.from(folderSet),
      files: updatedFiles,
      updatedAt: new Date().toISOString(),
    };
  }

  const { entryFile, folders, files } = tplBundle;
  const preservedImages = (baseDoc.files ?? []).filter(
    (f) =>
      isProjectImageFile(f) &&
      !files.some(
        (tf) =>
          normalizeProjectPath(tf.path).toLowerCase() ===
          normalizeProjectPath(f.path).toLowerCase(),
      ),
  );
  const mergedFiles = [...files, ...preservedImages];
  const mergedFolders = new Set<string>(folders.length > 0 ? folders : ['sections']);
  for (const img of preservedImages) {
    const clean = normalizeProjectPath(img.path);
    const slash = clean.lastIndexOf('/');
    if (slash > 0) mergedFolders.add(clean.slice(0, slash));
  }
  const compiled = resolveProjectSource(mergedFiles, entryFile);
  const effectivePhotoUrl = resolveAvatarPhotoUrl(mergedFiles, baseDoc.data.personal.photoUrl);

  const seedDoc: ResumeDocument = {
    ...structuredClone(baseDoc),
    id: newId ?? baseDoc.id,
    title: newTitle?.trim() || baseDoc.title,
    documentKind: resolveDocumentKindFromEntryFile(entryFile),
    template: tpl.id,
    entryFile,
    folders: Array.from(mergedFolders),
    files: mergedFiles,
    data: {
      ...baseDoc.data,
      personal: {
        ...baseDoc.data.personal,
        photoUrl: effectivePhotoUrl,
      },
    },
    updatedAt: new Date().toISOString(),
  };

  if (tplKind !== 'resume') {
    return seedDoc;
  }

  const parsed = parseLatexToResumeDocument(compiled, seedDoc);
  return {
    ...parsed,
    id: seedDoc.id,
    title: seedDoc.title,
    documentKind: resolveDocumentKindFromEntryFile(entryFile),
    template: tpl.id,
    entryFile,
    folders: seedDoc.folders,
    files: mergedFiles,
    data: {
      ...parsed.data,
      personal: {
        ...parsed.data.personal,
        photoUrl: effectivePhotoUrl || parsed.data.personal.photoUrl,
      },
    },
    updatedAt: seedDoc.updatedAt,
  };
}

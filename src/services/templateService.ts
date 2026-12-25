import { createBlankResumeDocument } from '../constants/initialResume';
import { registerServerTemplateMetas } from '../constants/templates';
import type { ProjectFile, ResumeDocument, ServerTemplateItem } from '../types/resume';
import { PersistentCacheStore } from '../utils/cacheManager';
import { parseLatexToResumeDocument } from '../utils/latexGenerator';
import {
  buildProjectFilesFromResume,
  DEFAULT_ENTRY_FILE,
  normalizeProjectPath,
  resolveDocumentKindFromEntryFile,
  resolveProjectSource,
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
  const baseKind = resolveDocumentKindFromEntryFile(baseEntry);
  const enforceSameKind = options?.enforceSameKind ?? !newId;

  if (enforceSameKind && baseKind !== tplKind) {
    if (baseKind === 'resume') {
      throw new Error(
        'Resume project (resume.tex) par sirf Resume template apply ho sakta hai.',
      );
    }
    if (baseKind === 'cover-letter') {
      throw new Error(
        'Cover Letter project (cover-letter.tex) par sirf Cover Letter template apply ho sakta hai.',
      );
    }
    throw new Error(
      `${baseEntry} project par sirf matching type ka template apply ho sakta hai.`,
    );
  }

  const shouldPreserve = options?.preserveExistingContent ?? !newId;
  const hasExistingContent =
    baseKind !== 'resume'
      ? Boolean(baseDoc.files && baseDoc.files.some((f) => f.content.trim().length > 0))
      : hasEditedUserContent(baseDoc);

  if (shouldPreserve && hasExistingContent) {
    const existingFiles =
      baseDoc.files && baseDoc.files.length > 0
        ? baseDoc.files
        : buildProjectFilesFromResume({ ...baseDoc, template: tpl.id }).files;
    const entryPath = baseEntry;
    const updatedFiles = existingFiles.map((f) => {
      if (normalizeProjectPath(f.path) !== entryPath) return f;
      if (/^% Template:.*$/m.test(f.content)) {
        return {
          ...f,
          content: f.content.replace(/^% Template:.*$/m, `% Template: ${tpl.name}`),
        };
      }
      return {
        ...f,
        content: `% Template: ${tpl.name}\n${f.content}`,
      };
    });

    return {
      ...structuredClone(baseDoc),
      title: newTitle?.trim() || baseDoc.title,
      documentKind: baseKind,
      template: tpl.id,
      entryFile: entryPath,
      folders: baseDoc.folders && baseDoc.folders.length > 0 ? baseDoc.folders : ['sections'],
      files: updatedFiles,
      updatedAt: new Date().toISOString(),
    };
  }

  const { entryFile, folders, files } = buildFilesFromServerTemplate({
    ...tpl,
    entryFile: tplEntry,
  });
  const compiled = resolveProjectSource(files, entryFile);

  const seedDoc: ResumeDocument = {
    ...structuredClone(baseDoc),
    id: newId ?? baseDoc.id,
    title: newTitle?.trim() || baseDoc.title,
    documentKind: resolveDocumentKindFromEntryFile(entryFile),
    template: tpl.id,
    entryFile,
    folders: folders.length > 0 ? folders : ['sections'],
    files,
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
    files,
    data: {
      ...parsed.data,
      personal: {
        ...parsed.data.personal,
        photoUrl: baseDoc.data.personal.photoUrl || parsed.data.personal.photoUrl,
      },
    },
    updatedAt: seedDoc.updatedAt,
  };
}

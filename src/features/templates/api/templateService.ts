import { createBlankResumeDocument } from '@/features/studio/constants/initialResume';
import { registerServerTemplateMetas } from '@/features/templates/constants/templates';
import type { ProjectFile, ResumeDocument, ServerTemplateItem } from '@/features/studio/types/resume';
import { PersistentCacheStore } from '@/shared/utils/cacheManager';
import { parseLatexToResumeDocument } from '@/features/studio/utils/latexGenerator';
import {
  buildProjectFilesFromResume,
  DEFAULT_ENTRY_FILE,
  normalizeProjectPath,
  resolveAvatarPhotoUrl,
  resolveDocumentKindFromEntryFile,
  resolveProjectSource,
} from '@/features/studio/utils/latexProject';
import { apiFetchJson } from '@/shared/api/apiClient';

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

  const normalized = await apiFetchJson<ServerTemplateItem[]>('/templates');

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

/**
 * Builds a brand-new Resume or Cover Letter document initialized from a chosen template
 * selected on the Templates Gallery page.
 */
export function createDocumentFromServerTemplate(
  tpl: ServerTemplateItem,
  options?: {
    id?: string;
    title?: string;
    fullName?: string;
    email?: string;
  },
): ResumeDocument {
  registerServerTemplateMetas([tpl]);

  const tplEntry = normalizeProjectPath(tpl.entryFile || DEFAULT_ENTRY_FILE);
  const tplKind = resolveDocumentKindFromEntryFile(tplEntry);
  const { entryFile, folders, files } = buildFilesFromServerTemplate({
    ...tpl,
    entryFile: tplEntry,
  });

  const cleanTitle =
    options?.title?.trim() ||
    `${tpl.name.replace(/\s+/g, '_')}_${tplKind === 'cover-letter' ? 'Cover_Letter' : 'Resume'}`;

  const starter = createBlankResumeDocument({
    id: options?.id,
    title: cleanTitle,
    template: tpl.id,
    entryFile,
    fullName: options?.fullName,
    email: options?.email,
  });

  const compiled = resolveProjectSource(files, entryFile);
  const effectivePhotoUrl = resolveAvatarPhotoUrl(files, starter.data.personal.photoUrl);

  const seedDoc: ResumeDocument = {
    ...starter,
    id: options?.id ?? starter.id,
    title: cleanTitle,
    documentKind: tplKind,
    template: tpl.id,
    entryFile,
    folders: folders.length > 0 ? folders : ['sections'],
    files,
    data: {
      ...starter.data,
      personal: {
        ...starter.data.personal,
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
    documentKind: tplKind,
    template: tpl.id,
    entryFile,
    folders: seedDoc.folders,
    files,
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

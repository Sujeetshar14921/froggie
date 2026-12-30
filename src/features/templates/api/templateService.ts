import { createBlankResumeDocument } from '@/features/studio/constants/initialResume';
import {
  registerServerTemplateMetas,
  resolveTemplateDocumentKind,
} from '@/features/templates/constants/templates';
import type { ProjectFile, ResumeDocument, ServerTemplateItem } from '@/features/studio/types/resume';
import { dedupeRequest } from '@/shared/utils/cacheManager';
import { parseLatexToResumeDocument } from '@/features/studio/utils/latexGenerator';
import {
  buildBlankMainTexLatex,
  DEFAULT_ENTRY_FILE,
  deriveFoldersFromFiles,
  getDocumentKindLabel,
  normalizeProjectPath,
  resolveAvatarPhotoUrl,
  resolveProjectSource,
} from '@/features/studio/utils/latexProject';
import { apiFetchJson } from '@/shared/api/apiClient';

export function clearServerTemplatesCache(): void {
  // Server template list is fetched live from backend/database on mount, focus, or manual refresh.
}

export async function fetchServerTemplates(forceRefresh = false): Promise<ServerTemplateItem[]> {
  const fetchLive = async () => {
    const normalized = await apiFetchJson<ServerTemplateItem[]>('/api/templates', {
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (Array.isArray(normalized)) {
      registerServerTemplateMetas(normalized);
      return normalized;
    }
    return [];
  };

  if (forceRefresh) {
    return fetchLive();
  }

  return dedupeRequest('server-templates-list', fetchLive);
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

  return {
    entryFile: DEFAULT_ENTRY_FILE,
    folders: [],
    files: [
      {
        path: DEFAULT_ENTRY_FILE,
        content: buildBlankMainTexLatex({ title: tpl.name }),
      },
    ],
  };
}

/**
 * Builds a brand-new multi-file LaTeX project initialized from any chosen template
 * while keeping `main.tex` as entry and preserving the template's exact folder/file layout.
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
  const tplKind = resolveTemplateDocumentKind(tpl);
  const { entryFile, folders, files } = buildFilesFromServerTemplate({
    ...tpl,
    entryFile: tplEntry,
  });

  const kindSuffix = getDocumentKindLabel(tplKind).replace(/\s+/g, '_');
  const cleanTitle =
    options?.title?.trim() ||
    `${tpl.name.replace(/\s+/g, '_')}_${kindSuffix}`;

  const starter = createBlankResumeDocument({
    id: options?.id,
    title: cleanTitle,
    template: tpl.id,
    documentKind: tplKind,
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
    folders: folders.length > 0 ? folders : deriveFoldersFromFiles(files),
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

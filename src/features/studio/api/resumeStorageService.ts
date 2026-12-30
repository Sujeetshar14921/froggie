import { createBlankResumeDocument, DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { resolveTemplateDocumentKind } from '@/features/templates/constants/templates';
import type { AuthUser } from '@/features/auth/types';
import type {
  DocumentKind,
  LatexCompileResult,
  ProjectFile,
  ResumeDocument,
  ServerTemplateItem,
  TemplateId,
} from '@/features/studio/types/resume';
import { dedupeRequest, fnv1aHash, PersistentCacheStore } from '@/shared/utils/cacheManager';
import { parseLatexToResumeDocument } from '@/features/studio/utils/latexGenerator';
import {
  buildBlankMainTexLatex,
  buildProjectFilesFromResume,
  DEFAULT_ENTRY_FILE,
  deriveFoldersFromFiles,
  getDocumentKindLabel,
  resolveDocumentKindFromEntryFile,
  resolveProjectSource,
} from '@/features/studio/utils/latexProject';
import { parseLatexZipFile } from '@/features/studio/utils/latexZipParser';
import { ApiHttpError, apiFetchJson, apiUploadFormData, readStoredAuthBundle } from '@/shared/api/apiClient';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';
import {
  clearServerTemplatesCache,
  createDocumentFromServerTemplate,
} from '@/features/templates/api/templateService';

const GUEST_DRAFT_STORAGE_KEY = STORAGE_KEYS.guestDraft;

const resumeDocMemoryCache = new Map<string, ResumeDocument>();
let cachedResumeList: ResumeDocument[] | null = null;
let cachedScopeUserId: string | null = null;

const latexCompileCache = new PersistentCacheStore<LatexCompileResult>({
  maxEntries: 30,
  ttlMs: 1000 * 60 * 30,
});

function ensureUserCacheScope(): string | null {
  const currentUserId = readStoredAuthBundle()?.user.id ?? null;
  if (cachedScopeUserId !== currentUserId) {
    clearResumeMemoryCaches();
    cachedScopeUserId = currentUserId;
  }
  return currentUserId;
}

export function clearResumeMemoryCaches(): void {
  resumeDocMemoryCache.clear();
  cachedResumeList = null;
  clearServerTemplatesCache();
}

function buildProfileSeed(user?: AuthUser) {
  if (!user) return {};
  const links: Array<{ label: string; url: string }> = [];
  if (user.profile?.linkedinUrl) links.push({ label: 'LinkedIn', url: user.profile.linkedinUrl });
  if (user.profile?.githubUrl) links.push({ label: 'GitHub', url: user.profile.githubUrl });
  if (user.profile?.websiteUrl) links.push({ label: 'Portfolio', url: user.profile.websiteUrl });

  return {
    fullName: user.name,
    email: user.email,
    headline: user.profile?.headline,
    phone: user.profile?.phone,
    location: user.profile?.location,
    summary: user.profile?.bio,
    links,
  };
}

function hydrateProjectFiles(doc: ResumeDocument): ResumeDocument {
  const entryFile = doc.entryFile || DEFAULT_ENTRY_FILE;
  const derivedKind = doc.documentKind || resolveDocumentKindFromEntryFile(entryFile);
  if (Array.isArray(doc.files) && doc.files.length > 0) {
    return {
      ...doc,
      documentKind: derivedKind,
      entryFile,
      folders: Array.isArray(doc.folders) ? doc.folders : deriveFoldersFromFiles(doc.files),
    };
  }
  if (doc.template === 'blank' || derivedKind === 'document') {
    return {
      ...doc,
      documentKind: derivedKind,
      entryFile,
      folders: Array.isArray(doc.folders) ? doc.folders : [],
      files: [{ path: entryFile, content: buildBlankMainTexLatex({ title: doc.title }) }],
    };
  }
  const built = buildProjectFilesFromResume({ ...doc, entryFile });
  return {
    ...doc,
    documentKind: derivedKind,
    entryFile,
    folders: doc.folders ?? built.folders,
    files: built.files,
  };
}

function readGuestDraftSync(resumeId: string): ResumeDocument {
  const memHit = resumeDocMemoryCache.get(resumeId);
  if (memHit) return memHit;

  if (resumeId === DEFAULT_RESUME_ID) {
    try {
      const raw = sessionStorage.getItem(GUEST_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = hydrateProjectFiles(JSON.parse(raw) as ResumeDocument);
        resumeDocMemoryCache.set(parsed.id, parsed);
        return parsed;
      }
    } catch {
      // Ignore storage parse issues
    }
  }

  const starter = createBlankResumeDocument({ id: resumeId || DEFAULT_RESUME_ID });
  resumeDocMemoryCache.set(starter.id, starter);
  return starter;
}

export function readCachedResumeSync(resumeId: string): ResumeDocument {
  ensureUserCacheScope();
  const memHit = resumeDocMemoryCache.get(resumeId);
  if (memHit) return memHit;
  const userId = readStoredAuthBundle()?.user.id;
  if (!userId) {
    return readGuestDraftSync(resumeId);
  }
  const user = readStoredAuthBundle()?.user;
  return createBlankResumeDocument({
    id: resumeId || DEFAULT_RESUME_ID,
    ...buildProfileSeed(user),
  });
}

export function listSavedResumesSync(): ResumeDocument[] {
  ensureUserCacheScope();
  if (cachedResumeList) return cachedResumeList;
  return Array.from(resumeDocMemoryCache.values());
}

export async function fetchAllResumes(): Promise<ResumeDocument[]> {
  const userId = ensureUserCacheScope();
  if (!userId) {
    cachedResumeList = [];
    return [];
  }

  return dedupeRequest(`resumes:list:${userId}`, async () => {
    const docs = await apiFetchJson<ResumeDocument[]>('/api/resumes');
    const hydrated = docs.map(hydrateProjectFiles);
    resumeDocMemoryCache.clear();
    for (const d of hydrated) {
      resumeDocMemoryCache.set(d.id, d);
    }
    cachedResumeList = hydrated;
    return hydrated;
  });
}

export async function fetchResumeFromCache(resumeId: string): Promise<ResumeDocument> {
  const userId = ensureUserCacheScope();
  if (!userId) {
    return readGuestDraftSync(resumeId);
  }

  const bundle = readStoredAuthBundle();
  if (resumeId === DEFAULT_RESUME_ID) {
    const all = await fetchAllResumes();
    if (all.length > 0) {
      return all[0];
    }
    const starter = createBlankResumeDocument({
      id: DEFAULT_RESUME_ID,
      ...buildProfileSeed(bundle?.user),
    });
    resumeDocMemoryCache.set(starter.id, starter);
    return starter;
  }

  const memHit = resumeDocMemoryCache.get(resumeId);
  if (memHit) {
    return memHit;
  }

  return dedupeRequest(`resumes:get:${userId}:${resumeId}`, async () => {
    const doc = await apiFetchJson<ResumeDocument>(`/api/resumes/${encodeURIComponent(resumeId)}`);
    const hydrated = hydrateProjectFiles(doc);
    resumeDocMemoryCache.set(hydrated.id, hydrated);
    return hydrated;
  });
}

export async function persistResumeToCache(doc: ResumeDocument): Promise<ResumeDocument> {
  const userId = ensureUserCacheScope();
  const normalizedDoc = hydrateProjectFiles({
    ...doc,
    updatedAt: new Date().toISOString(),
  });

  if (!userId) {
    resumeDocMemoryCache.set(normalizedDoc.id, normalizedDoc);
    if (normalizedDoc.id === DEFAULT_RESUME_ID) {
      try {
        sessionStorage.setItem(GUEST_DRAFT_STORAGE_KEY, JSON.stringify(normalizedDoc));
      } catch {
        // Ignore session storage errors
      }
    }
    return normalizedDoc;
  }

  let saved: ResumeDocument;
  try {
    saved = await apiFetchJson<ResumeDocument>(
      `/api/resumes/${encodeURIComponent(normalizedDoc.id)}`,
      {
        method: 'PATCH',
        body: {
          title: normalizedDoc.title,
          documentKind: normalizedDoc.documentKind,
          linkedResumeId: normalizedDoc.linkedResumeId,
          parentResumeId: normalizedDoc.parentResumeId,
          tailoredForRole: normalizedDoc.tailoredForRole,
          template: normalizedDoc.template,
          entryFile: normalizedDoc.entryFile,
          folders: normalizedDoc.folders,
          files: normalizedDoc.files,
          sectionOrder: normalizedDoc.sectionOrder,
          sectionLabels: normalizedDoc.sectionLabels,
          data: normalizedDoc.data,
        },
      },
    );
  } catch (err) {
    if (err instanceof ApiHttpError && err.status === 404) {
      saved = await apiFetchJson<ResumeDocument>('/api/resumes', {
        method: 'POST',
        body: {
          id: normalizedDoc.id,
          title: normalizedDoc.title,
          documentKind: normalizedDoc.documentKind ?? 'document',
          linkedResumeId: normalizedDoc.linkedResumeId,
          parentResumeId: normalizedDoc.parentResumeId,
          tailoredForRole: normalizedDoc.tailoredForRole,
          template: normalizedDoc.template,
          entryFile: normalizedDoc.entryFile ?? DEFAULT_ENTRY_FILE,
          folders: normalizedDoc.folders ?? [],
          files: normalizedDoc.files ?? [],
          sectionOrder: normalizedDoc.sectionOrder,
          sectionLabels: normalizedDoc.sectionLabels,
          data: normalizedDoc.data,
        },
      });
    } else {
      throw err;
    }
  }

  const hydrated = hydrateProjectFiles(saved);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  if (cachedResumeList) {
    const idx = cachedResumeList.findIndex((item) => item.id === hydrated.id);
    if (idx >= 0) {
      cachedResumeList = [
        hydrated,
        ...cachedResumeList.filter((item) => item.id !== hydrated.id),
      ];
    } else {
      cachedResumeList = [hydrated, ...cachedResumeList];
    }
  }
  return hydrated;
}

export async function createResumeInCache(params: {
  title: string;
  template?: TemplateId;
  documentKind?: DocumentKind;
}): Promise<ResumeDocument> {
  ensureUserCacheScope();
  const bundle = readStoredAuthBundle();
  const cleanTitle = params.title.trim() || `Document_${new Date().toISOString().slice(0, 10)}`;
  const starter = createBlankResumeDocument({
    title: cleanTitle,
    template: params.template || 'blank',
    documentKind: params.documentKind || 'document',
    ...buildProfileSeed(bundle?.user),
  });

  const created = await apiFetchJson<ResumeDocument>('/api/resumes', {
    method: 'POST',
    body: {
      title: starter.title,
      documentKind: starter.documentKind || 'document',
      template: starter.template,
      entryFile: starter.entryFile,
      folders: starter.folders,
      files: starter.files,
      sectionOrder: starter.sectionOrder,
      sectionLabels: starter.sectionLabels,
      data: starter.data,
    },
  });

  const hydrated = hydrateProjectFiles(created);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  cachedResumeList = cachedResumeList ? [hydrated, ...cachedResumeList] : [hydrated];
  return hydrated;
}

export async function createCoverLetterDocInCache(params: {
  title: string;
  latexSource: string;
  linkedResumeId?: string;
  template?: TemplateId;
}): Promise<ResumeDocument> {
  ensureUserCacheScope();
  const linked = params.linkedResumeId ? resumeDocMemoryCache.get(params.linkedResumeId) : undefined;
  const bundle = readStoredAuthBundle();
  const cleanTitle = params.title.trim() || `Cover_Letter_${new Date().toISOString().slice(0, 10)}`;
  const baseBlank = createBlankResumeDocument({
    title: cleanTitle,
    template: params.template || linked?.template || 'blank',
    documentKind: 'cover-letter',
    fullName: linked?.data.personal.fullName || bundle?.user.name,
    email: linked?.data.personal.email || bundle?.user.email,
  });

  const coverData = linked ? structuredClone(linked.data) : baseBlank.data;

  const created = await apiFetchJson<ResumeDocument>('/api/resumes', {
    method: 'POST',
    body: {
      title: cleanTitle,
      documentKind: 'cover-letter',
      linkedResumeId: params.linkedResumeId,
      template: params.template || linked?.template || 'custom-cover-letter',
      entryFile: DEFAULT_ENTRY_FILE,
      folders: [],
      files: [
        {
          path: DEFAULT_ENTRY_FILE,
          content: params.latexSource.replace(/\r\n?/g, '\n'),
        },
      ],
      sectionOrder: linked?.sectionOrder ?? baseBlank.sectionOrder,
      sectionLabels: linked?.sectionLabels ?? {},
      data: coverData,
    },
  });

  const hydrated = hydrateProjectFiles(created);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  cachedResumeList = cachedResumeList ? [hydrated, ...cachedResumeList] : [hydrated];
  return hydrated;
}

export async function createCustomResumeDocInCache(doc: ResumeDocument): Promise<ResumeDocument> {
  ensureUserCacheScope();
  const prepared = hydrateProjectFiles(doc);
  const entryFile = prepared.entryFile || DEFAULT_ENTRY_FILE;
  const created = await apiFetchJson<ResumeDocument>('/api/resumes', {
    method: 'POST',
    body: {
      id: prepared.id,
      title: prepared.title,
      documentKind: prepared.documentKind || resolveDocumentKindFromEntryFile(entryFile),
      linkedResumeId: prepared.linkedResumeId,
      parentResumeId: prepared.parentResumeId,
      tailoredForRole: prepared.tailoredForRole,
      template: prepared.template,
      entryFile,
      folders: prepared.folders ?? [],
      files: prepared.files ?? [],
      sectionOrder: prepared.sectionOrder,
      sectionLabels: prepared.sectionLabels,
      data: prepared.data,
    },
  });

  const hydrated = hydrateProjectFiles(created);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  cachedResumeList = cachedResumeList
    ? [hydrated, ...cachedResumeList.filter((d) => d.id !== hydrated.id)]
    : [hydrated];
  return hydrated;
}

export async function createResumeFromServerTemplateInCache(params: {
  template: ServerTemplateItem;
  title?: string;
}): Promise<ResumeDocument> {
  ensureUserCacheScope();
  const bundle = readStoredAuthBundle();
  const tplEntry = params.template.entryFile || DEFAULT_ENTRY_FILE;
  const tplKind = resolveTemplateDocumentKind(params.template);
  const kindSuffix = getDocumentKindLabel(tplKind).replace(/\s+/g, '_');
  const cleanTitle =
    params.title?.trim() ||
    `${params.template.name.replace(/\s+/g, '_')}_${kindSuffix}`;

  const prepared = createDocumentFromServerTemplate(params.template, {
    title: cleanTitle,
    fullName: bundle?.user.name,
    email: bundle?.user.email,
  });

  const finalEntry = prepared.entryFile || tplEntry;
  const created = await apiFetchJson<ResumeDocument>('/api/resumes', {
    method: 'POST',
    body: {
      title: prepared.title,
      documentKind: tplKind,
      template: prepared.template,
      entryFile: finalEntry,
      folders: prepared.folders ?? [],
      files: prepared.files ?? [],
      sectionOrder: prepared.sectionOrder,
      sectionLabels: prepared.sectionLabels,
      data: prepared.data,
    },
  });

  const hydrated = hydrateProjectFiles(created);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  cachedResumeList = cachedResumeList ? [hydrated, ...cachedResumeList] : [hydrated];
  return hydrated;
}

export async function importLatexZipInCache(file: File): Promise<ResumeDocument> {
  const userId = ensureUserCacheScope();
  if (!userId) {
    const parsedZip = await parseLatexZipFile(file);
    const starter = createBlankResumeDocument({
      id: DEFAULT_RESUME_ID,
      title: parsedZip.title,
      entryFile: parsedZip.entryFile,
      template: parsedZip.documentKind === 'cover-letter' ? 'custom-cover-letter' : 'custom-latex',
    });
    if (parsedZip.photoDataUrl) {
      starter.data.personal.photoUrl = parsedZip.photoDataUrl;
    }
    starter.documentKind = parsedZip.documentKind;
    starter.entryFile = parsedZip.entryFile;
    starter.folders = parsedZip.folders;
    starter.files = parsedZip.files;

    const merged = resolveProjectSource(parsedZip.files, parsedZip.entryFile);
    const parsedDoc = parseLatexToResumeDocument(merged, starter);
    const finalDoc = hydrateProjectFiles({
      ...parsedDoc,
      id: DEFAULT_RESUME_ID,
      title: parsedZip.title,
      documentKind: parsedZip.documentKind,
      entryFile: parsedZip.entryFile,
      folders: parsedZip.folders,
      files: parsedZip.files,
      updatedAt: new Date().toISOString(),
    });
    resumeDocMemoryCache.set(finalDoc.id, finalDoc);
    try {
      sessionStorage.setItem(GUEST_DRAFT_STORAGE_KEY, JSON.stringify(finalDoc));
    } catch {
      // Ignore storage failures
    }
    return finalDoc;
  }

  const formData = new FormData();
  formData.append('file', file);
  const created = await apiUploadFormData<ResumeDocument>('/api/resumes/import-zip', formData);
  const hydrated = hydrateProjectFiles(created);
  const merged = resolveProjectSource(
    hydrated.files ?? [],
    hydrated.entryFile || DEFAULT_ENTRY_FILE,
  );
  const parsedDoc = parseLatexToResumeDocument(merged, hydrated);
  const finalDoc: ResumeDocument = {
    ...hydrated,
    data: parsedDoc.data,
  };
  resumeDocMemoryCache.set(finalDoc.id, finalDoc);
  cachedResumeList = cachedResumeList
    ? [finalDoc, ...cachedResumeList.filter((d) => d.id !== finalDoc.id)]
    : [finalDoc];
  return finalDoc;
}

export async function duplicateResumeInCache(sourceId: string): Promise<ResumeDocument> {
  ensureUserCacheScope();
  const copyDoc = await apiFetchJson<ResumeDocument>(
    `/api/resumes/${encodeURIComponent(sourceId)}/duplicate`,
    { method: 'POST' },
  );
  const hydrated = hydrateProjectFiles(copyDoc);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  cachedResumeList = cachedResumeList ? [hydrated, ...cachedResumeList] : [hydrated];
  return hydrated;
}

export async function saveResumeVersionInCache(sourceId: string): Promise<ResumeDocument> {
  ensureUserCacheScope();
  const versionDoc = await apiFetchJson<ResumeDocument>(
    `/api/resumes/${encodeURIComponent(sourceId)}/save-version`,
    { method: 'POST' },
  );
  const hydrated = hydrateProjectFiles(versionDoc);
  resumeDocMemoryCache.set(hydrated.id, hydrated);
  cachedResumeList = cachedResumeList ? [hydrated, ...cachedResumeList] : [hydrated];
  return hydrated;
}

export async function deleteResumeFromCache(resumeId: string): Promise<string[]> {
  ensureUserCacheScope();
  const remainingIds = await apiFetchJson<string[]>(
    `/api/resumes/${encodeURIComponent(resumeId)}`,
    { method: 'DELETE' },
  );
  resumeDocMemoryCache.delete(resumeId);
  if (cachedResumeList) {
    cachedResumeList = cachedResumeList.filter((item) => item.id !== resumeId);
  }
  return remainingIds;
}

export function buildLatexCompileCacheKey(
  source: string,
  entryFile?: string,
  files?: ProjectFile[],
  returnPdf = true,
): string {
  const cleanEntry = entryFile || DEFAULT_ENTRY_FILE;
  const filesDigest = (files ?? [])
    .map((f) => `${f.path}:${f.content.length}:${fnv1aHash(f.content)}`)
    .sort()
    .join('|');
  return fnv1aHash(`${cleanEntry}\n${returnPdf ? 'pdf' : 'check'}\n${source}\n${filesDigest}`);
}

export async function runLatexCompilation(
  source: string,
  entryFile?: string,
  files?: ProjectFile[],
  returnPdf = true,
): Promise<LatexCompileResult> {
  const cleanEntry = entryFile || DEFAULT_ENTRY_FILE;
  const hashKey = buildLatexCompileCacheKey(source, cleanEntry, files, returnPdf);
  const cached = latexCompileCache.get(hashKey);
  if (cached) {
    return cached;
  }

  return dedupeRequest(`latex-compile:${hashKey}`, async () => {
    const result = await apiFetchJson<LatexCompileResult>('/api/latex/compile', {
      method: 'POST',
      body: {
        source,
        files,
        entryFile: cleanEntry,
        returnPdf,
      },
    });
    if (result.engine !== 'unavailable') {
      latexCompileCache.set(hashKey, result);
    }
    return result;
  });
}

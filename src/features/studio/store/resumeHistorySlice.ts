import { createSlice, current, type PayloadAction } from '@reduxjs/toolkit';
import { resolveResumeDocumentKind } from '@/features/templates/constants/templates';
import { INITIAL_RESUME_DOCUMENT } from '@/features/studio/constants/initialResume';
import type {
  DocumentKind,
  LatexDiagnostic,
  ProjectFile,
  ResumeDocument,
  ServerTemplateItem,
} from '@/features/studio/types/resume';
import { createDocumentFromServerTemplate } from '@/features/templates/api/templateService';
import { fnv1aHash } from '@/shared/utils/cacheManager';
import { parseLatexToResumeDocument, validateLatexSource } from '@/features/studio/utils/latexGenerator';
import {
  buildBlankCustomCoverLetterLatex,
  buildBlankCustomResumeLatex,
  buildBlankMainTexLatex,
  buildCoverLetterLatex,
  buildNewSectionStub,
  buildProjectFilesFromResume,
  DEFAULT_ENTRY_FILE,
  deriveFoldersFromFiles,
  ensureTexExtension,
  findAvatarImageFile,
  insertInputIntoMain,
  isAvatarImagePath,
  isProjectImageFile,
  normalizeProjectPath,
  removeInputFromMain,
  resolveProjectSource,
  splitMonolithicLatexIntoProject,
  updateIncludeGraphicsInLatex,
  updateInputInMain,
} from '@/features/studio/utils/latexProject';

const MAX_HISTORY_LENGTH = 40;
let lastCodeEditAt = 0;
let lastCodeEditPath = '';

export interface ResumeHistoryState {
  past: ResumeDocument[];
  present: ResumeDocument;
  future: ResumeDocument[];
  latexSource: string;
  compiledLatexSource: string;
  compiledFiles: ProjectFile[];
  compiledPdfBase64: string | null;
  compiledPdfDigest: string;
  needsAutoCompile: boolean;
  compileEngine: string | null;
  compileLog: string;
  lastCompiledAt: string | null;
  latexDiagnostic: LatexDiagnostic | null;
  lastCompileDurationMs: number;
}

export function computeProjectFilesDigest(files: ProjectFile[], entryFile: string): string {
  const parts = [...files]
    .map((f) => `${normalizeProjectPath(f.path)}:${f.content.length}:${fnv1aHash(f.content)}`)
    .sort()
    .join('|');
  return fnv1aHash(`${normalizeProjectPath(entryFile)}\n${parts}`);
}

function getEntryFilePath(doc: Pick<ResumeDocument, 'entryFile'>): string {
  return doc.entryFile || DEFAULT_ENTRY_FILE;
}

function ensureDocFiles(doc: ResumeDocument): ResumeDocument {
  const plain = JSON.parse(JSON.stringify(doc)) as ResumeDocument;
  const entryFile = plain.entryFile || DEFAULT_ENTRY_FILE;
  plain.entryFile = entryFile;
  plain.documentKind = resolveResumeDocumentKind(plain);
  if (!plain.files || plain.files.length === 0) {
    if (plain.template === 'blank' || plain.documentKind === 'document') {
      plain.files = [{ path: entryFile, content: buildBlankMainTexLatex({ title: plain.title }) }];
      plain.folders = [];
    } else {
      const built = buildProjectFilesFromResume(plain);
      plain.files = built.files;
      plain.folders = built.folders;
    }
  }
  if (!Array.isArray(plain.folders)) {
    plain.folders = deriveFoldersFromFiles(plain.files);
  }
  return plain;
}

function compileProjectSnapshot(
  state: ResumeHistoryState,
  candidateDoc: ResumeDocument,
  syncParsedData = true,
  triggerCompile = true,
): void {
  const entryFile = getEntryFilePath(candidateDoc);
  const derivedKind = resolveResumeDocumentKind(candidateDoc);
  const normalizedDoc: ResumeDocument = {
    ...candidateDoc,
    entryFile,
    documentKind: derivedKind,
  };
  const filesSnapshot = JSON.parse(JSON.stringify(normalizedDoc.files ?? [])) as ProjectFile[];
  const merged = resolveProjectSource(filesSnapshot, entryFile);
  state.latexSource = merged;
  state.compiledFiles = filesSnapshot;
  state.lastCompiledAt = new Date().toISOString();
  state.needsAutoCompile = triggerCompile;
  const diag = validateLatexSource(merged);
  state.latexDiagnostic = diag;
  if (!diag) {
    state.compiledLatexSource = merged;
    if (syncParsedData) {
      const parsed = parseLatexToResumeDocument(merged, normalizedDoc);
      parsed.files = normalizedDoc.files;
      parsed.folders = normalizedDoc.folders;
      parsed.entryFile = entryFile;
      parsed.documentKind = derivedKind;
      state.present = parsed;
      return;
    }
  }
  state.present = normalizedDoc;
}

function pushSnapshot(
  state: ResumeHistoryState,
  nextPresent: ResumeDocument,
  syncParsedData = true,
): void {
  state.past.push(current(state.present));
  if (state.past.length > MAX_HISTORY_LENGTH) {
    state.past.shift();
  }
  state.future = [];
  compileProjectSnapshot(state, nextPresent, syncParsedData);
}

const initialPresent = ensureDocFiles(INITIAL_RESUME_DOCUMENT);
const initialResolvedLatex = resolveProjectSource(initialPresent.files ?? [], getEntryFilePath(initialPresent));

const initialState: ResumeHistoryState = {
  past: [],
  present: initialPresent,
  future: [],
  latexSource: initialResolvedLatex,
  compiledLatexSource: initialResolvedLatex,
  compiledFiles: JSON.parse(JSON.stringify(initialPresent.files ?? [])) as ProjectFile[],
  compiledPdfBase64: null,
  compiledPdfDigest: '',
  needsAutoCompile: false,
  compileEngine: null,
  compileLog: '',
  lastCompiledAt: new Date().toISOString(),
  latexDiagnostic: null,
  lastCompileDurationMs: 400,
};

const resumeHistorySlice = createSlice({
  name: 'resumeHistory',
  initialState,
  reducers: {
    hydrateResume(state, action: PayloadAction<ResumeDocument>) {
      const hydrated = ensureDocFiles(action.payload);
      const changedDoc = state.present.id !== hydrated.id;
      const nextDigest = computeProjectFilesDigest(
        hydrated.files ?? [],
        getEntryFilePath(hydrated),
      );
      const hasValidCompiledPdf =
        !changedDoc && Boolean(state.compiledPdfBase64) && nextDigest === state.compiledPdfDigest;
      state.past = [];
      state.future = [];
      if (!hasValidCompiledPdf) {
        state.compiledPdfBase64 = null;
        state.compiledPdfDigest = '';
        state.compileEngine = null;
        state.compileLog = '';
      }
      compileProjectSnapshot(state, hydrated, true, !hasValidCompiledPdf);
    },

    updateFileContent(
      state,
      action: PayloadAction<{ path: string; content: string; recordHistory?: boolean }>,
    ) {
      const targetPath = normalizeProjectPath(action.payload.path);
      const normalizedContent = action.payload.content.replace(/\r\n?/g, '\n');
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const files = [...(curDoc.files ?? [])];
      const idx = files.findIndex((f) => normalizeProjectPath(f.path) === targetPath);

      if (idx >= 0) {
        if (files[idx].content === normalizedContent) return;
        files[idx] = { ...files[idx], content: normalizedContent };
      } else {
        files.push({ path: targetPath, content: normalizedContent });
      }

      const nextDoc: ResumeDocument = {
        ...curDoc,
        files,
        updatedAt: new Date().toISOString(),
      };
      const entryFile = getEntryFilePath(nextDoc);
      const nowMs = Date.now();
      const shouldPushHistory =
        Boolean(action.payload.recordHistory) ||
        state.past.length === 0 ||
        lastCodeEditPath !== targetPath ||
        nowMs - lastCodeEditAt > 1200;
      lastCodeEditAt = action.payload.recordHistory ? 0 : nowMs;
      lastCodeEditPath = action.payload.recordHistory ? '' : targetPath;
      if (shouldPushHistory) {
        state.past.push(current(state.present));
        if (state.past.length > MAX_HISTORY_LENGTH) {
          state.past.shift();
        }
        state.future = [];
      }
      // Stage uncompiled editor changes cleanly without updating preview until Compile runs (Froggie Studio workflow)
      state.latexSource = resolveProjectSource(files, entryFile);
      state.present = nextDoc;
    },

    createProjectFile(
      state,
      action: PayloadAction<{ path: string; content?: string; includeInMain?: boolean }>,
    ) {
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const finalPath = ensureTexExtension(action.payload.path);
      const files = [...(curDoc.files ?? [])];
      if (files.some((f) => f.path.toLowerCase() === finalPath.toLowerCase())) return;

      const folders = [...(curDoc.folders ?? ['sections'])];
      const lastSlash = finalPath.lastIndexOf('/');
      if (lastSlash > 0) {
        const parentFolder = finalPath.slice(0, lastSlash);
        if (!folders.includes(parentFolder)) {
          folders.push(parentFolder);
        }
      }

      const fileContent =
        action.payload.content !== undefined
          ? action.payload.content
          : buildNewSectionStub(finalPath);

      files.push({ path: finalPath, content: fileContent });

      const entryPath = getEntryFilePath(curDoc);
      const shouldInclude = action.payload.includeInMain ?? finalPath !== entryPath;
      if (shouldInclude) {
        const entryIdx = files.findIndex((f) => f.path === entryPath);
        if (entryIdx >= 0) {
          files[entryIdx] = {
            ...files[entryIdx],
            content: insertInputIntoMain(files[entryIdx].content, finalPath),
          };
        }
      }

      pushSnapshot(state, {
        ...curDoc,
        files,
        folders,
        updatedAt: new Date().toISOString(),
      });
    },

    createProjectFolder(state, action: PayloadAction<string>) {
      const folder = normalizeProjectPath(action.payload);
      if (!folder) return;
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const folders = [...(curDoc.folders ?? [])];
      if (folders.includes(folder)) return;
      folders.push(folder);
      pushSnapshot(
        state,
        { ...curDoc, folders, updatedAt: new Date().toISOString() },
        false,
      );
    },

    renameProjectFile(state, action: PayloadAction<{ oldPath: string; newPath: string }>) {
      const oldPath = normalizeProjectPath(action.payload.oldPath);
      const newPath = ensureTexExtension(action.payload.newPath);
      if (!oldPath || !newPath || oldPath === newPath) return;

      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const files = [...(curDoc.files ?? [])];
      if (files.some((f) => f.path.toLowerCase() === newPath.toLowerCase())) return;

      const entryPath = getEntryFilePath(curDoc);
      const renamedTargetFile = files.find((f) => f.path === oldPath);
      const isImageRename = Boolean(renamedTargetFile && isProjectImageFile(renamedTargetFile));

      const nextFiles = files.map((file) => {
        if (file.path === oldPath) {
          return { ...file, path: newPath };
        }
        if (isImageRename && !isProjectImageFile(file)) {
          return {
            ...file,
            content: updateIncludeGraphicsInLatex(file.content, oldPath, newPath),
          };
        }
        if (!isImageRename && file.path === entryPath) {
          return { ...file, content: updateInputInMain(file.content, oldPath, newPath) };
        }
        return file;
      });

      const nextEntry = !isImageRename && oldPath === entryPath ? newPath : entryPath;
      const nextKind = resolveResumeDocumentKind({
        ...curDoc,
        entryFile: nextEntry,
        files: nextFiles,
      });
      const lastSlash = newPath.lastIndexOf('/');
      const folders = [...(curDoc.folders ?? [])];
      if (lastSlash > 0) {
        const parent = newPath.slice(0, lastSlash);
        if (!folders.includes(parent)) folders.push(parent);
      }

      if (isImageRename && renamedTargetFile) {
        if (isAvatarImagePath(newPath)) {
          curDoc.data.personal.photoUrl = renamedTargetFile.content;
        } else if (isAvatarImagePath(oldPath)) {
          curDoc.data.personal.photoUrl = findAvatarImageFile(nextFiles)?.content ?? '';
        }
      }

      pushSnapshot(state, {
        ...curDoc,
        documentKind: nextKind,
        entryFile: nextEntry,
        files: nextFiles,
        folders,
        updatedAt: new Date().toISOString(),
      });
    },

    renameProjectFolder(state, action: PayloadAction<{ oldFolder: string; newFolder: string }>) {
      const oldFolder = normalizeProjectPath(action.payload.oldFolder);
      const newFolder = normalizeProjectPath(action.payload.newFolder);
      if (!oldFolder || !newFolder || oldFolder === newFolder) return;

      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const folders = (curDoc.folders ?? []).map((f) =>
        f === oldFolder
          ? newFolder
          : f.startsWith(`${oldFolder}/`)
            ? `${newFolder}${f.slice(oldFolder.length)}`
            : f,
      );
      const entryPath = getEntryFilePath(curDoc);
      let entryContent = (curDoc.files ?? []).find((f) => f.path === entryPath)?.content ?? '';

      const files: ProjectFile[] = (curDoc.files ?? []).map((f) => {
        if (f.path.startsWith(`${oldFolder}/`)) {
          const updatedPath = `${newFolder}${f.path.slice(oldFolder.length)}`;
          if (!isProjectImageFile(f)) {
            entryContent = updateInputInMain(entryContent, f.path, updatedPath);
          }
          return { ...f, path: updatedPath };
        }
        return f;
      });

      const finalFiles = files.map((f) =>
        f.path === entryPath ? { ...f, content: entryContent } : f,
      );

      pushSnapshot(state, {
        ...curDoc,
        folders: Array.from(new Set(folders)),
        files: finalFiles,
        updatedAt: new Date().toISOString(),
      });
    },

    deleteProjectFile(state, action: PayloadAction<string>) {
      const target = normalizeProjectPath(action.payload);
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const entryPath = getEntryFilePath(curDoc);
      if (target === entryPath) return;

      const removedFile = (curDoc.files ?? []).find((f) => f.path === target);
      const nextFiles = (curDoc.files ?? [])
        .filter((f) => f.path !== target)
        .map((f) =>
          f.path === entryPath && (!removedFile || !isProjectImageFile(removedFile))
            ? { ...f, content: removeInputFromMain(f.content, target) }
            : f,
        );

      if (removedFile && isAvatarImagePath(removedFile.path)) {
        curDoc.data.personal.photoUrl = findAvatarImageFile(nextFiles)?.content ?? '';
      }

      pushSnapshot(state, {
        ...curDoc,
        files: nextFiles,
        updatedAt: new Date().toISOString(),
      });
    },

    deleteProjectFolder(state, action: PayloadAction<string>) {
      const targetFolder = normalizeProjectPath(action.payload);
      if (!targetFolder) return;
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const entryPath = getEntryFilePath(curDoc);
      let entryContent = (curDoc.files ?? []).find((f) => f.path === entryPath)?.content ?? '';

      let removedAvatar = false;
      const remainingFiles = (curDoc.files ?? []).filter((f) => {
        const inside = f.path.startsWith(`${targetFolder}/`) && f.path !== entryPath;
        if (inside) {
          if (isAvatarImagePath(f.path)) removedAvatar = true;
          if (!isProjectImageFile(f)) {
            entryContent = removeInputFromMain(entryContent, f.path);
          }
          return false;
        }
        return true;
      });

      const nextFiles = remainingFiles.map((f) =>
        f.path === entryPath ? { ...f, content: entryContent } : f,
      );
      const nextFolders = (curDoc.folders ?? []).filter(
        (f) => f !== targetFolder && !f.startsWith(`${targetFolder}/`),
      );

      if (removedAvatar) {
        curDoc.data.personal.photoUrl = findAvatarImageFile(nextFiles)?.content ?? '';
      }

      pushSnapshot(state, {
        ...curDoc,
        folders: nextFolders,
        files: nextFiles,
        updatedAt: new Date().toISOString(),
      });
    },

    includeFileInEntry(state, action: PayloadAction<string>) {
      const target = normalizeProjectPath(action.payload);
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const entryPath = getEntryFilePath(curDoc);
      const files = (curDoc.files ?? []).map((f) =>
        f.path === entryPath ? { ...f, content: insertInputIntoMain(f.content, target) } : f,
      );
      pushSnapshot(state, {
        ...curDoc,
        files,
        updatedAt: new Date().toISOString(),
      });
    },

    splitEntryIntoSectionFiles(state) {
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const entryPath = getEntryFilePath(curDoc);
      const entryFile = (curDoc.files ?? []).find((f) => f.path === entryPath);
      if (!entryFile) return;

      const split = splitMonolithicLatexIntoProject(entryFile.content, entryPath);
      if (split.files.length <= 1) return;

      pushSnapshot(state, {
        ...curDoc,
        files: split.files,
        folders: Array.from(new Set([...(curDoc.folders ?? []), ...split.folders])),
        updatedAt: new Date().toISOString(),
      });
    },

    updateResumeTitle(state, action: PayloadAction<string>) {
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const nextTitle = action.payload;
      pushSnapshot(
        state,
        {
          ...curDoc,
          title: nextTitle,
          documentKind: resolveResumeDocumentKind({
            ...curDoc,
            title: nextTitle,
          }),
          updatedAt: new Date().toISOString(),
        },
        false,
      );
    },

    updatePhotoUrl(state, action: PayloadAction<string>) {
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      curDoc.data.personal.photoUrl = action.payload;
      curDoc.updatedAt = new Date().toISOString();
      pushSnapshot(state, curDoc, false);
    },

    upsertProjectImages(
      state,
      action: PayloadAction<Array<{ path: string; content: string }>>,
    ) {
      if (!Array.isArray(action.payload) || action.payload.length === 0) return;
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const files = [...(curDoc.files ?? [])];
      const folders = new Set<string>(curDoc.folders ?? ['sections']);
      let latestAvatarUrl: string | undefined;

      for (const rawItem of action.payload) {
        const cleanPath = ensureTexExtension(normalizeProjectPath(rawItem.path));
        if (!cleanPath || !rawItem.content.startsWith('data:image/')) continue;

        const lastSlash = cleanPath.lastIndexOf('/');
        if (lastSlash > 0) {
          folders.add(cleanPath.slice(0, lastSlash));
        }

        const existingIdx = files.findIndex(
          (f) => normalizeProjectPath(f.path).toLowerCase() === cleanPath.toLowerCase(),
        );
        if (existingIdx >= 0) {
          files[existingIdx] = { path: cleanPath, content: rawItem.content };
        } else {
          files.push({ path: cleanPath, content: rawItem.content });
        }

        if (isAvatarImagePath(cleanPath)) {
          latestAvatarUrl = rawItem.content;
        }
      }

      if (latestAvatarUrl !== undefined) {
        curDoc.data.personal.photoUrl = latestAvatarUrl;
      }

      pushSnapshot(
        state,
        {
          ...curDoc,
          files,
          folders: Array.from(folders),
          updatedAt: new Date().toISOString(),
        },
        false,
      );
    },

    applyAtsFixToProject(state, action: PayloadAction<ResumeDocument>) {
      const updatedDoc = JSON.parse(JSON.stringify(action.payload)) as ResumeDocument;
      const built = buildProjectFilesFromResume(updatedDoc);
      updatedDoc.files = built.files;
      updatedDoc.folders = built.folders;
      updatedDoc.entryFile = updatedDoc.entryFile || DEFAULT_ENTRY_FILE;
      updatedDoc.documentKind = resolveResumeDocumentKind(updatedDoc);
      updatedDoc.updatedAt = new Date().toISOString();
      pushSnapshot(state, updatedDoc, false);
    },

    resetProjectToStarter(state) {
      const docKind = resolveResumeDocumentKind(state.present);
      if (docKind === 'cover-letter') {
        const contactLine = [
          state.present.data.personal.email,
          state.present.data.personal.phone,
        ]
          .filter(Boolean)
          .join(' $|$ ');
        const starterCover = buildCoverLetterLatex({
          fullName: state.present.data.personal.fullName,
          contactLine,
        });
        const freshCover: ResumeDocument = {
          ...ensureDocFiles(INITIAL_RESUME_DOCUMENT),
          id: state.present.id,
          title: state.present.title,
          documentKind: 'cover-letter',
          template: state.present.template,
          entryFile: state.present.entryFile || DEFAULT_ENTRY_FILE,
          folders: [],
          files: [
            {
              path: state.present.entryFile || DEFAULT_ENTRY_FILE,
              content: starterCover,
            },
          ],
          data: {
            ...INITIAL_RESUME_DOCUMENT.data,
            personal: {
              ...INITIAL_RESUME_DOCUMENT.data.personal,
              fullName: state.present.data.personal.fullName,
              email: state.present.data.personal.email,
              phone: state.present.data.personal.phone,
              photoUrl: state.present.data.personal.photoUrl,
            },
          },
        };
        pushSnapshot(state, freshCover, false);
        return;
      }

      if (state.present.template === 'custom-latex') {
        const freshCustom: ResumeDocument = {
          ...ensureDocFiles(INITIAL_RESUME_DOCUMENT),
          id: state.present.id,
          title: state.present.title,
          documentKind: 'resume',
          template: 'custom-latex',
          entryFile: state.present.entryFile || DEFAULT_ENTRY_FILE,
          folders: [],
          files: [
            {
              path: state.present.entryFile || DEFAULT_ENTRY_FILE,
              content: buildBlankCustomResumeLatex({
                fullName: state.present.data.personal.fullName,
                email: state.present.data.personal.email,
              }),
            },
          ],
          data: {
            ...INITIAL_RESUME_DOCUMENT.data,
            personal: {
              ...INITIAL_RESUME_DOCUMENT.data.personal,
              fullName: state.present.data.personal.fullName,
              email: state.present.data.personal.email,
              phone: state.present.data.personal.phone,
              photoUrl: state.present.data.personal.photoUrl,
            },
          },
        };
        pushSnapshot(state, freshCustom, false);
        return;
      }

      const fresh = ensureDocFiles(INITIAL_RESUME_DOCUMENT);
      fresh.id = state.present.id;
      fresh.title = state.present.title;
      fresh.documentKind = state.present.documentKind || 'document';
      fresh.template = state.present.template;
      fresh.data.personal.photoUrl = state.present.data.personal.photoUrl;
      pushSnapshot(state, fresh, false);
    },

    setProjectEntryFile(state, action: PayloadAction<string>) {
      const nextEntry = normalizeProjectPath(action.payload);
      if (!nextEntry) return;
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const exists = (curDoc.files ?? []).some(
        (f) => normalizeProjectPath(f.path) === nextEntry && !isProjectImageFile(f),
      );
      if (!exists) return;
      pushSnapshot(
        state,
        {
          ...curDoc,
          entryFile: nextEntry,
          updatedAt: new Date().toISOString(),
        },
        false,
      );
    },

    startBlankCustomProject(
      state,
      action: PayloadAction<{ documentKind?: DocumentKind }>,
    ) {
      const kind = action.payload.documentKind || 'document';
      const entry = DEFAULT_ENTRY_FILE;
      const personal = state.present.data.personal;
      const source =
        kind === 'cover-letter'
          ? buildBlankCustomCoverLetterLatex({ fullName: personal.fullName, email: personal.email })
          : kind === 'resume'
            ? buildBlankCustomResumeLatex({ fullName: personal.fullName, email: personal.email })
            : buildBlankMainTexLatex({ title: state.present.title });
      const blankDoc: ResumeDocument = {
        ...ensureDocFiles(INITIAL_RESUME_DOCUMENT),
        id: state.present.id,
        title: state.present.title,
        documentKind: kind,
        template:
          kind === 'cover-letter'
            ? 'custom-cover-letter'
            : kind === 'resume'
              ? 'custom-latex'
              : 'blank',
        entryFile: entry,
        folders: [],
        files: [{ path: entry, content: source }],
        data: {
          ...INITIAL_RESUME_DOCUMENT.data,
          personal: {
            ...INITIAL_RESUME_DOCUMENT.data.personal,
            fullName: personal.fullName,
            email: personal.email,
            phone: personal.phone,
            photoUrl: personal.photoUrl,
          },
        },
        updatedAt: new Date().toISOString(),
      };
      pushSnapshot(state, blankDoc, true);
    },

    undo(state) {
      const previous = state.past.pop();
      if (!previous) return;
      lastCodeEditAt = 0;
      lastCodeEditPath = '';
      state.future.unshift(current(state.present));
      compileProjectSnapshot(state, ensureDocFiles(previous), false);
    },

    redo(state) {
      const next = state.future.shift();
      if (!next) return;
      lastCodeEditAt = 0;
      lastCodeEditPath = '';
      state.past.push(current(state.present));
      compileProjectSnapshot(state, ensureDocFiles(next), false);
    },

    applyAiLatexReplacement(
      state,
      action: PayloadAction<{ path: string; fixedContent: string }>,
    ) {
      const targetPath = normalizeProjectPath(action.payload.path);
      const normalizedContent = action.payload.fixedContent.replace(/\r\n?/g, '\n');
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const files = [...(curDoc.files ?? [])];
      const idx = files.findIndex((f) => normalizeProjectPath(f.path) === targetPath);

      if (idx >= 0) {
        files[idx] = { ...files[idx], content: normalizedContent };
      } else {
        files.push({ path: targetPath, content: normalizedContent });
      }

      pushSnapshot(
        state,
        {
          ...curDoc,
          files,
          updatedAt: new Date().toISOString(),
        },
        true,
      );
    },

    setCompileResult(
      state,
      action: PayloadAction<{
        diagnostic: LatexDiagnostic | null;
        durationMs: number;
        compiledAt?: string;
        pdfBase64?: string | null;
        engine?: string;
        log?: string;
        filesSnapshot?: ProjectFile[];
        docId?: string;
      }>,
    ) {
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      const entryFile = getEntryFilePath(curDoc);
      const derivedKind = resolveResumeDocumentKind(curDoc);
      curDoc.entryFile = entryFile;
      curDoc.documentKind = derivedKind;

      const filesSnapshot = JSON.parse(
        JSON.stringify(action.payload.filesSnapshot ?? curDoc.files ?? []),
      ) as ProjectFile[];
      const compiledDigest = computeProjectFilesDigest(filesSnapshot, entryFile);
      const currentDigest = computeProjectFilesDigest(curDoc.files ?? [], entryFile);
      const switchedDoc = Boolean(action.payload.docId && action.payload.docId !== curDoc.id);
      const staleAutoCompileResult =
        Boolean(action.payload.filesSnapshot) &&
        compiledDigest !== currentDigest &&
        (state.needsAutoCompile || state.compiledPdfBase64 === null);

      if (switchedDoc || staleAutoCompileResult) {
        state.needsAutoCompile = true;
        return;
      }

      const merged = resolveProjectSource(filesSnapshot, entryFile);
      const effectiveDiag = action.payload.diagnostic;

      state.compiledFiles = filesSnapshot;
      state.compiledLatexSource = merged;
      state.lastCompileDurationMs = action.payload.durationMs;
      state.lastCompiledAt = action.payload.compiledAt ?? new Date().toISOString();
      state.latexDiagnostic = effectiveDiag;
      state.compileEngine = action.payload.engine ?? state.compileEngine;
      state.compileLog = action.payload.log ?? '';
      state.needsAutoCompile = false;

      if (!effectiveDiag) {
        if (action.payload.pdfBase64) {
          state.compiledPdfBase64 = action.payload.pdfBase64;
          state.compiledPdfDigest = computeProjectFilesDigest(filesSnapshot, entryFile);
        }
        const parsed = parseLatexToResumeDocument(merged, curDoc);
        parsed.files = curDoc.files;
        parsed.folders = curDoc.folders;
        parsed.entryFile = entryFile;
        parsed.documentKind = derivedKind;
        state.present = parsed;
        return;
      }
      state.present = curDoc;
    },

    loadFreshTemplateProject(
      state,
      action: PayloadAction<
        ServerTemplateItem | { template: ServerTemplateItem; title?: string; id?: string }
      >,
    ) {
      const payload = action.payload;
      const template = 'template' in payload ? payload.template : payload;
      const customTitle = 'template' in payload ? payload.title : undefined;
      const customId = 'template' in payload ? payload.id : undefined;

      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      state.past = [];
      state.future = [];
      state.compiledPdfBase64 = null;
      state.compiledPdfDigest = '';
      state.compileEngine = null;
      state.compileLog = '';

      const updated = createDocumentFromServerTemplate(template, {
        id: customId ?? curDoc.id,
        title: customTitle ?? template.name.replace(/\s+/g, '_'),
      });
      compileProjectSnapshot(state, updated, false, true);
    },

    loadImportedZipProject(state, action: PayloadAction<ResumeDocument>) {
      const curDoc = JSON.parse(JSON.stringify(current(state.present))) as ResumeDocument;
      state.past = [...state.past.slice(-(MAX_HISTORY_LENGTH - 1)), curDoc];
      state.future = [];
      state.compiledPdfBase64 = null;
      state.compiledPdfDigest = '';
      const imported = ensureDocFiles(action.payload);
      compileProjectSnapshot(state, imported, true, true);
    },
  },
});

export const {
  hydrateResume,
  updateFileContent,
  createProjectFile,
  createProjectFolder,
  renameProjectFile,
  renameProjectFolder,
  deleteProjectFile,
  deleteProjectFolder,
  setProjectEntryFile,
  includeFileInEntry,
  splitEntryIntoSectionFiles,
  updateResumeTitle,
  loadFreshTemplateProject,
  loadImportedZipProject,
  updatePhotoUrl,
  upsertProjectImages,
  applyAtsFixToProject,
  resetProjectToStarter,
  startBlankCustomProject,
  undo,
  redo,
  applyAiLatexReplacement,
  setCompileResult,
} = resumeHistorySlice.actions;

export default resumeHistorySlice.reducer;

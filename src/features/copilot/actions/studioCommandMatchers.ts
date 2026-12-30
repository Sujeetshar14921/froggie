import type { AppDispatch } from '@/app/store';
import {
  closeFileTab,
  renameOpenFilePath,
  renameOpenFolderPaths,
  setActiveFilePath,
  setFolderExpanded,
  setMobileTab,
  showToast,
  syncOpenTabsWithProject,
  toggleInvertPdfPreview,
  zoomIn,
  zoomOut,
} from '@/features/studio/store/editorUiSlice';
import {
  createProjectFile,
  createProjectFolder,
  deleteProjectFile,
  deleteProjectFolder,
  redo,
  renameProjectFile,
  renameProjectFolder,
  undo,
  updateResumeTitle,
} from '@/features/studio/store/resumeHistorySlice';
import type { ExportFormat, ResumeDocument } from '@/features/studio/types/resume';
import { ensureTexExtension, normalizeProjectPath } from '@/features/studio/utils/latexProject';
import { emitPageCommand } from '@/shared/utils/voiceCommandBus';
import type { NavigateFunction } from 'react-router-dom';
import type { LocalCommandResult } from './localCommandDispatcher';

const NON_FILE_NAV_TARGETS = new Set([
  'dashboard',
  'jobs',
  'job tracker',
  'templates',
  'template gallery',
  'ats',
  'ats checker',
  'interviewer',
  'ai interview',
  'ai interviewer',
  'settings',
  'preferences',
  'profile',
  'home',
  'studio',
  'latex studio',
  'latex editor',
  'editor',
]);

function stemKey(value: string): string {
  const base = value.split('/').pop() ?? value;
  return base
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[\s_-]+/g, '');
}

/** Normalizes speech-transcribed filenames/folders ("skills dot tex", trailing periods, quotes). */
function normalizeSpokenPathToken(raw: string): string {
  const unwrapped = raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+dot\s+(tex|ltx|cls|sty|bib|bst|txt|md|png|jpe?g|webp|gif|svg)\b/gi, '.$1')
    .replace(/\s+slash\s+/gi, '/')
    .replace(/\s*\/\s*/g, '/')
    .trim();
  return normalizeProjectPath(unwrapped);
}

/** Strips filler preambles & location phrases ("please resume studio me ...", "... in studio"). */
function cleanStudioPreamble(raw: string): string {
  let out = raw.trim().replace(/[.?!,;]+$/g, '').trim();
  for (let i = 0; i < 4; i += 1) {
    const prev = out;
    out = out
      .replace(
        /^(?:please|can\s+you|could\s+you|kindly|hey\s+froggie|froggie|bhai|yaar|bro)[,\s]+/i,
        '',
      )
      .replace(
        /^(?:in\s+)?(?:the\s+|my\s+)?(?:resume\s+)?studio\s*(?:me|mein|m|in)?[,:\s]+/i,
        '',
      )
      .replace(/\s+(?:in|inside)\s+(?:the\s+|my\s+)?(?:resume\s+)?studio$/i, '')
      .trim();
    if (out === prev) break;
  }
  return out;
}

function collectKnownFolders(doc: ResumeDocument | undefined): string[] {
  const set = new Set<string>();
  for (const folder of doc?.folders ?? []) {
    const clean = normalizeProjectPath(folder);
    if (clean) set.add(clean);
  }
  for (const file of doc?.files ?? []) {
    const clean = normalizeProjectPath(file.path);
    const slash = clean.lastIndexOf('/');
    if (slash > 0) set.add(clean.slice(0, slash));
  }
  return Array.from(set);
}

function resolveExistingFile(
  doc: ResumeDocument | undefined,
  queryPath: string,
): { path: string; matched: boolean } {
  const clean = normalizeSpokenPathToken(queryPath);
  const files = doc?.files ?? [];
  if (!clean) return { path: clean, matched: false };

  const underscored = clean.replace(/\s+/g, '_');
  const lowerCandidates = Array.from(new Set([clean, underscored])).map((c) => c.toLowerCase());

  for (const c of lowerCandidates) {
    const exact = files.find((f) => f.path.toLowerCase() === c);
    if (exact) return { path: exact.path, matched: true };
  }

  for (const c of lowerCandidates) {
    const withTex = ensureTexExtension(c).toLowerCase();
    const exactTex = files.find((f) => f.path.toLowerCase() === withTex);
    if (exactTex) return { path: exactTex.path, matched: true };
  }

  for (const c of lowerCandidates) {
    const withTex = ensureTexExtension(c).toLowerCase();
    const suffix = files.find(
      (f) => f.path.toLowerCase().endsWith(`/${c}`) || f.path.toLowerCase().endsWith(`/${withTex}`),
    );
    if (suffix) return { path: suffix.path, matched: true };
  }

  const targetStem = stemKey(clean);
  if (targetStem) {
    const stemMatch = files.find((f) => stemKey(f.path) === targetStem);
    if (stemMatch) return { path: stemMatch.path, matched: true };
  }

  return { path: underscored || clean, matched: false };
}

function resolveExistingFolder(
  doc: ResumeDocument | undefined,
  queryFolder: string,
): { path: string; matched: boolean } {
  const clean = normalizeSpokenPathToken(queryFolder);
  const folders = collectKnownFolders(doc);
  if (!clean) return { path: clean, matched: false };

  const underscored = clean.replace(/\s+/g, '_');
  const exact = folders.find(
    (f) => f.toLowerCase() === clean.toLowerCase() || f.toLowerCase() === underscored.toLowerCase(),
  );
  if (exact) return { path: exact, matched: true };

  const suffix = folders.find(
    (f) =>
      f.toLowerCase().endsWith(`/${clean.toLowerCase()}`) ||
      f.toLowerCase().endsWith(`/${underscored.toLowerCase()}`),
  );
  if (suffix) return { path: suffix, matched: true };

  const targetStem = stemKey(clean);
  if (targetStem) {
    const stemMatch = folders.find((f) => stemKey(f) === targetStem);
    if (stemMatch) return { path: stemMatch, matched: true };
  }

  return { path: underscored || clean, matched: false };
}

function resolveNewFilePath(oldPath: string, rawNew: string): string {
  const cleanNew = normalizeSpokenPathToken(rawNew).replace(/\s+/g, '_');
  const hasExplicitExt = /\.[a-z0-9]{1,8}$/i.test(cleanNew);
  const oldExtMatch = oldPath.match(/(\.[a-z0-9]{1,8})$/i);
  const nextName = hasExplicitExt
    ? cleanNew
    : oldExtMatch
      ? `${cleanNew}${oldExtMatch[1]}`
      : ensureTexExtension(cleanNew);

  if (!nextName.includes('/') && oldPath.includes('/')) {
    return `${oldPath.slice(0, oldPath.lastIndexOf('/'))}/${nextName}`;
  }
  return nextName;
}

interface ParsedOpenTarget {
  kind: 'file' | 'folder' | 'auto';
  query: string;
}

function parseOpenStudioTarget(cleaned: string): ParsedOpenTarget | null {
  const patterns: Array<{ regex: RegExp; kind: 'file' | 'folder' | 'auto' }> = [
    { regex: /^(?:open|expand|show|view)\s+(?:the\s+)?folder\s+(.+)$/i, kind: 'folder' },
    { regex: /^(?:open|expand|show|view)\s+(.+?)\s+folder$/i, kind: 'folder' },
    {
      regex: /^folder\s+(.+?)\s+(?:ko\s+)?(?:open|expand|kholo|khol|dikhao)(?:\s+(?:karo|kardo|kar\s+do|do))?$/i,
      kind: 'folder',
    },
    {
      regex: /^(.+?)\s+folder\s+(?:ko\s+)?(?:open|expand|kholo|khol|dikhao)(?:\s+(?:karo|kardo|kar\s+do|do))?$/i,
      kind: 'folder',
    },
    { regex: /^(?:open|switch\s+to|edit|show|view)\s+(?:the\s+)?file\s+(.+)$/i, kind: 'file' },
    { regex: /^(?:open|switch\s+to|edit|show|view)\s+(.+?)\s+file$/i, kind: 'file' },
    {
      regex: /^file\s+(.+?)\s+(?:ko\s+)?(?:open|edit|kholo|khol|dikhao)(?:\s+(?:karo|kardo|kar\s+do|do))?$/i,
      kind: 'file',
    },
    {
      regex: /^(.+?)\s+file\s+(?:ko\s+)?(?:open|edit|kholo|khol|dikhao)(?:\s+(?:karo|kardo|kar\s+do|do))?$/i,
      kind: 'file',
    },
    { regex: /^(?:open|edit|switch\s+to|view)\s+(.+)$/i, kind: 'auto' },
    {
      regex: /^(.+?)\s+(?:ko\s+)?(?:open|edit|kholo|khol)(?:\s+(?:karo|kardo|kar\s+do|do))?$/i,
      kind: 'auto',
    },
  ];

  for (const { regex, kind } of patterns) {
    const m = cleaned.match(regex);
    if (m?.[1]) {
      const q = normalizeSpokenPathToken(m[1]);
      if (q) return { kind, query: q };
    }
  }
  return null;
}

interface ParsedRenameTarget {
  kind: 'file' | 'folder' | 'auto';
  oldQuery: string;
  newQuery: string;
}

function parseRenameStudioTarget(cleaned: string): ParsedRenameTarget | null {
  const patterns: Array<{ regex: RegExp; kind: 'file' | 'folder' | 'auto'; oldIdx?: number; newIdx?: number }> = [
    {
      regex: /^rename\s+(?:the\s+)?folder\s+(.+?)\s+(?:to|as|into|with|->)\s+(.+)$/i,
      kind: 'folder',
    },
    {
      regex: /^rename\s+(.+?)\s+folder\s+(?:to|as|into|with|->)\s+(.+)$/i,
      kind: 'folder',
    },
    {
      regex: /^(?:folder\s+)?(.+?)\s+folder\s+(?:ko|ka\s+naa?m(?:\s+badal\s*k(?:e|ar))?|to|as)?\s*(.+?)\s+(?:me|mein|rename(?:\s+karo|\s+kar\s+do|\s+kardo)?|rakh(?:\s+do)?|kar\s+do|kardo|banao)$/i,
      kind: 'folder',
    },
    {
      regex: /^folder\s+(.+?)\s+(?:ko|ka\s+naa?m(?:\s+badal\s*k(?:e|ar))?)\s+(.+?)(?:\s+(?:rename(?:\s+karo|\s+kar\s+do|\s+kardo)?|rakh\s*do|kar\s*do|kardo|banao))?$/i,
      kind: 'folder',
    },
    {
      regex: /^rename\s+(?:the\s+)?file\s+(.+?)\s+(?:to|as|into|with|->)\s+(.+)$/i,
      kind: 'file',
    },
    {
      regex: /^rename\s+(.+?)\s+file\s+(?:to|as|into|with|->)\s+(.+)$/i,
      kind: 'file',
    },
    {
      regex: /^(?:file\s+)?(.+?)\s+file\s+(?:ko|ka\s+naa?m(?:\s+badal\s*k(?:e|ar))?|to|as)?\s*(.+?)\s+(?:me|mein|rename(?:\s+karo|\s+kar\s+do|\s+kardo)?|rakh(?:\s+do)?|kar\s+do|kardo|banao)$/i,
      kind: 'file',
    },
    {
      regex: /^file\s+(.+?)\s+(?:ko|ka\s+naa?m(?:\s+badal\s*k(?:e|ar))?)\s+(.+?)(?:\s+(?:rename(?:\s+karo|\s+kar\s+do|\s+kardo)?|rakh\s*do|kar\s*do|kardo|banao))?$/i,
      kind: 'file',
    },
    {
      regex: /^change\s+(?:the\s+)?name\s+of\s+folder\s+(.+?)\s+(?:to|as|into)\s+(.+)$/i,
      kind: 'folder',
    },
    {
      regex: /^change\s+(?:the\s+)?name\s+of\s+file\s+(.+?)\s+(?:to|as|into)\s+(.+)$/i,
      kind: 'file',
    },
    {
      regex: /^rename\s+(?:the\s+)?(.+?)\s+(?:to|as|into|with|->)\s+(.+)$/i,
      kind: 'auto',
    },
    {
      regex: /^(.+?)\s+(?:ko|ka\s+naa?m(?:\s+badal\s*k(?:e|ar))?)\s+(.+?)\s+(?:rename(?:\s+karo|\s+kar\s+do|\s+kardo)?|rakh\s*do|kar\s*do|kardo|banao)$/i,
      kind: 'auto',
    },
  ];

  for (const { regex, kind } of patterns) {
    const m = cleaned.match(regex);
    if (m?.[1] && m?.[2]) {
      const oldQuery = m[1].trim().replace(/^(?:the|this|my)\s+/i, '');
      const newQuery = m[2]
        .trim()
        .replace(/\s+(?:me|mein|par|pe)$/i, '')
        .trim();
      if (oldQuery && newQuery) {
        return { kind, oldQuery, newQuery };
      }
    }
  }
  return null;
}

export function matchStudioCommand(params: {
  msg: string;
  lower: string;
  currentRoute: string;
  activeDoc?: ResumeDocument;
  dispatch: AppDispatch;
  navigate: NavigateFunction;
}): LocalCommandResult | null {
  const { msg, lower, currentRoute, activeDoc, dispatch, navigate } = params;
  const cleaned = cleanStudioPreamble(msg);
  const cleanedLower = cleaned.toLowerCase();

  const ensureOnStudio = (options?: { compileAfter?: boolean; filePath?: string }) => {
    if (!currentRoute.startsWith('/resume')) {
      const qs = new URLSearchParams();
      if (activeDoc?.id) qs.set('id', activeDoc.id);
      if (options?.filePath) qs.set('file', options.filePath);
      if (options?.compileAfter) qs.set('compile', '1');
      const query = qs.toString();
      navigate(query ? `/resume?${query}` : '/resume');
    }
  };

  // Undo / Redo
  if (/^undo\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(undo());
    dispatch(showToast({ message: 'Undid last Studio edit', variant: 'success' }));
    return { reply: 'Undone!', spokenReply: 'Undone.', actions: [] };
  }
  if (/^redo\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(redo());
    dispatch(showToast({ message: 'Redid Studio edit', variant: 'success' }));
    return { reply: 'Redone!', spokenReply: 'Redone.', actions: [] };
  }

  // Compile PDF
  if (
    /^(?:compile(?:\s+(?:resume|pdf|latex|now|it|karo|do))?|build\s*pdf|refresh\s*preview)\b/i.test(
      cleanedLower,
    ) ||
    (/\bcompile\b/i.test(lower) && /\b(resume|latex|pdf|karo|preview)\b/i.test(lower))
  ) {
    if (currentRoute.startsWith('/resume')) {
      emitPageCommand({ scope: 'studio', action: 'compile' });
    } else {
      ensureOnStudio({ compileAfter: true });
    }
    return {
      reply: 'Compiling your LaTeX resume PDF right now!',
      spokenReply: 'Compiling your resume right now!',
      actions: [{ type: 'studio_compile', documentId: activeDoc?.id }],
    };
  }

  // Export PDF / DOCX / TEX / ZIP
  const exportMatch = cleanedLower.match(
    /\b(?:export|download)\s+(?:as\s+|my\s+|resume\s+|this\s+)?(pdf|docx|word|tex|latex|zip)\b/i,
  );
  if (exportMatch && !/\btemplate\b/i.test(cleanedLower)) {
    const rawFmt = exportMatch[1].toLowerCase();
    const format: ExportFormat =
      rawFmt === 'word' || rawFmt === 'docx'
        ? 'DOCX'
        : rawFmt === 'tex' || rawFmt === 'latex'
          ? 'TEX'
          : rawFmt === 'zip'
            ? 'ZIP'
            : 'PDF';
    ensureOnStudio();
    emitPageCommand({ scope: 'studio', action: 'export', format });
    return {
      reply: `Downloading your resume as ${format}!`,
      spokenReply: `Downloading ${format} file.`,
      actions: [{ type: 'dispatch_page_command', command: { scope: 'studio', action: 'export', format } }],
    };
  }

  // Zoom / Invert / Mobile Preview Switch
  if (/\bzoom\s*in\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(zoomIn());
    return { reply: 'Zoomed in preview!', spokenReply: 'Zoomed in.', actions: [] };
  }
  if (/\bzoom\s*out\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(zoomOut());
    return { reply: 'Zoomed out preview!', spokenReply: 'Zoomed out.', actions: [] };
  }
  if (/\binvert\b.*\b(?:pdf|resume|color|preview)\b|\b(?:pdf|resume)\s*invert\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(toggleInvertPdfPreview());
    return { reply: 'Toggled PDF color invert!', spokenReply: 'Toggled preview invert.', actions: [] };
  }
  if (/^(?:show|switch\s+to)\s+(?:pdf\s+)?preview\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(setMobileTab('preview'));
    return { reply: 'Showing PDF preview!', spokenReply: 'Showing preview.', actions: [] };
  }
  if (/^(?:show|switch\s+to)\s+(?:code|latex)\s+editor\b/i.test(cleanedLower)) {
    ensureOnStudio();
    dispatch(setMobileTab('edit'));
    return { reply: 'Showing LaTeX code editor!', spokenReply: 'Showing editor.', actions: [] };
  }

  // Open Folder or File (supports natural English, Hinglish, "dot tex", and typeless queries)
  const parsedOpen = parseOpenStudioTarget(cleaned);
  if (parsedOpen) {
    const queryLower = parsedOpen.query.toLowerCase();
    const isRouteKeyword = NON_FILE_NAV_TARGETS.has(queryLower);

    if (parsedOpen.kind === 'folder') {
      const folderRes = resolveExistingFolder(activeDoc, parsedOpen.query);
      if (activeDoc && !folderRes.matched && collectKnownFolders(activeDoc).length > 0) {
        const list = collectKnownFolders(activeDoc).join(', ');
        return {
          reply: `Folder **${parsedOpen.query}** nahi mila. Available folders: ${list}`,
          spokenReply: `Could not find folder ${parsedOpen.query}.`,
          actions: [],
        };
      }
      ensureOnStudio();
      dispatch(setFolderExpanded({ folder: folderRes.path, expanded: true }));
      emitPageCommand({ scope: 'studio', action: 'open_folder', query: folderRes.path });
      dispatch(showToast({ message: `Opened folder "${folderRes.path}"`, variant: 'success' }));
      return {
        reply: `Opened folder **${folderRes.path}/** in LaTeX Studio!`,
        spokenReply: `Opened folder ${folderRes.path}.`,
        actions: [],
      };
    }

    if (parsedOpen.kind === 'file') {
      const fileRes = resolveExistingFile(activeDoc, parsedOpen.query);
      if (activeDoc?.files?.length && !fileRes.matched) {
        const list = activeDoc.files.map((f) => f.path).slice(0, 8).join(', ');
        return {
          reply: `File **${parsedOpen.query}** nahi mili. Available files: ${list}`,
          spokenReply: `Could not find file ${parsedOpen.query}.`,
          actions: [],
        };
      }
      const slash = fileRes.path.lastIndexOf('/');
      if (slash > 0) {
        dispatch(setFolderExpanded({ folder: fileRes.path.slice(0, slash), expanded: true }));
      }
      dispatch(setActiveFilePath(fileRes.path));
      dispatch(setMobileTab('edit'));
      ensureOnStudio({ filePath: fileRes.path });
      emitPageCommand({ scope: 'studio', action: 'open_file', query: fileRes.path });
      dispatch(showToast({ message: `Opened "${fileRes.path}"`, variant: 'success' }));
      return {
        reply: `Opened **${fileRes.path}** in Studio!`,
        spokenReply: `Opened ${fileRes.path}.`,
        actions: [],
      };
    }

    // Typeless "open <name>" -> avoid stealing top-level page nav ("open dashboard", "open settings", etc.)
    const hasExtension = /\.[a-z0-9]{1,8}$/i.test(parsedOpen.query);
    if (!isRouteKeyword && (queryLower !== 'resume' || currentRoute.startsWith('/resume') || hasExtension)) {
      const folderRes = resolveExistingFolder(activeDoc, parsedOpen.query);
      const fileRes = resolveExistingFile(activeDoc, parsedOpen.query);

      if (folderRes.matched && !hasExtension) {
        ensureOnStudio();
        dispatch(setFolderExpanded({ folder: folderRes.path, expanded: true }));
        emitPageCommand({ scope: 'studio', action: 'open_folder', query: folderRes.path });
        dispatch(showToast({ message: `Opened folder "${folderRes.path}"`, variant: 'success' }));
        return {
          reply: `Opened folder **${folderRes.path}/** in LaTeX Studio!`,
          spokenReply: `Opened folder ${folderRes.path}.`,
          actions: [],
        };
      }

      if (fileRes.matched || hasExtension || parsedOpen.query.includes('/')) {
        if (activeDoc?.files?.length && !fileRes.matched) {
          const list = activeDoc.files.map((f) => f.path).slice(0, 8).join(', ');
          return {
            reply: `File **${parsedOpen.query}** nahi mili. Available files: ${list}`,
            spokenReply: `Could not find file ${parsedOpen.query}.`,
            actions: [],
          };
        }
        const slash = fileRes.path.lastIndexOf('/');
        if (slash > 0) {
          dispatch(setFolderExpanded({ folder: fileRes.path.slice(0, slash), expanded: true }));
        }
        dispatch(setActiveFilePath(fileRes.path));
        dispatch(setMobileTab('edit'));
        ensureOnStudio({ filePath: fileRes.path });
        emitPageCommand({ scope: 'studio', action: 'open_file', query: fileRes.path });
        dispatch(showToast({ message: `Opened "${fileRes.path}"`, variant: 'success' }));
        return {
          reply: `Opened **${fileRes.path}** in Studio!`,
          spokenReply: `Opened ${fileRes.path}.`,
          actions: [],
        };
      }
    }
  }

  // Create Folder
  const createFolderMatch =
    cleaned.match(/^(?:create|add|make|new)\s+(?:a\s+|the\s+)?folder\s+(?:named\s+)?(.+)$/i) ??
    cleaned.match(/^(.+?)\s+folder\s+(?:create|add|make|banao)\s*(?:karo|do)?$/i);
  if (createFolderMatch) {
    const folder = normalizeSpokenPathToken(createFolderMatch[1]).replace(/\s+/g, '_');
    ensureOnStudio();
    dispatch(createProjectFolder(folder));
    dispatch(setFolderExpanded({ folder, expanded: true }));
    dispatch(showToast({ message: `Created folder "${folder}"`, variant: 'success' }));
    return {
      reply: `Created folder **${folder}** in LaTeX Studio!`,
      spokenReply: `Created folder ${folder} in Studio.`,
      actions: [{ type: 'studio_file_op', op: 'create_folder', path: folder }],
    };
  }

  // Create File
  const createFileMatch =
    cleaned.match(/^(?:create|add|make|new)\s+(?:a\s+|the\s+)?file\s+(?:named\s+)?(.+)$/i) ??
    cleaned.match(/^(.+?)\s+file\s+(?:create|add|make|banao)\s*(?:karo|do)?$/i);
  if (createFileMatch) {
    const filePath = ensureTexExtension(normalizeSpokenPathToken(createFileMatch[1]).replace(/\s+/g, '_'));
    ensureOnStudio({ filePath });
    dispatch(createProjectFile({ path: filePath, includeInMain: true }));
    dispatch(setActiveFilePath(filePath));
    const slash = filePath.lastIndexOf('/');
    if (slash > 0) {
      dispatch(setFolderExpanded({ folder: filePath.slice(0, slash), expanded: true }));
    }
    dispatch(showToast({ message: `Created "${filePath}"`, variant: 'success' }));
    return {
      reply: `Created **${filePath}** and opened it in Studio!`,
      spokenReply: `Created ${filePath} and opened it in Studio.`,
      actions: [{ type: 'studio_file_op', op: 'create_file', path: filePath, includeInMain: true }],
    };
  }

  // Rename Resume Document Title (check before generic rename!)
  const renameTitleMatch = cleaned.match(
    /^rename\s+(?:this\s+|the\s+|my\s+)?(?:resume|document|project|title)\s+(?:to|as|into)\s+["']?([a-zA-Z0-9_. -]+)["']?$/i,
  );
  if (renameTitleMatch) {
    const newTitle = renameTitleMatch[1].trim();
    dispatch(updateResumeTitle(newTitle));
    dispatch(showToast({ message: `Renamed document to "${newTitle}"`, variant: 'success' }));
    return {
      reply: `Renamed your document title to **${newTitle}**!`,
      spokenReply: `Renamed document to ${newTitle}.`,
      actions: [{ type: 'studio_file_op', op: 'rename_title', path: newTitle }],
    };
  }

  // Rename Folder or File (supports explicit "folder"/"file", Hinglish word order, and typeless targets)
  const parsedRename = parseRenameStudioTarget(cleaned);
  if (parsedRename) {
    const oldClean = normalizeSpokenPathToken(parsedRename.oldQuery);
    const hasExtOrSlash = /\.[a-z0-9]{1,8}$/i.test(oldClean) || /\.[a-z0-9]{1,8}$/i.test(parsedRename.newQuery);
    const folderMatch = resolveExistingFolder(activeDoc, parsedRename.oldQuery);
    const fileMatch = resolveExistingFile(activeDoc, parsedRename.oldQuery);

    const runFolderRename = () => {
      if (activeDoc && !folderMatch.matched && collectKnownFolders(activeDoc).length > 0) {
        return {
          reply: `Folder **${oldClean}** nahi mila. Available folders: ${collectKnownFolders(activeDoc).join(', ')}`,
          spokenReply: `Could not find folder ${oldClean}.`,
          actions: [],
        } satisfies LocalCommandResult;
      }
      const oldFolder = folderMatch.path;
      const newFolder = normalizeSpokenPathToken(parsedRename.newQuery).replace(/\s+/g, '_');
      if (!newFolder || oldFolder === newFolder) return null;
      ensureOnStudio();
      dispatch(renameProjectFolder({ oldFolder, newFolder }));
      dispatch(renameOpenFolderPaths({ oldFolder, newFolder }));
      dispatch(setFolderExpanded({ folder: newFolder, expanded: true }));
      dispatch(showToast({ message: `Renamed folder "${oldFolder}" -> "${newFolder}"`, variant: 'success' }));
      return {
        reply: `Renamed folder **${oldFolder}** to **${newFolder}**!`,
        spokenReply: `Renamed folder ${oldFolder} to ${newFolder}.`,
        actions: [{ type: 'studio_file_op', op: 'rename_folder', path: oldFolder, newPath: newFolder }],
      } satisfies LocalCommandResult;
    };

    const runFileRename = () => {
      if (activeDoc?.files?.length && !fileMatch.matched) {
        const list = activeDoc.files.map((f) => f.path).slice(0, 8).join(', ');
        return {
          reply: `File **${oldClean}** nahi mili. Available files: ${list}`,
          spokenReply: `Could not find file ${oldClean}.`,
          actions: [],
        } satisfies LocalCommandResult;
      }
      const oldPath = fileMatch.path;
      const resolvedNew = resolveNewFilePath(oldPath, parsedRename.newQuery);
      if (!resolvedNew || oldPath === resolvedNew) return null;
      ensureOnStudio({ filePath: resolvedNew });
      dispatch(renameProjectFile({ oldPath, newPath: resolvedNew }));
      dispatch(renameOpenFilePath({ oldPath, newPath: resolvedNew }));
      dispatch(setActiveFilePath(resolvedNew));
      dispatch(showToast({ message: `Renamed "${oldPath}" -> "${resolvedNew}"`, variant: 'success' }));
      return {
        reply: `Renamed **${oldPath}** to **${resolvedNew}**!`,
        spokenReply: `Renamed ${oldPath} to ${resolvedNew}.`,
        actions: [{ type: 'studio_file_op', op: 'rename_file', path: oldPath, newPath: resolvedNew }],
      } satisfies LocalCommandResult;
    };

    if (parsedRename.kind === 'folder') {
      return runFolderRename();
    }
    if (parsedRename.kind === 'file') {
      return runFileRename();
    }
    if (folderMatch.matched && !hasExtOrSlash) {
      return runFolderRename();
    }
    if (fileMatch.matched || hasExtOrSlash || oldClean.includes('/')) {
      return runFileRename();
    }
    return runFileRename();
  }

  // Delete Folder
  const deleteFolderMatch =
    cleaned.match(/^(?:delete|remove)\s+(?:the\s+)?folder\s+(.+)$/i) ??
    cleaned.match(/^(.+?)\s+folder\s+(?:delete|remove|hatao)\s*(?:karo|do)?$/i);
  if (deleteFolderMatch) {
    const folder = resolveExistingFolder(activeDoc, deleteFolderMatch[1]).path;
    ensureOnStudio();
    dispatch(deleteProjectFolder(folder));
    dispatch(
      syncOpenTabsWithProject({
        filePaths: (activeDoc?.files ?? [])
          .filter((f) => !f.path.startsWith(`${folder}/`))
          .map((f) => f.path),
        entryFile: activeDoc?.entryFile || 'resume.tex',
      }),
    );
    dispatch(showToast({ message: `Deleted folder "${folder}"`, variant: 'success' }));
    return {
      reply: `Deleted folder **${folder}** from Studio (say "Undo" anytime to restore).`,
      spokenReply: `Deleted folder ${folder}.`,
      actions: [{ type: 'studio_file_op', op: 'delete_folder', path: folder }],
    };
  }

  // Delete File
  const deleteFileMatch =
    cleaned.match(/^(?:delete|remove)\s+(?:the\s+)?file\s+(.+)$/i) ??
    cleaned.match(/^(.+?)\s+file\s+(?:delete|remove|hatao)\s*(?:karo|do)?$/i);
  if (deleteFileMatch) {
    const filePath = resolveExistingFile(activeDoc, deleteFileMatch[1]).path;
    if (activeDoc?.entryFile && filePath === activeDoc.entryFile) {
      return {
        reply: `Cannot delete entry file **${filePath}** directly — rename it first.`,
        spokenReply: `Cannot delete main entry file ${filePath}.`,
        actions: [],
      };
    }
    ensureOnStudio();
    dispatch(deleteProjectFile(filePath));
    dispatch(closeFileTab({ path: filePath }));
    dispatch(showToast({ message: `Deleted "${filePath}"`, variant: 'success' }));
    return {
      reply: `Deleted **${filePath}** from Studio (say "Undo" anytime to restore).`,
      spokenReply: `Deleted ${filePath}.`,
      actions: [{ type: 'studio_file_op', op: 'delete_file', path: filePath }],
    };
  }

  return null;
}

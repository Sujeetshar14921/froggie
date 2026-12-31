import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/store';
import {
  closeFileTab,
  renameOpenFilePath,
  renameOpenFolderPaths,
  setActiveFilePath,
  setFolderExpanded,
  setSidebarWidthPx,
  showToast,
  toggleFolderExpanded,
} from '@/features/studio/store/editorUiSlice';
import {
  createProjectFile,
  createProjectFolder,
  deleteProjectFile,
  deleteProjectFolder,
  includeFileInEntry,
  renameProjectFile,
  renameProjectFolder,
  setProjectEntryFile,
  updatePhotoUrl,
  upsertProjectImages,
} from '@/features/studio/store/resumeHistorySlice';
import type { ProjectFile } from '@/features/studio/types/resume';
import { cn } from '@/shared/utils/cn';
import { encodeUploadedImageFile, sanitizeImageAssetFileName } from '@/features/studio/utils/imageUpload';
import {
  DEFAULT_ENTRY_FILE,
  ensureTexExtension,
  isAvatarImagePath,
  isFileIncludedInEntry,
  isProjectImageFile,
  normalizeProjectPath,
} from '@/features/studio/utils/latexProject';

interface TreeFolderNode {
  name: string;
  fullPath: string;
  folders: TreeFolderNode[];
  files: ProjectFile[];
}

interface InlineCreateTarget {
  kind: 'file' | 'folder';
  parentFolder: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  kind: 'root' | 'folder' | 'file';
  path: string;
}

function buildFolderTree(
  files: ProjectFile[],
  explicitFolders: string[],
  entryFile: string,
): TreeFolderNode {
  const root: TreeFolderNode = { name: '', fullPath: '', folders: [], files: [] };

  const ensureFolderNode = (folderPath: string): TreeFolderNode => {
    const clean = normalizeProjectPath(folderPath);
    if (!clean) return root;
    const parts = clean.split('/').filter(Boolean);
    let current = root;
    let accum = '';
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let next = current.folders.find((f) => f.fullPath === accum);
      if (!next) {
        next = { name: part, fullPath: accum, folders: [], files: [] };
        current.folders.push(next);
      }
      current = next;
    }
    return current;
  };

  for (const folder of explicitFolders) {
    ensureFolderNode(folder);
  }

  for (const file of files) {
    const norm = normalizeProjectPath(file.path);
    const slashIdx = norm.lastIndexOf('/');
    if (slashIdx < 0) {
      root.files.push(file);
    } else {
      const parent = ensureFolderNode(norm.slice(0, slashIdx));
      parent.files.push(file);
    }
  }

  const sortTree = (node: TreeFolderNode) => {
    node.folders.sort((a, b) => a.name.localeCompare(b.name));
    node.files.sort((a, b) => {
      if (a.path === entryFile) return -1;
      if (b.path === entryFile) return 1;
      return a.path.localeCompare(b.path);
    });
    node.folders.forEach(sortTree);
  };

  sortTree(root);
  return root;
}

export const ProjectSidebar = memo(function ProjectSidebar({
  mobileOpen = false,
  onCloseMobile,
}: {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
} = {}) {
  const dispatch = useAppDispatch();
  const { activeFilePath, expandedFolders, sidebarWidthPx } = useAppSelector(
    (state) => state.editorUi,
  );
  const present = useAppSelector((state) => state.resumeHistory.present);

  const asideRef = useRef<HTMLElement>(null);
  const [draggingResize, setDraggingResize] = useState(false);

  useEffect(() => {
    if (!draggingResize) return;

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const handleMouseMove = (event: MouseEvent) => {
      if (!asideRef.current) return;
      const rect = asideRef.current.getBoundingClientRect();
      dispatch(setSidebarWidthPx(event.clientX - rect.left));
    };

    const handleMouseUp = () => setDraggingResize(false);

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingResize, dispatch]);

  const files = useMemo(() => present.files ?? [], [present.files]);
  const folders = useMemo(
    () => (Array.isArray(present.folders) ? present.folders : []),
    [present.folders],
  );
  const entryFile = present.entryFile || DEFAULT_ENTRY_FILE;

  const tree = useMemo(() => buildFolderTree(files, folders, entryFile), [files, folders, entryFile]);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetFolderRef = useRef<string>('assets');
  const [isDraggingImages, setIsDraggingImages] = useState(false);

  const [inlineCreate, setInlineCreate] = useState<InlineCreateTarget | null>(null);
  const [inlineCreateDraft, setInlineCreateDraft] = useState('');

  const [renamingTarget, setRenamingTarget] = useState<{
    kind: 'file' | 'folder';
    path: string;
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
    };
  }, [contextMenu]);

  const startInlineCreate = (kind: 'file' | 'folder', parentFolder: string) => {
    setRenamingTarget(null);
    setContextMenu(null);
    setInlineCreate({ kind, parentFolder: normalizeProjectPath(parentFolder) });
    setInlineCreateDraft('');
    if (parentFolder) {
      dispatch(setFolderExpanded({ folder: parentFolder, expanded: true }));
    }
  };

  const commitInlineCreate = () => {
    if (!inlineCreate) return;
    const cleaned = normalizeProjectPath(inlineCreateDraft);
    const targetKind = inlineCreate.kind;
    const parentFolder = inlineCreate.parentFolder;
    setInlineCreate(null);
    setInlineCreateDraft('');

    if (!cleaned) return;

    if (targetKind === 'file') {
      const targetPath =
        cleaned.includes('/') || !parentFolder ? cleaned : `${parentFolder}/${cleaned}`;
      const finalPath = /\.(tex|cls|sty|bib)$/i.test(targetPath)
        ? targetPath
        : `${targetPath}.tex`;
      dispatch(
        createProjectFile({
          path: finalPath,
          includeInMain: true,
        }),
      );
      dispatch(setActiveFilePath(finalPath));
      if (finalPath.includes('/')) {
        dispatch(
          setFolderExpanded({
            folder: finalPath.slice(0, finalPath.lastIndexOf('/')),
            expanded: true,
          }),
        );
      }
      dispatch(showToast({ message: `Created ${finalPath}` }));
    } else {
      const targetFolder =
        cleaned.includes('/') || !parentFolder ? cleaned : `${parentFolder}/${cleaned}`;
      dispatch(createProjectFolder(targetFolder));
      dispatch(setFolderExpanded({ folder: targetFolder, expanded: true }));
      dispatch(showToast({ message: `Created folder ${targetFolder}/` }));
    }
  };

  const startRename = (kind: 'file' | 'folder', path: string, initialLabel: string) => {
    setInlineCreate(null);
    setContextMenu(null);
    setRenamingTarget({ kind, path });
    setRenameDraft(initialLabel);
  };

  const commitRename = () => {
    if (!renamingTarget) return;
    const target = renamingTarget;
    const trimmed = normalizeProjectPath(renameDraft);
    setRenamingTarget(null);
    if (!trimmed) return;

    if (target.kind === 'file') {
      const oldPath = target.path;
      const slashIdx = oldPath.lastIndexOf('/');
      const nextPath =
        trimmed.includes('/') || slashIdx < 0
          ? trimmed
          : `${oldPath.slice(0, slashIdx)}/${trimmed}`;
      const finalPath = ensureTexExtension(nextPath);
      if (finalPath !== oldPath) {
        dispatch(renameProjectFile({ oldPath, newPath: finalPath }));
        dispatch(renameOpenFilePath({ oldPath, newPath: finalPath }));
        dispatch(showToast({ message: `Renamed to ${finalPath}` }));
      }
    } else {
      const oldFolder = target.path;
      const slashIdx = oldFolder.lastIndexOf('/');
      const nextFolder =
        trimmed.includes('/') || slashIdx < 0
          ? trimmed
          : `${oldFolder.slice(0, slashIdx)}/${trimmed}`;
      if (nextFolder !== oldFolder) {
        dispatch(renameProjectFolder({ oldFolder, newFolder: nextFolder }));
        dispatch(renameOpenFolderPaths({ oldFolder, newFolder: nextFolder }));
        dispatch(setFolderExpanded({ folder: nextFolder, expanded: true }));
        dispatch(showToast({ message: `Renamed folder to ${nextFolder}/` }));
      }
    }
  };

  const uploadImageFiles = async (selectedFiles: File[], targetFolder = 'assets') => {
    const imageCandidates = selectedFiles.filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name),
    );
    if (imageCandidates.length === 0) {
      dispatch(
        showToast({
          message: 'Please choose PNG, JPG, WebP, or GIF image files.',
          variant: 'error',
        }),
      );
      return;
    }

    const cleanFolder = normalizeProjectPath(targetFolder) || 'assets';
    const uploadedItems: Array<{ path: string; content: string }> = [];
    const errors: string[] = [];

    for (const file of imageCandidates) {
      try {
        const cleanName = sanitizeImageAssetFileName(file.name);
        const destPath = `${cleanFolder}/${cleanName}`;
        const content = await encodeUploadedImageFile(file, {
          isAvatar: isAvatarImagePath(destPath),
        });
        uploadedItems.push({ path: destPath, content });
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed "${file.name}".`);
      }
    }

    if (uploadedItems.length > 0) {
      dispatch(upsertProjectImages(uploadedItems));
      dispatch(setFolderExpanded({ folder: cleanFolder, expanded: true }));
      const avatarItems = uploadedItems.filter((it) => isAvatarImagePath(it.path));
      const manualItems = uploadedItems.filter((it) => !isAvatarImagePath(it.path));
      const focusItem = manualItems[0] ?? uploadedItems[0];
      dispatch(setActiveFilePath(focusItem.path));

      const summaryParts: string[] = [];
      if (avatarItems.length > 0) {
        summaryParts.push(
          `${avatarItems[avatarItems.length - 1].path.split('/').pop()} → template profile pic`,
        );
      }
      if (manualItems.length > 0) {
        const firstManualName = manualItems[0].path.split('/').pop() ?? manualItems[0].path;
        summaryParts.push(
          manualItems.length === 1
            ? `${firstManualName} → use \\includegraphics{${firstManualName}}`
            : `${manualItems.length} manual images in ${cleanFolder}/`,
        );
      }
      dispatch(
        showToast({
          message: `Uploaded ${uploadedItems.length} image${uploadedItems.length === 1 ? '' : 's'}: ${summaryParts.join(' • ')}`,
          variant: 'success',
        }),
      );
    }

    if (errors.length > 0 && uploadedItems.length === 0) {
      dispatch(showToast({ message: errors[0], variant: 'error' }));
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;
    await uploadImageFiles(fileList, uploadTargetFolderRef.current || 'assets');
  };

  const renderInlineCreateRow = (parentFolder: string, depth: number) => {
    if (!inlineCreate || inlineCreate.parentFolder !== parentFolder) return null;
    const isFolder = inlineCreate.kind === 'folder';

    return (
      <li
        key={`inline-create:${parentFolder}:${inlineCreate.kind}`}
        role="treeitem"
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        className="flex items-center gap-1.5 pr-1.5 py-1 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container"
      >
        <span
          className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary shrink-0"
          aria-hidden="true"
        >
          {isFolder ? 'folder' : 'description'}
        </span>
        <input
          type="text"
          autoFocus
          aria-label={isFolder ? 'Inline new folder name' : 'Inline new file name'}
          placeholder={isFolder ? 'folder_name' : 'filename.tex'}
          value={inlineCreateDraft}
          onChange={(e) => setInlineCreateDraft(e.target.value)}
          onBlur={commitInlineCreate}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitInlineCreate();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setInlineCreate(null);
              setInlineCreateDraft('');
            }
          }}
          className="w-full min-w-0 rounded border border-light-primary dark:border-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-1.5 py-0.5 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface focus:outline-none"
        />
      </li>
    );
  };

  const renderFileRow = (file: ProjectFile, depth: number) => {
    const fileName = file.path.split('/').pop() ?? file.path;
    const isActive = normalizeProjectPath(activeFilePath) === normalizeProjectPath(file.path);
    const isEntry = file.path === entryFile;
    const isImage = isProjectImageFile(file);
    const isAvatar = isImage && isAvatarImagePath(file.path);
    const isSupportAsset = isImage || /\.(cls|sty|bib|bst|cfg|def|lco|ldf)$/i.test(file.path);
    const isIncluded = isSupportAsset || isFileIncludedInEntry(files, file.path, entryFile);
    const isRenaming =
      renamingTarget?.kind === 'file' && renamingTarget.path === file.path;

    return (
      <li
        key={file.path}
        role="treeitem"
        aria-selected={isActive}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={() => {
          if (!isRenaming) {
            dispatch(setActiveFilePath(file.path));
            onCloseMobile?.();
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({ x: e.clientX, y: e.clientY, kind: 'file', path: file.path });
        }}
        className={cn(
          'group flex items-center justify-between gap-gutter-xs pr-gutter-xs py-1.5 rounded cursor-pointer transition-colors duration-state-change',
          isActive
            ? 'bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-medium'
            : 'text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container',
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span
            className={cn(
              'material-symbols-outlined text-[16px] shrink-0',
              isEntry
                ? 'text-light-primary dark:text-dark-primary'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
            )}
            aria-hidden="true"
          >
            {isEntry ? 'article' : isImage ? 'image' : 'description'}
          </span>

          {isRenaming ? (
            <input
              type="text"
              autoFocus
              aria-label={`Rename ${file.path}`}
              value={renameDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === 'Escape') {
                  setRenamingTarget(null);
                }
              }}
              className="w-full min-w-0 rounded border border-light-primary dark:border-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container px-1.5 py-0.5 font-mono text-[12px] focus:outline-none"
            />
          ) : (
            <span className="font-mono text-[12px] truncate">{fileName}</span>
          )}

          {isEntry && !isRenaming ? (
            <span className="px-1 py-0.2 rounded bg-light-primary/15 text-light-primary dark:bg-dark-primary/20 dark:text-dark-primary font-label text-[10px] shrink-0">
              {entryFile === 'main.tex' ? 'main' : 'entry'}
            </span>
          ) : isAvatar && !isRenaming ? (
            <span
              title="Automatically used as template profile pic"
              className="px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-label text-[10px] shrink-0"
            >
              profile
            </span>
          ) : null}
        </div>

        {!isRenaming ? (
          <div className="flex items-center gap-0.5 shrink-0">
            {isImage ? (
              <button
                type="button"
                aria-label={`Copy includegraphics for ${fileName}`}
                title={`Copy \\includegraphics[width=0.25\\textwidth]{${file.path}}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const snippet = `\\includegraphics[width=0.25\\textwidth]{${file.path}}`;
                  void navigator.clipboard?.writeText(snippet);
                  dispatch(showToast({ message: `Copied \\includegraphics for ${fileName}` }));
                }}
                className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  content_copy
                </span>
              </button>
            ) : null}

            {!isIncluded && !isEntry ? (
              <button
                type="button"
                title={`Include \\input{${file.path.replace(/\.tex$/, '')}} in ${entryFile}`}
                aria-label={`Include ${fileName} in ${entryFile}`}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch(includeFileInEntry(file.path));
                  dispatch(showToast({ message: `Linked ${fileName} in ${entryFile}` }));
                }}
                className="w-5 h-5 rounded flex items-center justify-center text-warning hover:bg-warning-container/40"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  link_off
                </span>
              </button>
            ) : null}

            <button
              type="button"
              aria-label={`Rename ${fileName}`}
              title={`Rename ${fileName}`}
              onClick={(e) => {
                e.stopPropagation();
                startRename('file', file.path, fileName);
              }}
              className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                edit
              </span>
            </button>

            {!isEntry ? (
              <button
                type="button"
                aria-label={`Delete ${fileName}`}
                title={`Delete ${fileName}`}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch(deleteProjectFile(file.path));
                  dispatch(closeFileTab({ path: file.path, entryFile }));
                  dispatch(showToast({ message: `Deleted ${fileName}` }));
                }}
                className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/50"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  delete
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  };

  const renderFolderNode = (node: TreeFolderNode, depth: number) => {
    const isExpanded = expandedFolders.includes(node.fullPath);
    const isRenaming =
      renamingTarget?.kind === 'folder' && renamingTarget.path === node.fullPath;

    return (
      <li key={`folder:${node.fullPath}`} role="treeitem" aria-expanded={isExpanded}>
        <div
          style={{ paddingLeft: `${depth * 12 + 4}px` }}
          onClick={() => {
            if (!isRenaming) {
              dispatch(toggleFolderExpanded(node.fullPath));
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({ x: e.clientX, y: e.clientY, kind: 'folder', path: node.fullPath });
          }}
          className="group flex items-center justify-between gap-gutter-xs pr-gutter-xs py-1.5 rounded cursor-pointer text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
        >
          <div className="flex items-center gap-1 min-w-0 flex-1">
            <span
              className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              {isExpanded ? 'expand_more' : 'chevron_right'}
            </span>
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary shrink-0"
              aria-hidden="true"
            >
              {isExpanded ? 'folder_open' : 'folder'}
            </span>

            {isRenaming ? (
              <input
                type="text"
                autoFocus
                aria-label={`Rename folder ${node.name}`}
                value={renameDraft}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRenameDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitRename();
                  } else if (e.key === 'Escape') {
                    setRenamingTarget(null);
                  }
                }}
                className="w-full min-w-0 rounded border border-light-primary dark:border-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container px-1.5 py-0.5 font-mono text-[12px] focus:outline-none"
              />
            ) : (
              <span className="font-mono text-[12px] font-medium truncate">{node.name}</span>
            )}
          </div>

          {!isRenaming ? (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label={`New file inside ${node.name}`}
                title={`New file inside ${node.name}/`}
                onClick={(e) => {
                  e.stopPropagation();
                  startInlineCreate('file', node.fullPath);
                }}
                className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  note_add
                </span>
              </button>
              <button
                type="button"
                aria-label={`New subfolder inside ${node.name}`}
                title={`New folder inside ${node.name}/`}
                onClick={(e) => {
                  e.stopPropagation();
                  startInlineCreate('folder', node.fullPath);
                }}
                className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  create_new_folder
                </span>
              </button>
              <button
                type="button"
                aria-label={`Rename folder ${node.name}`}
                title={`Rename ${node.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  startRename('folder', node.fullPath, node.name);
                }}
                className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  edit
                </span>
              </button>
              <button
                type="button"
                aria-label={`Delete folder ${node.name}`}
                title={`Delete folder ${node.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch(deleteProjectFolder(node.fullPath));
                  if (activeFilePath.startsWith(`${node.fullPath}/`)) {
                    dispatch(setActiveFilePath(entryFile));
                  }
                  dispatch(showToast({ message: `Deleted ${node.fullPath}/` }));
                }}
                className="opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 w-6 h-6 lg:w-5 lg:h-5 rounded flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/50"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  delete
                </span>
              </button>
            </div>
          ) : null}
        </div>

        {isExpanded ? (
          <ul role="group" className="flex flex-col gap-0.5 mt-0.5">
            {renderInlineCreateRow(node.fullPath, depth + 1)}
            {node.folders.map((sub) => renderFolderNode(sub, depth + 1))}
            {node.files.map((file) => renderFileRow(file, depth + 1))}
          </ul>
        ) : null}
      </li>
    );
  };

  // Resolve active folder when creating via header toolbar icons
  const getToolbarTargetFolder = () => {
    const cleanActive = normalizeProjectPath(activeFilePath);
    const slashIdx = cleanActive.lastIndexOf('/');
    return slashIdx > 0 ? cleanActive.slice(0, slashIdx) : '';
  };

  return (
    <>
      {mobileOpen ? (
        <div
          aria-hidden="true"
          onClick={() => onCloseMobile?.()}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      <aside
        ref={asideRef}
        style={mobileOpen ? undefined : { width: `${sidebarWidthPx}px` }}
        className={cn(
          'shrink-0 border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex-col overflow-hidden',
          mobileOpen
            ? 'flex fixed inset-y-0 left-0 z-50 w-[min(86vw,320px)] h-dvh shadow-2xl lg:relative lg:z-auto lg:h-full lg:shadow-none'
            : 'hidden lg:flex h-full min-h-0 relative',
        )}
      >
        {/* Top Project File Tree Header Icons */}
        <div className="shrink-0 px-gutter-md py-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
            Project Files
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="New .tex file inline"
              aria-label="New file"
              onClick={() => startInlineCreate('file', getToolbarTargetFolder())}
              className="w-8 h-8 lg:w-7 lg:h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-primary dark:hover:text-dark-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                note_add
              </span>
            </button>
            <button
              type="button"
              title="New folder inline"
              aria-label="New folder"
              onClick={() => startInlineCreate('folder', '')}
              className="w-8 h-8 lg:w-7 lg:h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-primary dark:hover:text-dark-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                create_new_folder
              </span>
            </button>
            <button
              type="button"
              title="Upload images (multiple allowed: avatar.jpg/png = template profile pic; other names = manual \includegraphics)"
              aria-label="Upload images"
              onClick={() => {
                uploadTargetFolderRef.current = 'assets';
                photoInputRef.current?.click();
              }}
              className="w-8 h-8 lg:w-7 lg:h-7 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-primary dark:hover:text-dark-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_photo_alternate
              </span>
            </button>
            {mobileOpen ? (
              <button
                type="button"
                aria-label="Close project files drawer"
                onClick={() => onCloseMobile?.()}
                className="lg:hidden w-8 h-8 rounded flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            ) : null}
            <input
              ref={photoInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={(e) => void handlePhotoUpload(e)}
            />
          </div>
        </div>

      {/* Scrollable Project Tree + Assets (supports drag & drop image uploads) */}
      <div
        data-testid="sidebar-scroll-region"
        className={cn(
          'flex-1 min-h-0 overflow-y-auto overscroll-contain p-gutter-sm flex flex-col gap-gutter-md transition-colors',
          isDraggingImages &&
            'bg-light-primary/5 dark:bg-dark-primary/10 ring-1 ring-inset ring-light-primary dark:ring-dark-primary',
        )}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            setIsDraggingImages(true);
          }
        }}
        onDragLeave={() => setIsDraggingImages(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingImages(false);
          const dropped = Array.from(e.dataTransfer.files ?? []);
          if (dropped.length > 0) {
            void uploadImageFiles(dropped, 'assets');
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY, kind: 'root', path: '' });
        }}
      >
        <ul role="tree" aria-label="LaTeX project files" className="flex flex-col gap-0.5">
          {tree.files.map((file) => renderFileRow(file, 0))}
          {renderInlineCreateRow('', 0)}
          {tree.folders.map((folder) => renderFolderNode(folder, 0))}
        </ul>

        {/* Legacy / Imported Portrait Asset Fallback Row (only if no avatar.* file is already in project tree) */}
        {present.data.personal.photoUrl && !files.some((f) => isAvatarImagePath(f.path)) ? (
          <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-gutter-sm py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={present.data.personal.photoUrl}
                alt="Profile asset"
                className="w-6 h-6 rounded-full object-cover border border-light-outline-variant shrink-0"
              />
              <span className="font-mono text-[11px] truncate text-light-on-surface dark:text-dark-on-surface">
                assets/avatar.jpg
              </span>
            </div>
            <button
              type="button"
              aria-label="Remove portrait asset"
              title="Remove photo"
              onClick={() => {
                dispatch(updatePhotoUrl(''));
                dispatch(showToast({ message: 'Removed portrait asset' }));
              }}
              className="w-5 h-5 rounded flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/50"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                delete
              </span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Right-Click File Tree Context Menu */}
      {contextMenu ? (
        <div
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-44 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-lg py-1 font-label text-label-md"
        >
          {contextMenu.kind === 'folder' || contextMenu.kind === 'root' ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => startInlineCreate('file', contextMenu.path)}
                className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  note_add
                </span>
                <span>New File</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => startInlineCreate('folder', contextMenu.path)}
                className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  create_new_folder
                </span>
                <span>New Folder</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  uploadTargetFolderRef.current = contextMenu.path || 'assets';
                  setContextMenu(null);
                  photoInputRef.current?.click();
                }}
                className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  add_photo_alternate
                </span>
                <span>Upload Images</span>
              </button>
            </>
          ) : null}

          {contextMenu.kind !== 'root' ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  startRename(
                    contextMenu.kind === 'folder' ? 'folder' : 'file',
                    contextMenu.path,
                    contextMenu.path.split('/').pop() ?? contextMenu.path,
                  )
                }
                className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  edit
                </span>
                <span>Rename</span>
              </button>

              {contextMenu.path !== entryFile &&
              contextMenu.kind === 'file' &&
              /\.tex$/i.test(contextMenu.path) ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetPath = contextMenu.path;
                    setContextMenu(null);
                    dispatch(setProjectEntryFile(targetPath));
                    dispatch(showToast({ message: `Set ${targetPath} as main entry file`, variant: 'success' }));
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    star
                  </span>
                  <span>Set as Main File</span>
                </button>
              ) : null}

              {contextMenu.path !== entryFile ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const targetPath = contextMenu.path;
                    const targetKind = contextMenu.kind;
                    setContextMenu(null);
                    if (targetKind === 'folder') {
                      dispatch(deleteProjectFolder(targetPath));
                      if (activeFilePath.startsWith(`${targetPath}/`)) {
                        dispatch(setActiveFilePath(entryFile));
                      }
                      dispatch(showToast({ message: `Deleted ${targetPath}/` }));
                    } else {
                      dispatch(deleteProjectFile(targetPath));
                      dispatch(closeFileTab({ path: targetPath, entryFile }));
                      dispatch(showToast({ message: `Deleted ${targetPath}` }));
                    }
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 text-light-error dark:text-dark-error hover:bg-light-error-container/40"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    delete
                  </span>
                  <span>Delete</span>
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {/* Stretchable / Resizable Sidebar Edge Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize project sidebar"
        aria-valuemin={190}
        aria-valuemax={460}
        aria-valuenow={sidebarWidthPx}
        tabIndex={0}
        onMouseDown={(e) => {
          e.preventDefault();
          setDraggingResize(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            dispatch(setSidebarWidthPx(sidebarWidthPx + 16));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            dispatch(setSidebarWidthPx(sidebarWidthPx - 16));
          }
        }}
        className={cn(
          'hidden lg:flex absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize items-center justify-center transition-colors duration-state-change focus:outline-none z-20',
          draggingResize
            ? 'bg-light-primary dark:bg-dark-primary'
            : 'hover:bg-light-primary/60 dark:hover:bg-dark-primary/60',
        )}
      >
        <div className="w-0.5 h-8 rounded-full bg-light-outline/60 dark:bg-dark-outline/60" />
      </div>
    </aside>
    </>
  );
});

import type { NavigateFunction } from 'react-router-dom';
import type { AppDispatch } from '@/app/store';
import {
  closeFileTab,
  renameOpenFilePath,
  renameOpenFolderPaths,
  setActiveFilePath,
  setFolderExpanded,
  setTheme,
  showToast,
} from '@/features/studio/store/editorUiSlice';
import {
  applyAiLatexReplacement,
  createProjectFile,
  createProjectFolder,
  deleteProjectFile,
  deleteProjectFolder,
  hydrateResume,
  renameProjectFile,
  renameProjectFolder,
  updateResumeTitle,
} from '@/features/studio/store/resumeHistorySlice';
import { ensureTexExtension, normalizeProjectPath } from '@/features/studio/utils/latexProject';
import { baseApi } from '@/shared/api/baseApi';
import { emitPageCommand, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import type { CopilotClientAction } from '../types';

/**
 * Dedicated executor translating Copilot backend actions into React Router navigation,
 * Redux document hydration, theme toggles, Studio file/folder/compile actions, and cache refreshes.
 */
export function executeCopilotClientActions(params: {
  actions: CopilotClientAction[];
  dispatch: AppDispatch;
  navigate: NavigateFunction;
  activeDocumentId?: string;
  currentRoute?: string;
}): void {
  const { actions, dispatch, navigate, activeDocumentId, currentRoute } = params;

  for (const action of actions) {
    switch (action.type) {
      case 'invalidate_tags': {
        dispatch(baseApi.util.invalidateTags(action.tags));
        break;
      }
      case 'navigate':
      case 'open_document':
      case 'start_interview': {
        navigate(action.route);
        break;
      }
      case 'hydrate_document': {
        dispatch(hydrateResume(action.document));
        break;
      }
      case 'set_theme': {
        dispatch(setTheme(action.theme));
        break;
      }
      case 'dispatch_page_command': {
        emitPageCommand(action.command as FroggiePageCommand);
        break;
      }
      case 'studio_compile': {
        if (currentRoute?.startsWith('/resume')) {
          window.dispatchEvent(new CustomEvent('froggie:compile-latex'));
        } else {
          const target = action.documentId
            ? `/resume?id=${encodeURIComponent(action.documentId)}&compile=1`
            : '/resume?compile=1';
          navigate(target);
        }
        break;
      }
      case 'studio_file_op': {
        const cleanPath = action.path ? normalizeProjectPath(action.path) : '';
        const cleanNew = action.newPath ? normalizeProjectPath(action.newPath) : '';

        if (action.op === 'create_folder' && cleanPath) {
          dispatch(createProjectFolder(cleanPath));
          dispatch(setFolderExpanded({ folder: cleanPath, expanded: true }));
        } else if (action.op === 'create_file' && cleanPath) {
          const finalPath = ensureTexExtension(cleanPath);
          dispatch(
            createProjectFile({
              path: finalPath,
              content: action.content,
              includeInMain: action.includeInMain ?? true,
            }),
          );
          dispatch(setActiveFilePath(finalPath));
        } else if (action.op === 'rename_file' && cleanPath && cleanNew) {
          const finalNew = ensureTexExtension(cleanNew);
          dispatch(renameProjectFile({ oldPath: cleanPath, newPath: finalNew }));
          dispatch(renameOpenFilePath({ oldPath: cleanPath, newPath: finalNew }));
        } else if (action.op === 'rename_folder' && cleanPath && cleanNew) {
          dispatch(renameProjectFolder({ oldFolder: cleanPath, newFolder: cleanNew }));
          dispatch(renameOpenFolderPaths({ oldFolder: cleanPath, newFolder: cleanNew }));
          dispatch(setFolderExpanded({ folder: cleanNew, expanded: true }));
        } else if (action.op === 'delete_file' && cleanPath) {
          dispatch(deleteProjectFile(cleanPath));
          dispatch(closeFileTab({ path: cleanPath }));
        } else if (action.op === 'delete_folder' && cleanPath) {
          dispatch(deleteProjectFolder(cleanPath));
        } else if (action.op === 'rename_title' && (cleanNew || cleanPath)) {
          dispatch(updateResumeTitle(cleanNew || cleanPath));
        }
        break;
      }
      case 'apply_latex_fix': {
        if (!action.documentId || !activeDocumentId || action.documentId === activeDocumentId) {
          dispatch(
            applyAiLatexReplacement({
              path: action.filePath,
              fixedContent: action.fixedSource,
            }),
          );
          dispatch(
            showToast({
              message: `Copilot applied LaTeX fix: ${action.summary}`,
              variant: 'success',
            }),
          );
        }
        break;
      }
      case 'show_toast': {
        dispatch(
          showToast({
            message: action.message,
            variant: action.tone === 'warning' ? 'warning' : 'success',
          }),
        );
        break;
      }
    }
  }
}

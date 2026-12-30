import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type {
  AutosaveState,
  ExportFormat,
  ThemeMode,
  ToastMessage,
} from '@/features/studio/types/resume';
import { DEFAULT_ENTRY_FILE, normalizeProjectPath } from '@/features/studio/utils/latexProject';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';

const THEME_STORAGE_KEY = STORAGE_KEYS.theme;
const INVERT_PDF_STORAGE_KEY = STORAGE_KEYS.invertPdf;

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

function getInitialInvertPdf(): boolean {
  try {
    return localStorage.getItem(INVERT_PDF_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export interface ScrollToLineRequest {
  filePath: string;
  line: number;
  seq: number;
}

export interface EditorUiState {
  theme: ThemeMode;
  invertPdfPreview: boolean;
  activeFilePath: string;
  openFilePaths: string[];
  expandedFolders: string[];
  scrollToLineRequest: ScrollToLineRequest | null;
  mobileTab: 'edit' | 'preview';
  zoom: number;
  sidebarWidthPx: number;
  previewPaneWidthPct: number;
  guestModalOpen: boolean;
  pendingExportFormat: ExportFormat | null;
  autosaveState: AutosaveState;
  lastSavedAt: string | null;
  isRefreshingPreview: boolean;
  toast: ToastMessage | null;
}

const initialState: EditorUiState = {
  theme: getInitialTheme(),
  invertPdfPreview: getInitialInvertPdf(),
  activeFilePath: DEFAULT_ENTRY_FILE,
  openFilePaths: [DEFAULT_ENTRY_FILE],
  expandedFolders: ['sections', 'assets'],
  scrollToLineRequest: null,
  mobileTab: 'edit',
  zoom: 90,
  sidebarWidthPx: 256,
  previewPaneWidthPct: 46,
  guestModalOpen: false,
  pendingExportFormat: null,
  autosaveState: 'saved',
  lastSavedAt: new Date(Date.now() - 2000).toISOString(),
  isRefreshingPreview: false,
  toast: null,
};

const editorUiSlice = createSlice({
  name: 'editorUi',
  initialState,
  reducers: {
    toggleTheme(state) {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, state.theme);
      } catch {
        // Ignore storage write errors
      }
    },
    setTheme(state, action: PayloadAction<'light' | 'dark'>) {
      state.theme = action.payload;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, state.theme);
      } catch {
        // Ignore storage write errors
      }
    },
    toggleInvertPdfPreview(state) {
      state.invertPdfPreview = !state.invertPdfPreview;
      try {
        localStorage.setItem(INVERT_PDF_STORAGE_KEY, String(state.invertPdfPreview));
      } catch {
        // Ignore storage write errors
      }
    },
    setActiveFilePath(state, action: PayloadAction<string>) {
      const nextPath = normalizeProjectPath(action.payload) || DEFAULT_ENTRY_FILE;
      state.activeFilePath = nextPath;
      if (!state.openFilePaths.includes(nextPath)) {
        state.openFilePaths.push(nextPath);
      }
    },
    setOpenFilePaths(state, action: PayloadAction<string[]>) {
      const unique = Array.from(
        new Set(action.payload.map((p) => normalizeProjectPath(p)).filter(Boolean)),
      );
      state.openFilePaths =
        unique.length > 0 ? unique : [state.activeFilePath || DEFAULT_ENTRY_FILE];
      if (!state.openFilePaths.includes(state.activeFilePath)) {
        state.activeFilePath = state.openFilePaths[0];
      }
    },
    resetFileTabs(state, action: PayloadAction<string | undefined>) {
      const entry = normalizeProjectPath(action.payload ?? '') || DEFAULT_ENTRY_FILE;
      state.activeFilePath = entry;
      state.openFilePaths = [entry];
    },
    closeFileTab(state, action: PayloadAction<{ path: string; entryFile?: string }>) {
      const target = normalizeProjectPath(action.payload.path);
      const fallback =
        normalizeProjectPath(action.payload.entryFile ?? '') || DEFAULT_ENTRY_FILE;
      const idx = state.openFilePaths.indexOf(target);
      if (idx === -1) return;
      const remaining = state.openFilePaths.filter((p) => p !== target);
      if (remaining.length === 0) {
        state.openFilePaths = [fallback];
        state.activeFilePath = fallback;
        return;
      }
      state.openFilePaths = remaining;
      if (state.activeFilePath === target) {
        const nextIdx = Math.min(idx, remaining.length - 1);
        state.activeFilePath = remaining[nextIdx];
      }
    },
    renameOpenFilePath(state, action: PayloadAction<{ oldPath: string; newPath: string }>) {
      const oldPath = normalizeProjectPath(action.payload.oldPath);
      const newPath = normalizeProjectPath(action.payload.newPath);
      if (!oldPath || !newPath) return;
      state.openFilePaths = Array.from(
        new Set(state.openFilePaths.map((p) => (p === oldPath ? newPath : p))),
      );
      if (state.activeFilePath === oldPath) {
        state.activeFilePath = newPath;
      }
    },
    renameOpenFolderPaths(state, action: PayloadAction<{ oldFolder: string; newFolder: string }>) {
      const oldFolder = normalizeProjectPath(action.payload.oldFolder);
      const newFolder = normalizeProjectPath(action.payload.newFolder);
      if (!oldFolder || !newFolder) return;
      const prefix = `${oldFolder}/`;
      state.openFilePaths = Array.from(
        new Set(
          state.openFilePaths.map((p) =>
            p.startsWith(prefix) ? `${newFolder}${p.slice(oldFolder.length)}` : p,
          ),
        ),
      );
      if (state.activeFilePath.startsWith(prefix)) {
        state.activeFilePath = `${newFolder}${state.activeFilePath.slice(oldFolder.length)}`;
      }
    },
    syncOpenTabsWithProject(
      state,
      action: PayloadAction<{ filePaths: string[]; entryFile?: string }>,
    ) {
      const validSet = new Set(
        action.payload.filePaths.map((p) => normalizeProjectPath(p)).filter(Boolean),
      );
      if (validSet.size === 0) return;
      const fallback = normalizeProjectPath(action.payload.entryFile ?? '');
      const resolvedFallback = validSet.has(fallback)
        ? fallback
        : (Array.from(validSet)[0] ?? DEFAULT_ENTRY_FILE);
      const filtered = state.openFilePaths.filter((p) => validSet.has(p));
      state.openFilePaths = filtered.length > 0 ? filtered : [resolvedFallback];
      if (!validSet.has(state.activeFilePath) || !state.openFilePaths.includes(state.activeFilePath)) {
        state.activeFilePath = state.openFilePaths[0];
      }
    },
    setFolderExpanded(state, action: PayloadAction<{ folder: string; expanded: boolean }>) {
      const clean = normalizeProjectPath(action.payload.folder);
      if (!clean) return;
      const exists = state.expandedFolders.includes(clean);
      if (action.payload.expanded && !exists) {
        state.expandedFolders.push(clean);
      } else if (!action.payload.expanded && exists) {
        state.expandedFolders = state.expandedFolders.filter((f) => f !== clean);
      }
    },
    toggleFolderExpanded(state, action: PayloadAction<string>) {
      const clean = normalizeProjectPath(action.payload);
      if (!clean) return;
      if (state.expandedFolders.includes(clean)) {
        state.expandedFolders = state.expandedFolders.filter((f) => f !== clean);
      } else {
        state.expandedFolders.push(clean);
      }
    },
    requestJumpToLine(state, action: PayloadAction<{ filePath: string; line: number }>) {
      const nextPath = normalizeProjectPath(action.payload.filePath) || DEFAULT_ENTRY_FILE;
      state.activeFilePath = nextPath;
      if (!state.openFilePaths.includes(nextPath)) {
        state.openFilePaths.push(nextPath);
      }
      state.scrollToLineRequest = {
        filePath: nextPath,
        line: Math.max(1, action.payload.line),
        seq: Date.now(),
      };
    },
    setMobileTab(state, action: PayloadAction<'edit' | 'preview'>) {
      state.mobileTab = action.payload;
    },
    zoomIn(state) {
      state.zoom = Math.min(120, state.zoom + 10);
    },
    zoomOut(state) {
      state.zoom = Math.max(60, state.zoom - 10);
    },
    setSidebarWidthPx(state, action: PayloadAction<number>) {
      state.sidebarWidthPx = Math.min(460, Math.max(190, Math.round(action.payload)));
    },
    setPreviewPaneWidthPct(state, action: PayloadAction<number>) {
      state.previewPaneWidthPct = Math.min(62, Math.max(30, action.payload));
    },
    openGuestModal(state, action: PayloadAction<ExportFormat | null>) {
      state.pendingExportFormat = action.payload;
      state.guestModalOpen = true;
    },
    closeGuestModal(state) {
      state.guestModalOpen = false;
      state.pendingExportFormat = null;
    },
    setAutosaveState(state, action: PayloadAction<AutosaveState>) {
      state.autosaveState = action.payload;
      if (action.payload === 'saved') {
        state.lastSavedAt = new Date().toISOString();
      }
    },
    setRefreshingPreview(state, action: PayloadAction<boolean>) {
      state.isRefreshingPreview = action.payload;
    },
    showToast(
      state,
      action: PayloadAction<{ message: string; variant?: ToastMessage['variant'] }>,
    ) {
      state.toast = {
        id: String(Date.now()),
        message: action.payload.message,
        variant: action.payload.variant ?? 'success',
      };
    },
    clearToast(state) {
      state.toast = null;
    },
  },
});

export const {
  toggleTheme,
  setTheme,
  toggleInvertPdfPreview,
  setActiveFilePath,
  setOpenFilePaths,
  resetFileTabs,
  closeFileTab,
  renameOpenFilePath,
  renameOpenFolderPaths,
  syncOpenTabsWithProject,
  setFolderExpanded,
  toggleFolderExpanded,
  requestJumpToLine,
  setMobileTab,
  zoomIn,
  zoomOut,
  setSidebarWidthPx,
  setPreviewPaneWidthPct,
  openGuestModal,
  closeGuestModal,
  setAutosaveState,
  setRefreshingPreview,
  showToast,
  clearToast,
} = editorUiSlice.actions;

export default editorUiSlice.reducer;

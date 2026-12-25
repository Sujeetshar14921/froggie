import type { DocumentKind } from '../types/resume';

export const RESUME_ENTRY_FILE = 'resume.tex';
export const COVER_LETTER_ENTRY_FILE = 'cover-letter.tex';
export const DEFAULT_ENTRY_FILE = RESUME_ENTRY_FILE;

export const ENTRY_FILE_TO_DOCUMENT_TYPE: Record<string, string> = {
  'resume.tex': 'resume',
  'cover-letter.tex': 'cover-letter',
  'certificate.tex': 'certificate',
};

export function normalizeProjectPath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');
}

export function getEntryFileBasename(entryFile?: string | null): string {
  const clean = normalizeProjectPath(entryFile ?? '');
  const base = clean.split('/').pop()?.toLowerCase() ?? '';
  return base || DEFAULT_ENTRY_FILE;
}

/**
 * Identifies document kind strictly from its main/entry filename:
 * - `resume.tex` (or `cv.tex`) -> `'resume'`
 * - `cover-letter.tex` (or `cover_letter.tex` / `coverletter.tex`) -> `'cover-letter'`
 * - future files like `certificate.tex` -> `'certificate'`
 */
export function resolveDocumentKindFromEntryFile(entryFile?: string | null): DocumentKind {
  const base = getEntryFileBasename(entryFile);
  if (ENTRY_FILE_TO_DOCUMENT_TYPE[base]) {
    return ENTRY_FILE_TO_DOCUMENT_TYPE[base];
  }
  if (/^cover[-_ ]?letter\.tex$/i.test(base)) {
    return 'cover-letter';
  }
  if (/^(?:resume|cv)\.tex$/i.test(base)) {
    return 'resume';
  }
  if (/^certificate\.tex$/i.test(base)) {
    return 'certificate';
  }
  const stem = base.replace(/\.(tex|cls|sty|bib)$/i, '').trim();
  return stem || 'resume';
}

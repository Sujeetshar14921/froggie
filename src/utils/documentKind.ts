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
    .replace(/\/{2,}/g, '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/\/\.\//g, '/')
    .replace(/^\/+|\/+$/g, '');
}

export function getEntryFileBasename(entryFile?: string | null): string {
  const clean = normalizeProjectPath(entryFile ?? '');
  const base = clean.split('/').pop()?.toLowerCase() ?? '';
  return base || DEFAULT_ENTRY_FILE;
}

export function getRequiredEntryFileForKind(kind: DocumentKind): string {
  return kind === 'cover-letter' ? COVER_LETTER_ENTRY_FILE : RESUME_ENTRY_FILE;
}

/**
 * Mandatory check: a Resume template can only be applied when the main entry file is `resume.tex`,
 * and a Cover Letter template only when the main entry file is `cover-letter.tex`.
 */
export function canApplyTemplateToEntryFile(
  entryFile: string | null | undefined,
  templateKind: DocumentKind,
): boolean {
  const base = getEntryFileBasename(entryFile);
  if (templateKind === 'cover-letter') {
    return base === COVER_LETTER_ENTRY_FILE;
  }
  if (templateKind === 'resume') {
    return base === RESUME_ENTRY_FILE;
  }
  return false;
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
  if (/cover[-_ ]?letter|coverletter|^(?:cover|letter)\.tex$/i.test(base)) {
    return 'cover-letter';
  }
  if (/(?:^|[-_ ])(?:resume|cv)(?:[-_ .]|$)/i.test(base)) {
    return 'resume';
  }
  if (/certificate/i.test(base)) {
    return 'certificate';
  }
  const stem = base.replace(/\.(tex|cls|sty|bib)$/i, '').trim();
  return stem || 'resume';
}

export function inferDocumentKind(options: {
  entryFile?: string | null;
  title?: string | null;
  latexContent?: string | null;
  storedKind?: string | null;
}): DocumentKind {
  const fileKind = resolveDocumentKindFromEntryFile(options.entryFile);
  if (fileKind === 'resume' || fileKind === 'cover-letter' || fileKind === 'certificate') {
    return fileKind;
  }

  const title = (options.title ?? '').trim();
  if (/cover[-_ ]?letter|coverletter|\bletter\b/i.test(title)) {
    return 'cover-letter';
  }
  if (/\b(?:resume|cv)\b|_[cv]|resume_|_resume/i.test(title)) {
    return 'resume';
  }
  if (/\bcertificate\b/i.test(title)) {
    return 'certificate';
  }

  const content = (options.latexContent ?? '').slice(0, 12000);
  if (
    /\\documentclass(?:\[[^\]]*\])?\{(?:letter|moderncvletter|scrlttr2)\}|\\begin\{letter\}|\\opening\{|\\makelettertitle|\\recipient\{/i.test(
      content,
    ) ||
    (/\b(?:Dear\s+Hiring|To\s+Whom\s+It\s+May\s+Concern|Sincerely,)\b/i.test(content) &&
      !/\\section\*?\{(?:Work\s+)?(?:Experience|Education|Skills|Projects)\}/i.test(content))
  ) {
    return 'cover-letter';
  }
  if (
    /\\section\*?\{(?:Summary|Objective|Experience|Work\s+Experience|Education|Projects|Skills|Technical\s+Skills|Certifications)\}|\\resumeSubheading|\\cventry|\\cvitem|\\makecvtitle/i.test(
      content,
    )
  ) {
    return 'resume';
  }

  const stored = (options.storedKind ?? '').trim().toLowerCase();
  if (stored === 'resume' || stored === 'cover-letter' || stored === 'certificate') {
    return stored;
  }

  return fileKind;
}

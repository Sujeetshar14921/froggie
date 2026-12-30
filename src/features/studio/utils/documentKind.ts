import type { DocumentKind, ProjectFile } from '@/features/studio/types/resume';

export const MAIN_ENTRY_FILE = 'main.tex';
export const RESUME_ENTRY_FILE = 'resume.tex';
export const COVER_LETTER_ENTRY_FILE = 'cover-letter.tex';
export const RESEARCH_PAPER_ENTRY_FILE = 'research-paper.tex';
export const BOOK_ENTRY_FILE = 'book.tex';
export const ACADEMIC_ENTRY_FILE = 'academic-doc.tex';
export const PRESENTATION_ENTRY_FILE = 'presentation.tex';
export const CERTIFICATE_ENTRY_FILE = 'certificate.tex';
export const DEFAULT_ENTRY_FILE = MAIN_ENTRY_FILE;

export const ENTRY_FILE_TO_DOCUMENT_TYPE: Record<string, string> = {
  'main.tex': 'main',
  'resume.tex': 'resume',
  'cover-letter.tex': 'cover-letter',
  'research-paper.tex': 'research-paper',
  'book.tex': 'book',
  'academic-doc.tex': 'academic',
  'presentation.tex': 'presentation',
  'certificate.tex': 'certificate',
};

export function deriveFoldersFromFiles(files?: ProjectFile[]): string[] {
  if (!Array.isArray(files) || files.length === 0) return [];
  const folderSet = new Set<string>();
  for (const file of files) {
    const clean = normalizeProjectPath(file.path);
    const parts = clean.split('/');
    for (let i = 1; i < parts.length; i += 1) {
      folderSet.add(parts.slice(0, i).join('/'));
    }
  }
  return Array.from(folderSet);
}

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

export function getDocumentKindLabel(kind: DocumentKind): string {
  switch (kind) {
    case 'cover-letter':
      return 'Cover Letter';
    case 'research-paper':
      return 'Research Paper';
    case 'book':
      return 'Book';
    case 'academic':
      return 'Academic Document';
    case 'presentation':
      return 'Presentation';
    case 'certificate':
      return 'Certificate';
    case 'document':
    case 'main':
      return 'LaTeX Document';
    case 'resume':
      return 'Resume';
    default:
      return kind
        .split(/[-_]+/)
        .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
        .join(' ') || 'Document';
  }
}

/**
 * Identifies document kind strictly from its main/entry filename.
 */
export function resolveDocumentKindFromEntryFile(entryFile?: string | null): DocumentKind {
  const base = getEntryFileBasename(entryFile);
  if (ENTRY_FILE_TO_DOCUMENT_TYPE[base]) {
    return ENTRY_FILE_TO_DOCUMENT_TYPE[base];
  }
  if (/cover[-_ ]?letter|coverletter|^(?:cover|letter)\.tex$/i.test(base)) {
    return 'cover-letter';
  }
  if (/research[-_ ]?paper|journal|preprint|^(?:paper)\.tex$/i.test(base)) {
    return 'research-paper';
  }
  if (/^(?:book|monograph|novel|handbook)\.tex$|book[-_ ]/i.test(base)) {
    return 'book';
  }
  if (/academic|thesis|dissertation|syllabus|lab[-_ ]?report|assignment/i.test(base)) {
    return 'academic';
  }
  if (/presentation|slides?|deck|keynote|beamer/i.test(base)) {
    return 'presentation';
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

const KNOWN_TEMPLATE_KINDS = new Set<string>([
  'resume',
  'cover-letter',
  'research-paper',
  'book',
  'academic',
  'presentation',
  'certificate',
  'document',
]);

function inferTemplateKindFromHints(options: {
  id?: string | null;
  category?: string | null;
  entryFile?: string | null;
  texSource?: string | null;
  files?: ProjectFile[] | null;
}): DocumentKind | null {
  const id = (options.id ?? '').trim().toLowerCase();
  const category = (options.category ?? '').trim().toLowerCase();

  if (id.startsWith('ct-') || /\bcertificates?\b/i.test(category)) return 'certificate';
  if (
    id.startsWith('pr-') ||
    /\b(?:presentations?|slides?|slide\s*decks?|beamer|keynotes?)\b/i.test(category)
  ) {
    return 'presentation';
  }
  if (
    id.startsWith('ac-') ||
    /\b(?:academic(?:\s+documents?)?|dissertations?|theses|thesis|syllab(?:us|i)|lab\s+reports?|exams?)\b/i.test(
      category,
    )
  ) {
    return 'academic';
  }
  if (id.startsWith('bk-') || /\b(?:books?|monographs?|handbooks?|textbooks?|novels?)\b/i.test(category)) {
    return 'book';
  }
  if (
    id.startsWith('rp-') ||
    /\b(?:research[\s_-]*papers?|journals?|preprints?|papers?|ieee|acm|arxiv|neurips|springer|elsevier)\b/i.test(
      category,
    )
  ) {
    return 'research-paper';
  }
  if (id.startsWith('cl-') || /\b(?:cover[\s_-]*letters?)\b/i.test(category)) {
    return 'cover-letter';
  }

  const byFile = resolveDocumentKindFromEntryFile(options.entryFile);
  if (byFile !== 'main' && byFile !== 'resume' && KNOWN_TEMPLATE_KINDS.has(byFile)) {
    return byFile;
  }

  const sampleTex =
    (options.texSource ?? '').trim() ||
    (options.files ?? [])
      .filter((f) => /\.tex$/i.test(f.path ?? ''))
      .map((f) => f.content ?? '')
      .join('\n');

  if (sampleTex) {
    const head = sampleTex.slice(0, 12000);
    if (/\\documentclass(?:\[[^\]]*\])?\{beamer\}|\\begin\{frame\}/i.test(head)) {
      return 'presentation';
    }
    if (/\\documentclass(?:\[[^\]]*\])?\{(?:book|scrbook|memoir)\}|\\frontmatter\b|\\chapter\*?\{/i.test(head)) {
      return 'book';
    }
    if (/landscape[^}]*geometry|geometry[^}]*landscape/i.test(head) && /certificate|certified|hereby|awarded/i.test(head)) {
      return 'certificate';
    }
    if (/\\documentclass(?:\[[^\]]*\])?\{(?:IEEEtran|acmart)\}|\\begin\{IEEEkeywords\}|\\begin\{abstract\}/i.test(head)) {
      return 'research-paper';
    }
    if (/\\documentclass(?:\[[^\]]*\])?\{(?:letter|moderncvletter|scrlttr2)\}|\\begin\{letter\}/i.test(head)) {
      return 'cover-letter';
    }
  }

  return null;
}

/**
 * Resolves the canonical document kind for a built-in/server template even when
 * every template uses `main.tex` as its universal entry file or when a direct SQL insert
 * leaves `document_kind` at its column default (`resume` or `document`).
 */
export function resolveBuiltInTemplateDocumentKind(options: {
  id?: string | null;
  category?: string | null;
  entryFile?: string | null;
  documentKind?: string | null;
  texSource?: string | null;
  files?: ProjectFile[] | null;
}): DocumentKind {
  const stored = (options.documentKind ?? '').trim().toLowerCase();
  if (KNOWN_TEMPLATE_KINDS.has(stored) && stored !== 'document' && stored !== 'resume') {
    return stored;
  }

  const inferred = inferTemplateKindFromHints(options);
  if (inferred) {
    return inferred;
  }

  if (stored === 'resume') {
    return 'resume';
  }

  const byFile = resolveDocumentKindFromEntryFile(options.entryFile);
  if (byFile !== 'main' && KNOWN_TEMPLATE_KINDS.has(byFile)) {
    return byFile;
  }
  return 'resume';
}

export function inferDocumentKind(options: {
  entryFile?: string | null;
  title?: string | null;
  latexContent?: string | null;
  storedKind?: string | null;
}): DocumentKind {
  const fileKind = resolveDocumentKindFromEntryFile(options.entryFile);
  const stored = (options.storedKind ?? '').trim().toLowerCase();
  const isGenericEntry = fileKind === 'main' || fileKind === 'document';

  if (!isGenericEntry && KNOWN_TEMPLATE_KINDS.has(fileKind)) {
    return fileKind;
  }

  if (KNOWN_TEMPLATE_KINDS.has(stored)) {
    return stored;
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

  return fileKind;
}

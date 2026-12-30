import type {
  DocumentKind,
  ResumeDocument,
  ServerTemplateItem,
  TemplateId,
  TemplateMeta,
} from '@/features/studio/types/resume';
import {
  DEFAULT_ENTRY_FILE,
  inferDocumentKind,
  resolveBuiltInTemplateDocumentKind,
} from '@/features/studio/utils/documentKind';

export interface TemplateCategoryConfig {
  kind: DocumentKind;
  label: string;
  badge: string;
  icon: string;
  aspect: 'portrait' | 'widescreen' | 'landscape';
  description: string;
}

export const TEMPLATE_CATEGORIES: readonly TemplateCategoryConfig[] = [
  {
    kind: 'resume',
    label: 'Resume',
    badge: 'Resume',
    icon: 'description',
    aspect: 'portrait',
    description: 'ATS-friendly A4 monochrome, colored accent & photo-ready resumes ready for Studio.',
  },
  {
    kind: 'cover-letter',
    label: 'Cover Letter',
    badge: 'Cover Letter',
    icon: 'mail',
    aspect: 'portrait',
    description: 'Matched executive and technical cover letters formatted with structured letterheads.',
  },
  {
    kind: 'research-paper',
    label: 'Research Paper',
    badge: 'Paper',
    icon: 'science',
    aspect: 'portrait',
    description: 'IEEE, ACM, NeurIPS, Springer, Elsevier & arXiv publications with math, tables & TikZ figures.',
  },
  {
    kind: 'book',
    label: 'Books',
    badge: 'Book',
    icon: 'menu_book',
    aspect: 'portrait',
    description: 'Technical handbooks, university textbooks, monographs & literary chapter spreads.',
  },
  {
    kind: 'academic',
    label: 'Academic Documents',
    badge: 'Academic',
    icon: 'school',
    aspect: 'portrait',
    description: 'PhD proposals, lab reports, course syllabi, exam papers, problem sets & grant proposals.',
  },
  {
    kind: 'presentation',
    label: 'Presentations',
    badge: 'Slides 16:9',
    icon: 'co_present',
    aspect: 'widescreen',
    description: 'Full-bleed 16:9 widescreen slide decks for keynotes, startup pitches, thesis defenses & talks.',
  },
  {
    kind: 'certificate',
    label: 'Certificate',
    badge: 'Certificate',
    icon: 'workspace_premium',
    aspect: 'landscape',
    description: 'Landscape A4 achievement, award, and course completion certificates with seals & signatures.',
  },
];

export const ENTRY_FILE_BY_KIND: Record<string, string> = {
  resume: DEFAULT_ENTRY_FILE,
  'cover-letter': DEFAULT_ENTRY_FILE,
  'research-paper': DEFAULT_ENTRY_FILE,
  book: DEFAULT_ENTRY_FILE,
  academic: DEFAULT_ENTRY_FILE,
  presentation: DEFAULT_ENTRY_FILE,
  certificate: DEFAULT_ENTRY_FILE,
  document: DEFAULT_ENTRY_FILE,
};

const DEFAULT_TEMPLATE_META: TemplateMeta = {
  id: 'blank',
  name: 'Blank LaTeX Document',
  selectLabel: 'Blank LaTeX Document',
  description: 'Clean general-purpose LaTeX workspace starting at main.tex.',
  entryFile: DEFAULT_ENTRY_FILE,
  documentKind: 'document',
  supportsPhoto: false,
  hasColor: false,
  accentHex: '#171D16',
};

/** Starter mode descriptors (all concrete gallery templates are loaded dynamically from backend /templates). */
const STARTER_MODE_METAS: Record<string, TemplateMeta> = {
  blank: DEFAULT_TEMPLATE_META,
  'custom-latex': {
    id: 'custom-latex',
    name: 'Custom LaTeX',
    selectLabel: 'Custom LaTeX',
    description: 'Arbitrary multi-file LaTeX structure starting at main.tex.',
    entryFile: DEFAULT_ENTRY_FILE,
    documentKind: 'document',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E3A5F',
  },
  'custom-cover-letter': {
    id: 'custom-cover-letter',
    name: 'Custom Cover Letter',
    selectLabel: 'Custom Cover Letter',
    description: 'Blank custom LaTeX cover letter starting at main.tex.',
    entryFile: DEFAULT_ENTRY_FILE,
    documentKind: 'cover-letter',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E3A5F',
  },
};

const dynamicTemplateMap = new Map<string, TemplateMeta>();

export function resolveTemplateDocumentKind(
  tplOrId:
    | Pick<ServerTemplateItem, 'id' | 'category' | 'entryFile' | 'documentKind' | 'texSource' | 'files'>
    | string
    | null
    | undefined,
): DocumentKind {
  if (!tplOrId) return 'document';
  if (typeof tplOrId === 'string') {
    const known = dynamicTemplateMap.get(tplOrId) ?? STARTER_MODE_METAS[tplOrId];
    return resolveBuiltInTemplateDocumentKind({
      id: tplOrId,
      entryFile: known?.entryFile,
      documentKind: known?.documentKind,
    });
  }
  const known = dynamicTemplateMap.get(tplOrId.id) ?? STARTER_MODE_METAS[tplOrId.id];
  return resolveBuiltInTemplateDocumentKind({
    id: tplOrId.id,
    category: tplOrId.category,
    entryFile: tplOrId.entryFile ?? known?.entryFile,
    documentKind: tplOrId.documentKind ?? known?.documentKind,
    texSource: tplOrId.texSource,
    files: tplOrId.files,
  });
}

export function resolveResumeDocumentKind(
  doc: Partial<Pick<ResumeDocument, 'entryFile' | 'title' | 'documentKind' | 'files'>>,
): DocumentKind {
  const sampleLatex = (doc.files ?? [])
    .filter((f) => !/^data:image\//i.test(f.content ?? ''))
    .map((f) => f.content ?? '')
    .join('\n');
  return inferDocumentKind({
    entryFile: doc.entryFile,
    title: doc.title,
    latexContent: sampleLatex,
    storedKind: doc.documentKind,
  });
}

export function registerServerTemplateMetas(templates: ServerTemplateItem[]): void {
  for (const tpl of templates) {
    const entryFile = tpl.entryFile || DEFAULT_ENTRY_FILE;
    dynamicTemplateMap.set(tpl.id, {
      id: tpl.id,
      name: tpl.name,
      selectLabel: tpl.name,
      description: tpl.description || DEFAULT_TEMPLATE_META.description,
      entryFile,
      documentKind: resolveBuiltInTemplateDocumentKind({
        id: tpl.id,
        category: tpl.category,
        entryFile,
        documentKind: tpl.documentKind,
        texSource: tpl.texSource,
        files: tpl.files,
      }),
      supportsPhoto: Boolean(tpl.supportsPhoto),
      hasColor: Boolean(tpl.accentHex && tpl.accentHex !== '#171D16'),
      accentHex: tpl.accentHex || '#171D16',
      secondaryHex: tpl.secondaryHex,
    });
  }
}

export function getTemplateAspectClass(kindOrTpl: DocumentKind | ServerTemplateItem): string {
  const kind = typeof kindOrTpl === 'string' ? kindOrTpl : resolveTemplateDocumentKind(kindOrTpl);
  if (kind === 'presentation') return 'aspect-[16/9]';
  if (kind === 'certificate') return 'aspect-[297/210]';
  return 'aspect-[210/297]';
}

export function getTemplateMeta(id: TemplateId): TemplateMeta {
  if (!id || id === 'blank') return DEFAULT_TEMPLATE_META;
  const matched = dynamicTemplateMap.get(id) ?? STARTER_MODE_METAS[id];
  if (matched) return matched;
  return {
    ...DEFAULT_TEMPLATE_META,
    id,
    name: id,
    selectLabel: id,
    supportsPhoto: /photo/i.test(id),
  };
}


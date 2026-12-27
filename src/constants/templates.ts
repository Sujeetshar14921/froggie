import type {
  DocumentKind,
  ResumeDocument,
  ServerTemplateItem,
  TemplateId,
  TemplateMeta,
} from '../types/resume';
import {
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
  inferDocumentKind,
  resolveDocumentKindFromEntryFile,
} from '../utils/documentKind';

const DEFAULT_TEMPLATE_META: TemplateMeta = {
  id: 'classic',
  name: "Jake's LaTeX Classic",
  selectLabel: "Jake's LaTeX Classic",
  description: 'Standard Froggie LaTeX single-column A4 resume layout.',
  supportsPhoto: false,
  hasColor: false,
  accentHex: '#171D16',
};

const BUILTIN_TEMPLATE_METAS: Record<string, TemplateMeta> = {
  classic: DEFAULT_TEMPLATE_META,
  'custom-latex': {
    id: 'custom-latex',
    name: 'Custom LaTeX (No Template)',
    selectLabel: 'Custom LaTeX (No Template)',
    description: 'Write or import your own arbitrary LaTeX structure with clickable links and custom layouts.',
    entryFile: DEFAULT_ENTRY_FILE,
    documentKind: 'resume',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E3A5F',
  },
  'custom-cover-letter': {
    id: 'custom-cover-letter',
    name: 'Custom Cover Letter (No Template)',
    selectLabel: 'Custom Cover Letter (No Template)',
    description: 'Blank custom LaTeX cover letter with full syntax, links, and formatting support.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    documentKind: 'cover-letter',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E3A5F',
  },
  minimal: {
    id: 'minimal',
    name: 'Swiss Typographic Minimal',
    selectLabel: 'Swiss Typographic Minimal',
    description: 'Left-aligned modern monochrome grid.',
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#1F2937',
    secondaryHex: '#F9FAFB',
  },
  compact: {
    id: 'compact',
    name: '1-Page Dense Compact',
    selectLabel: '1-Page Dense Compact',
    description: 'Tight-margin 1-page ATS monochrome template.',
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#171D16',
  },
  'academic-cv': {
    id: 'academic-cv',
    name: 'Academic & Research CV',
    selectLabel: 'Academic & Research CV',
    description: 'Structured CV for research & publications.',
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#111827',
  },
  'fresher-clean': {
    id: 'fresher-clean',
    name: 'Campus & Fresher Clean',
    selectLabel: 'Campus & Fresher Clean',
    description: 'Education-first ATS template for freshers.',
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#334155',
    secondaryHex: '#F8FAFC',
  },
  'finance-consulting': {
    id: 'finance-consulting',
    name: 'Consulting & Finance Classic',
    selectLabel: 'Consulting & Finance Classic',
    description: 'Conservative executive monochrome layout.',
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#1E293B',
  },
  'emerald-header': {
    id: 'emerald-header',
    name: 'Emerald Accent Stripe',
    selectLabel: 'Emerald Accent Stripe',
    description: 'Crisp A4 layout with emerald top border.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#059669',
    secondaryHex: '#ECFDF5',
  },
  'indigo-two-col': {
    id: 'indigo-two-col',
    name: 'Indigo Two-Column Split',
    selectLabel: 'Indigo Two-Column Split',
    description: 'Soft indigo two-column split layout.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#4F46E5',
    secondaryHex: '#EEF2FF',
  },
  'teal-sidebar': {
    id: 'teal-sidebar',
    name: 'Teal Dark Sidebar Pro',
    selectLabel: 'Teal Dark Sidebar Pro',
    description: 'High-contrast dark teal two-column sidebar.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#0F766E',
    secondaryHex: '#134E4A',
  },
  'crimson-engineering': {
    id: 'crimson-engineering',
    name: 'Crimson Systems Engineer',
    selectLabel: 'Crimson Systems Engineer',
    description: 'High-impact crimson accent stripe.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#B91C1C',
    secondaryHex: '#FEF2F2',
  },
  'royal-blue-product': {
    id: 'royal-blue-product',
    name: 'Royal Blue Product Manager',
    selectLabel: 'Royal Blue Product Manager',
    description: 'Outcome-driven two-column royal blue template.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#1D4ED8',
    secondaryHex: '#EFF6FF',
  },
  'amber-gold-executive': {
    id: 'amber-gold-executive',
    name: 'Charcoal & Amber Leadership',
    selectLabel: 'Charcoal & Amber Leadership',
    description: 'Refined amber-gold leadership stripe.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#B45309',
    secondaryHex: '#FFFBEB',
  },
  'violet-ai-research': {
    id: 'violet-ai-research',
    name: 'Violet AI & Data Science',
    selectLabel: 'Violet AI & Data Science',
    description: 'Crisp violet theme for AI/ML engineers.',
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#6D28D9',
    secondaryHex: '#F5F3FF',
  },
  'slate-photo-clean': {
    id: 'slate-photo-clean',
    name: 'Slate Clean with Photo',
    selectLabel: 'Slate Clean with Photo',
    description: 'Minimalist slate resume with circular portrait.',
    supportsPhoto: true,
    hasColor: false,
    accentHex: '#334155',
    secondaryHex: '#F8FAFC',
  },
  'navy-executive': {
    id: 'navy-executive',
    name: 'Navy Executive Photo Banner',
    selectLabel: 'Navy Executive Photo Banner',
    description: 'Dark navy executive header banner with portrait.',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E3A8A',
    secondaryHex: '#EFF6FF',
  },
  'forest-photo': {
    id: 'forest-photo',
    name: 'Forest Green Photo Banner',
    selectLabel: 'Forest Green Photo Banner',
    description: 'Forest green header banner with portrait.',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#065F46',
    secondaryHex: '#ECFDF5',
  },
  'plum-modern': {
    id: 'plum-modern',
    name: 'Plum Creative Photo Split',
    selectLabel: 'Plum Creative Photo Split',
    description: 'Tinted plum card with rounded-square portrait.',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#7E22CE',
    secondaryHex: '#FAF5FF',
  },
  'cobalt-sidebar-photo': {
    id: 'cobalt-sidebar-photo',
    name: 'Cobalt Dark Sidebar Photo',
    selectLabel: 'Cobalt Dark Sidebar Photo',
    description: 'Deep cobalt two-column dark sidebar with portrait.',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E40AF',
    secondaryHex: '#1E3A8A',
  },
  'terracotta-photo-design': {
    id: 'terracotta-photo-design',
    name: 'Terracotta Creative Photo Banner',
    selectLabel: 'Terracotta Creative Photo Banner',
    description: 'Warm terracotta executive banner with portrait.',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#C2410C',
    secondaryHex: '#FFF7ED',
  },
  'ocean-photo-modern': {
    id: 'ocean-photo-modern',
    name: 'Ocean Cyan Two-Column Photo',
    selectLabel: 'Ocean Cyan Two-Column Photo',
    description: 'Light cyan-tinted two-column sidebar with photo.',
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#0E7490',
    secondaryHex: '#ECFEFF',
  },
  // Cover Letter Templates (10) — identified strictly by entryFile: 'cover-letter.tex'
  'cl-classic': {
    id: 'cl-classic',
    name: 'Classic Formal Letter',
    selectLabel: 'Classic Formal Letter',
    description: 'Traditional black-and-white ATS-friendly cover letter.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#171D16',
  },
  'cl-minimal': {
    id: 'cl-minimal',
    name: 'Minimal Swiss Cover Letter',
    selectLabel: 'Minimal Swiss Cover Letter',
    description: 'Clean typographic cover letter with generous spacing.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#1F2937',
    secondaryHex: '#F9FAFB',
  },
  'cl-executive-clean': {
    id: 'cl-executive-clean',
    name: 'Executive Formal Monochrome',
    selectLabel: 'Executive Formal Monochrome',
    description: 'Single-column formal leadership cover letter.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: false,
    accentHex: '#111827',
  },
  'cl-emerald-modern': {
    id: 'cl-emerald-modern',
    name: 'Emerald Accent Letterhead',
    selectLabel: 'Emerald Accent Letterhead',
    description: 'Emerald accent bar paired with clean modern letterhead.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#059669',
    secondaryHex: '#ECFDF5',
  },
  'cl-indigo-letterhead': {
    id: 'cl-indigo-letterhead',
    name: 'Indigo Executive Banner Letter',
    selectLabel: 'Indigo Executive Banner Letter',
    description: 'Indigo header letterhead for AI, ML, and Product roles.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#4F46E5',
    secondaryHex: '#EEF2FF',
  },
  'cl-teal-sidebar': {
    id: 'cl-teal-sidebar',
    name: 'Teal Two-Column Cover Letter',
    selectLabel: 'Teal Two-Column Cover Letter',
    description: 'Dark teal left contact sidebar beside spacious letter body.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#0F766E',
    secondaryHex: '#F0FDFA',
  },
  'cl-crimson-tech': {
    id: 'cl-crimson-tech',
    name: 'Crimson Bold Engineering Letter',
    selectLabel: 'Crimson Bold Engineering Letter',
    description: 'Bold crimson top rule for competitive engineering roles.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: false,
    hasColor: true,
    accentHex: '#BE123C',
    secondaryHex: '#FFF1F2',
  },
  'cl-navy-photo': {
    id: 'cl-navy-photo',
    name: 'Navy Executive Photo Letter',
    selectLabel: 'Navy Executive Photo Letter',
    description: 'Navy letterhead banner with circular portrait frame.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#1E3A8A',
    secondaryHex: '#EFF6FF',
  },
  'cl-plum-photo': {
    id: 'cl-plum-photo',
    name: 'Plum Modern Studio Photo Letter',
    selectLabel: 'Plum Modern Studio Photo Letter',
    description: 'Soft plum header strip with rounded portrait badge.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#6D28D9',
    secondaryHex: '#F5F3FF',
  },
  'cl-slate-photo': {
    id: 'cl-slate-photo',
    name: 'Ocean Slate Two-Column Photo Letter',
    selectLabel: 'Ocean Slate Two-Column Photo Letter',
    description: 'Sky-tinted sidebar with headshot alongside clean letter layout.',
    entryFile: COVER_LETTER_ENTRY_FILE,
    supportsPhoto: true,
    hasColor: true,
    accentHex: '#0369A1',
    secondaryHex: '#F0F9FF',
  },
};

export function resolveTemplateDocumentKind(
  tplOrId:
    | Pick<ServerTemplateItem, 'id' | 'entryFile'>
    | string
    | null
    | undefined,
): DocumentKind {
  if (!tplOrId) return resolveDocumentKindFromEntryFile(DEFAULT_ENTRY_FILE);
  if (typeof tplOrId === 'string') {
    const known = dynamicTemplateMap.get(tplOrId) ?? BUILTIN_TEMPLATE_METAS[tplOrId];
    return resolveDocumentKindFromEntryFile(known?.entryFile);
  }
  if (tplOrId.entryFile) {
    return resolveDocumentKindFromEntryFile(tplOrId.entryFile);
  }
  const known = dynamicTemplateMap.get(tplOrId.id) ?? BUILTIN_TEMPLATE_METAS[tplOrId.id];
  return resolveDocumentKindFromEntryFile(known?.entryFile);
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

const dynamicTemplateMap = new Map<string, TemplateMeta>();

export function registerServerTemplateMetas(templates: ServerTemplateItem[]): void {
  for (const tpl of templates) {
    const entryFile = tpl.entryFile || DEFAULT_ENTRY_FILE;
    dynamicTemplateMap.set(tpl.id, {
      id: tpl.id,
      name: tpl.name,
      selectLabel: tpl.name,
      description: tpl.description || DEFAULT_TEMPLATE_META.description,
      entryFile,
      documentKind: resolveDocumentKindFromEntryFile(entryFile),
      supportsPhoto: Boolean(tpl.supportsPhoto),
      hasColor: Boolean(tpl.accentHex && tpl.accentHex !== '#171D16'),
      accentHex: tpl.accentHex || '#171D16',
      secondaryHex: tpl.secondaryHex,
    });
  }
}

export function getTemplateMeta(id: TemplateId): TemplateMeta {
  if (!id || id === 'classic') return DEFAULT_TEMPLATE_META;
  const matched = dynamicTemplateMap.get(id) ?? BUILTIN_TEMPLATE_METAS[id];
  if (matched) return matched;
  return {
    ...DEFAULT_TEMPLATE_META,
    id,
    name: id,
    selectLabel: id,
  };
}

export function getTemplateStyleFlags(template: TemplateId, meta: TemplateMeta) {
  const isCompact = template === 'compact';
  const isMinimal =
    template === 'minimal' ||
    template === 'academic-cv' ||
    template === 'finance-consulting' ||
    template === 'cl-minimal' ||
    template === 'cl-executive-clean';
  const isSerif =
    template === 'classic' ||
    template === 'compact' ||
    template === 'academic-cv' ||
    template === 'finance-consulting' ||
    template === 'cl-classic' ||
    template === 'cl-executive-clean';
  const isDarkSidebar =
    template === 'teal-sidebar' ||
    template === 'cobalt-sidebar-photo' ||
    template === 'cl-teal-sidebar';
  const isHeaderBanner =
    template === 'navy-executive' ||
    template === 'forest-photo' ||
    template === 'terracotta-photo-design' ||
    template === 'cl-navy-photo' ||
    template === 'cl-indigo-letterhead';
  const isPlum = template === 'plum-modern' || template === 'cl-plum-photo';
  const isTwoColLayout =
    isDarkSidebar ||
    template === 'indigo-two-col' ||
    template === 'royal-blue-product' ||
    template === 'ocean-photo-modern' ||
    template === 'cl-slate-photo' ||
    template.includes('sidebar') ||
    template.includes('two-col');
  const isSlatePhoto =
    template === 'slate-photo-clean' ||
    template === 'cl-slate-photo' ||
    (!isHeaderBanner && !isDarkSidebar && !isPlum && meta.supportsPhoto && !isTwoColLayout);
  const isEmeraldStripe =
    template === 'emerald-header' ||
    template === 'crimson-engineering' ||
    template === 'amber-gold-executive' ||
    template === 'violet-ai-research' ||
    template === 'cl-emerald-modern' ||
    template === 'cl-crimson-tech';

  return {
    isCompact,
    isMinimal,
    isSerif,
    isDarkSidebar,
    isHeaderBanner,
    isPlum,
    isSlatePhoto,
    isEmeraldStripe,
    isTwoColLayout,
  };
}

import type { ResumeDocument, ResumeFormValues, SectionId, TemplateId } from '../types/resume';
import { extractCustomItemId, isCustomSectionId } from './sectionStatus';

export const A4_WIDTH_PT = 595;
export const A4_HEIGHT_PT = 842;
const TWO_COL_GAP_PT = 16;
const TWO_COL_LEFT_RATIO = 0.34;
const LEFT_SIDEBAR_SECTION_IDS: readonly SectionId[] = [
  'skills',
  'education',
  'certifications',
  'achievements',
];

export interface A4PageMetrics {
  pageWidth: number;
  pageHeight: number;
  margin: number;
  innerWidth: number;
  innerHeight: number;
  colGap: number;
  leftColWidth: number;
  rightColWidth: number;
  leftContentWidth: number;
}

/**
 * Returns fixed A4 logical page coordinates (72 DPI: 595x842) with uniform 4-sided margins.
 */
export function getA4PageMetrics(template: TemplateId): A4PageMetrics {
  const margin = template === 'compact' ? 28 : template === 'minimal' ? 42 : 36;
  const innerWidth = A4_WIDTH_PT - margin * 2;
  const innerHeight = A4_HEIGHT_PT - margin * 2;
  const leftColWidth = Math.round(A4_WIDTH_PT * TWO_COL_LEFT_RATIO);
  const rightColWidth = A4_WIDTH_PT - leftColWidth;
  return {
    pageWidth: A4_WIDTH_PT,
    pageHeight: A4_HEIGHT_PT,
    margin,
    innerWidth,
    innerHeight,
    colGap: TWO_COL_GAP_PT,
    leftColWidth,
    rightColWidth,
    leftContentWidth: leftColWidth - 36,
  };
}

export type ResumeLayoutBlock =
  | { key: string; kind: 'header' }
  | { key: string; kind: 'sidebar-header' }
  | { key: string; kind: 'main-header' }
  | { key: string; kind: 'section-full'; secId: SectionId }
  | {
      key: string;
      kind: 'section-item';
      secId: SectionId;
      itemIndex: number;
      isFirstInSection: boolean;
    }
  | {
      key: string;
      kind: 'custom-line';
      secId: SectionId;
      customId: string;
      lineIndex: number;
      text: string;
      isBullet: boolean;
      isFirstInSection: boolean;
    };

const TWO_COL_TEMPLATES = new Set([
  'teal-sidebar',
  'indigo-two-col',
  'royal-blue-product',
  'cobalt-sidebar-photo',
  'ocean-photo-modern',
]);

function isTwoColumnTemplate(template: TemplateId): boolean {
  return (
    TWO_COL_TEMPLATES.has(template) ||
    template.includes('sidebar') ||
    template.includes('two-col')
  );
}

function buildSectionBlocks(secId: SectionId, data: ResumeFormValues): ResumeLayoutBlock[] {
  if (secId === 'personal' || secId === 'links') return [];

  if (isCustomSectionId(secId)) {
    const customId = extractCustomItemId(secId);
    const item = data.custom.find((c) => c.id === customId);
    if (!item || (!item.heading.trim() && !item.items.trim())) return [];
    const lines = item.items
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length <= 1) {
      return [{ key: `${secId}:full`, kind: 'section-full', secId }];
    }

    return lines.map((line, idx) => ({
      key: `${secId}:line:${idx}`,
      kind: 'custom-line',
      secId,
      customId,
      lineIndex: idx,
      text: line,
      isBullet: line.startsWith('•') || line.startsWith('- '),
      isFirstInSection: idx === 0,
    }));
  }

  switch (secId) {
    case 'summary':
      return data.summary.trim() ? [{ key: 'summary:full', kind: 'section-full', secId }] : [];

    case 'skills': {
      const { languages, frameworks, tools } = data.skills;
      if (!languages.trim() && !frameworks.trim() && !tools.trim()) return [];
      return [{ key: 'skills:full', kind: 'section-full', secId }];
    }

    case 'education':
      return data.education.map((_, idx) => ({
        key: `education:${idx}`,
        kind: 'section-item',
        secId,
        itemIndex: idx,
        isFirstInSection: idx === 0,
      }));

    case 'experience':
      return data.experience.map((_, idx) => ({
        key: `experience:${idx}`,
        kind: 'section-item',
        secId,
        itemIndex: idx,
        isFirstInSection: idx === 0,
      }));

    case 'projects':
      return data.projects.map((_, idx) => ({
        key: `projects:${idx}`,
        kind: 'section-item',
        secId,
        itemIndex: idx,
        isFirstInSection: idx === 0,
      }));

    case 'certifications':
      return data.certifications.map((_, idx) => ({
        key: `certifications:${idx}`,
        kind: 'section-item',
        secId,
        itemIndex: idx,
        isFirstInSection: idx === 0,
      }));

    case 'achievements':
      return data.achievements.map((_, idx) => ({
        key: `achievements:${idx}`,
        kind: 'section-item',
        secId,
        itemIndex: idx,
        isFirstInSection: idx === 0,
      }));

    default:
      return [];
  }
}

export function buildDocumentBlocks(
  doc: Pick<ResumeDocument, 'template' | 'sectionOrder' | 'data'>,
): {
  isTwoCol: boolean;
  singleBlocks: ResumeLayoutBlock[];
  leftBlocks: ResumeLayoutBlock[];
  rightBlocks: ResumeLayoutBlock[];
} {
  const isTwoCol = isTwoColumnTemplate(doc.template);

  if (!isTwoCol) {
    const singleBlocks: ResumeLayoutBlock[] = [{ key: 'header', kind: 'header' }];
    for (const secId of doc.sectionOrder) {
      singleBlocks.push(...buildSectionBlocks(secId, doc.data));
    }
    return { isTwoCol: false, singleBlocks, leftBlocks: [], rightBlocks: [] };
  }

  const leftBlocks: ResumeLayoutBlock[] = [{ key: 'sidebar-header', kind: 'sidebar-header' }];
  const rightBlocks: ResumeLayoutBlock[] = [{ key: 'main-header', kind: 'main-header' }];

  for (const secId of doc.sectionOrder) {
    if (secId === 'personal' || secId === 'links') continue;
    const blocks = buildSectionBlocks(secId, doc.data);
    if (LEFT_SIDEBAR_SECTION_IDS.includes(secId)) {
      leftBlocks.push(...blocks);
    } else {
      rightBlocks.push(...blocks);
    }
  }

  return { isTwoCol: true, singleBlocks: [], leftBlocks, rightBlocks };
}

/**
 * Greedily packs ordered blocks into discrete pages without overflowing usable page height.
 */
export function paginateBlocksByHeights<T extends { key: string }>(
  blocks: T[],
  heights: Record<string, number>,
  maxContentHeight: number,
  continuedOverhead = 18,
  firstPageMaxHeight?: number,
): T[][] {
  if (blocks.length === 0) return [[]];

  const pages: T[][] = [];
  let currentPage: T[] = [];
  let currentHeight = 0;

  for (const block of blocks) {
    const isExplicitPageBreak =
      'item' in block &&
      (block as { item?: { kind?: string } }).item?.kind === 'pagebreak';
    if (isExplicitPageBreak) {
      if (currentPage.length > 0) {
        pages.push(currentPage);
        currentPage = [];
        currentHeight = 0;
      }
      continue;
    }

    const rawHeight = heights[block.key] ?? 24;
    const needsContHeading =
      currentPage.length === 0 &&
      pages.length > 0 &&
      'isFirstInSection' in block &&
      !(block as { isFirstInSection?: boolean }).isFirstInSection;
    const effectiveHeight = rawHeight + (needsContHeading ? continuedOverhead : 0);
    const activeLimit =
      pages.length === 0 && firstPageMaxHeight !== undefined
        ? firstPageMaxHeight
        : maxContentHeight;

    if (currentPage.length > 0 && currentHeight + effectiveHeight > activeLimit) {
      pages.push(currentPage);
      const nextContOverhead =
        'isFirstInSection' in block &&
        !(block as { isFirstInSection?: boolean }).isFirstInSection
          ? continuedOverhead
          : 0;
      currentPage = [block];
      currentHeight = rawHeight + nextContOverhead;
    } else {
      currentPage.push(block);
      currentHeight += effectiveHeight;
    }
  }

  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  return pages;
}

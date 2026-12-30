import { BUILTIN_SECTION_LABELS } from '@/features/studio/constants/sections';
import type { CustomSectionKey, ResumeDocument, SectionId } from '@/features/studio/types/resume';

export function isCustomSectionId(id: SectionId): id is CustomSectionKey {
  return id.startsWith('custom:');
}

export function extractCustomItemId(id: CustomSectionKey): string {
  return id.slice('custom:'.length);
}

export function getSectionDisplayLabel(
  id: SectionId,
  doc: Pick<ResumeDocument, 'sectionLabels' | 'data'>,
): string {
  if (isCustomSectionId(id)) {
    const customId = extractCustomItemId(id);
    const found = doc.data.custom.find((c) => c.id === customId);
    return found?.heading.trim() || 'Custom Section';
  }
  const customLabel = doc.sectionLabels?.[id];
  return customLabel && customLabel.trim()
    ? customLabel.trim()
    : BUILTIN_SECTION_LABELS[id].label;
}

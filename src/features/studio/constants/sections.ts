import type { BuiltinSectionId } from '@/features/studio/types/resume';

export const BUILTIN_SECTION_LABELS: Record<BuiltinSectionId, { label: string }> = {
  personal: { label: 'Personal Details' },
  links: { label: 'Links' },
  summary: { label: 'Summary' },
  education: { label: 'Education' },
  experience: { label: 'Experience' },
  projects: { label: 'Projects' },
  skills: { label: 'Skills' },
  certifications: { label: 'Certifications' },
  achievements: { label: 'Achievements' },
};

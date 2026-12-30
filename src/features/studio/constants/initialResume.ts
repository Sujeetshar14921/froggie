import type { ResumeDocument, SectionId } from '@/features/studio/types/resume';
import {
  buildBlankCustomCoverLetterLatex,
  buildBlankCustomResumeLatex,
  buildProjectFilesFromResume,
  COVER_LETTER_ENTRY_FILE,
  DEFAULT_ENTRY_FILE,
} from '@/features/studio/utils/latexProject';

export const DEFAULT_RESUME_ID = 'draft-resume';

export const DEFAULT_CUSTOM_SECTION_ID = 'custom-section';

export const DEFAULT_SECTION_ORDER: SectionId[] = [
  'personal',
  'links',
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'certifications',
  'achievements',
];

export function createBlankResumeDocument(options?: {
  id?: string;
  title?: string;
  template?: string;
  entryFile?: string;
  fullName?: string;
  email?: string;
  headline?: string;
  phone?: string;
  location?: string;
  summary?: string;
  links?: Array<{ label: string; url: string }>;
}): ResumeDocument {
  const baseDoc: ResumeDocument = {
    id: options?.id?.trim() || DEFAULT_RESUME_ID,
    title: options?.title?.trim() || 'Untitled_Resume',
    template: options?.template || 'classic',
    entryFile: options?.entryFile?.trim() || DEFAULT_ENTRY_FILE,
    folders: ['sections'],
    files: [],
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    sectionLabels: {},
    updatedAt: new Date().toISOString(),
    data: {
      personal: {
        fullName: options?.fullName?.trim() || 'Your Name',
        headline: options?.headline?.trim() || 'Role / Professional Title',
        email: options?.email?.trim() || 'you@example.com',
        phone: options?.phone?.trim() || '',
        location: options?.location?.trim() || '',
        photoUrl: '',
      },
      links: options?.links && options.links.length > 0 ? options.links : [],
      summary:
        options?.summary?.trim() ||
        'Summarize your domain expertise, engineering focus, and measurable achievements in 2 concise lines.',
      education: [
        {
          school: 'University / Institute',
          degree: 'Degree & Major',
          period: '2022 – 2026',
          gpa: '',
        },
      ],
      experience: [
        {
          role: 'Job Title / Role',
          company: 'Company Name',
          period: 'Start – End',
          bullets:
            'Describe a concrete technical deliverable and measurable latency, scale, or user impact.',
        },
      ],
      projects: [
        {
          name: 'Project Name',
          stack: 'Tech Stack',
          link: '',
          bullets: 'Explain the architecture solved and verifiable engineering outcome.',
        },
      ],
      skills: {
        languages: '',
        frameworks: '',
        tools: '',
      },
      certifications: [],
      achievements: [],
      custom: [],
    },
  };

  if (options?.template === 'custom-latex') {
    return {
      ...baseDoc,
      documentKind: 'resume',
      entryFile: options?.entryFile?.trim() || DEFAULT_ENTRY_FILE,
      folders: ['sections'],
      files: [
        {
          path: options?.entryFile?.trim() || DEFAULT_ENTRY_FILE,
          content: buildBlankCustomResumeLatex({
            fullName: baseDoc.data.personal.fullName,
            email: baseDoc.data.personal.email,
          }),
        },
      ],
    };
  }

  if (options?.template === 'custom-cover-letter') {
    return {
      ...baseDoc,
      documentKind: 'cover-letter',
      entryFile: COVER_LETTER_ENTRY_FILE,
      folders: ['sections'],
      files: [
        {
          path: COVER_LETTER_ENTRY_FILE,
          content: buildBlankCustomCoverLetterLatex({
            fullName: baseDoc.data.personal.fullName,
            email: baseDoc.data.personal.email,
          }),
        },
      ],
    };
  }

  const built = buildProjectFilesFromResume(baseDoc);
  return {
    ...baseDoc,
    folders: built.folders,
    files: built.files,
  };
}

export const INITIAL_RESUME_DOCUMENT: ResumeDocument = createBlankResumeDocument();

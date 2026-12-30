import type { DocumentKind, ResumeDocument, SectionId } from '@/features/studio/types/resume';
import {
  buildBlankCustomCoverLetterLatex,
  buildBlankCustomResumeLatex,
  buildBlankMainTexLatex,
  buildProjectFilesFromResume,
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
  documentKind?: DocumentKind;
  entryFile?: string;
  fullName?: string;
  email?: string;
  headline?: string;
  phone?: string;
  location?: string;
  summary?: string;
  links?: Array<{ label: string; url: string }>;
}): ResumeDocument {
  const cleanEntry = options?.entryFile?.trim() || DEFAULT_ENTRY_FILE;
  const cleanTitle = options?.title?.trim() || 'Untitled_Document';
  const requestedTemplate = options?.template || 'blank';

  const baseDoc: ResumeDocument = {
    id: options?.id?.trim() || DEFAULT_RESUME_ID,
    title: cleanTitle,
    documentKind: options?.documentKind || 'document',
    template: requestedTemplate,
    entryFile: cleanEntry,
    folders: [],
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

  if (requestedTemplate === 'blank') {
    return {
      ...baseDoc,
      documentKind: options?.documentKind || 'document',
      entryFile: cleanEntry,
      folders: [],
      files: [
        {
          path: cleanEntry,
          content: buildBlankMainTexLatex({ title: cleanTitle }),
        },
      ],
    };
  }

  if (requestedTemplate === 'custom-latex') {
    return {
      ...baseDoc,
      documentKind: 'resume',
      entryFile: cleanEntry,
      folders: [],
      files: [
        {
          path: cleanEntry,
          content: buildBlankCustomResumeLatex({
            fullName: baseDoc.data.personal.fullName,
            email: baseDoc.data.personal.email,
          }),
        },
      ],
    };
  }

  if (requestedTemplate === 'custom-cover-letter') {
    return {
      ...baseDoc,
      documentKind: 'cover-letter',
      entryFile: cleanEntry,
      folders: [],
      files: [
        {
          path: cleanEntry,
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
    documentKind: options?.documentKind || 'resume',
    folders: built.folders,
    files: built.files,
  };
}

export const INITIAL_RESUME_DOCUMENT: ResumeDocument = createBlankResumeDocument();

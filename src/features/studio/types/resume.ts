export type BuiltinSectionId =
  | 'personal'
  | 'links'
  | 'summary'
  | 'education'
  | 'experience'
  | 'projects'
  | 'skills'
  | 'certifications'
  | 'achievements';

export type CustomSectionKey = `custom:${string}`;

export type SectionId = BuiltinSectionId | CustomSectionKey;

export type TemplateId = string;

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  selectLabel: string;
  description: string;
  entryFile?: string;
  documentKind?: DocumentKind;
  supportsPhoto: boolean;
  hasColor: boolean;
  accentHex: string;
  secondaryHex?: string;
}

export interface ServerTemplateItem {
  id: string;
  name: string;
  description?: string;
  category?: string;
  documentKind?: DocumentKind;
  thumbnailUrl?: string;
  texSource?: string;
  files?: ProjectFile[];
  entryFile?: string;
  folders?: string[];
  accentHex?: string;
  secondaryHex?: string;
  supportsPhoto?: boolean;
  updatedAt?: string;
}

export type ThemeMode = 'light' | 'dark';

export type ExportFormat = 'PDF' | 'DOCX' | 'TEX' | 'ZIP';

export type AutosaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface ProjectFile {
  path: string;
  content: string;
}

export interface ProjectOutlineEntry {
  heading: string;
  filePath: string;
  line: number;
}

export interface PersonalDetails {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  photoUrl: string;
}

export interface LinkItem {
  label: string;
  url: string;
}

export interface EducationItem {
  school: string;
  degree: string;
  period: string;
  gpa: string;
}

export interface ExperienceItem {
  role: string;
  company: string;
  period: string;
  bullets: string;
}

export interface ProjectItem {
  name: string;
  stack: string;
  link: string;
  bullets: string;
}

export interface SkillsGroup {
  languages: string;
  frameworks: string;
  tools: string;
}

export interface CertificationItem {
  name: string;
  issuer: string;
  year: string;
}

export interface AchievementItem {
  title: string;
  detail: string;
}

export interface CustomSectionItem {
  id: string;
  heading: string;
  items: string;
}

export interface ResumeFormValues {
  personal: PersonalDetails;
  links: LinkItem[];
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillsGroup;
  certifications: CertificationItem[];
  achievements: AchievementItem[];
  custom: CustomSectionItem[];
}

export type DocumentKind =
  | 'resume'
  | 'cover-letter'
  | 'research-paper'
  | 'book'
  | 'academic'
  | 'presentation'
  | 'certificate'
  | 'document'
  | (string & {});

export interface ResumeDocument {
  id: string;
  title: string;
  documentKind?: DocumentKind;
  linkedResumeId?: string;
  parentResumeId?: string;
  tailoredForRole?: string;
  template: TemplateId;
  entryFile?: string;
  folders?: string[];
  files?: ProjectFile[];
  sectionOrder: SectionId[];
  sectionLabels: Partial<Record<BuiltinSectionId, string>>;
  data: ResumeFormValues;
  updatedAt: string;
}

export interface AtsCheckItem {
  id: string;
  label?: string;
  passed: boolean;
  message: string;
  pointsAwarded: number;
  maxPoints: number;
}

export interface AtsAnalysis {
  score: number;
  checks: AtsCheckItem[];
  topTip: string;
}

export interface LatexDiagnostic {
  line: number;
  filePath?: string;
  title: string;
  suggestion: string;
  fixedSource: string;
  logSnippet?: string;
}

export interface LatexCompileResult {
  success: boolean;
  durationMs: number;
  compiledAt: string;
  engine?: string;
  log?: string;
  pageCount?: number;
  pdfBase64?: string | null;
  diagnostic: LatexDiagnostic | null;
}

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'success' | 'error' | 'warning';
}

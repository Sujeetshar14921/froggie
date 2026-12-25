export type AtsResumeSourceMode = 'upload' | 'existing';

export type AtsMobileTab = 'inputs' | 'results' | 'recruiter';

export type AtsPreviewMode = 'parsed' | 'recruiter' | 'visual';

export type AtsResultSectionTab = 'all' | 'mistakes' | 'suggestions' | 'keywords' | 'sections';

export type AtsMistakeSeverity = 'critical' | 'warning' | 'info';

export type AtsVerdict = 'strong' | 'moderate' | 'needs-work';

export interface AtsCategoryScore {
  id: string;
  label: string;
  score: number;
  weightPct: number;
  summary: string;
}

export interface AtsMistakeItem {
  id: string;
  severity: AtsMistakeSeverity;
  category:
    | 'Impact & Metrics'
    | 'Keywords & Role Alignment'
    | 'Writing Quality'
    | 'ATS Parsing & Structure';
  section: string;
  title: string;
  description: string;
  whyItMatters: string;
  howToFix: string;
  impactEstimate: string;
}

export interface AtsKeywordDetail {
  term: string;
  status: 'matched' | 'missing' | 'partial' | 'unproven';
  importance: 'must-have' | 'nice-to-have';
  jdFrequency: number;
  matchedIn?: string;
  note?: string;
}

export interface AtsSectionAudit {
  id: string;
  sectionName: string;
  status: 'strong' | 'needs-tuning' | 'missing';
  score: number;
  maxScore: number;
  passedChecks: string[];
  failedChecks: string[];
  aiNote: string;
}

export interface AtsReadabilityMetrics {
  wordCount: number;
  idealWordRange: string;
  bulletCount: number;
  quantifiedBulletPct: number;
  strongVerbPct: number;
  weakVerbsFound: string[];
  fillerPhrasesFound: string[];
  avgBulletWords: number;
  estimatedReadSeconds: number;
}

export interface AtsParsedEntities {
  candidateName: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
  detectedTitle: string;
  detectedSections: string[];
  extractedSkills: string[];
  experienceCount: number;
}

export interface AtsBenchmarkSummary {
  verdict: AtsVerdict;
  verdictLabel: string;
  passLikelihoodLabel: string;
  detectedTargetRole: string;
  aiExecutiveSummary: string;
  topStrengths: string[];
  priorityActions: string[];
}

export interface AtsSuggestion {
  id: string;
  categoryLabel?: string;
  impactLabel: string;
  impactLevel: 'high' | 'medium';
  deltaPoints: number;
  targetSection: 'summary' | 'experience' | 'projects' | 'skills';
  rationale?: string;
  beforeText: string;
  afterText: string;
  highlightTerm: string;
  confirmationLabel: string;
}

export interface AtsSkillGapSummary {
  mustHaveMatched: number;
  mustHaveTotal: number;
  niceToHaveMatched: number;
  niceToHaveTotal: number;
  unprovenCount: number;
  coveragePct: number;
  priorityGaps: string[];
  estimatedGainPts: number;
}

export interface AtsPdfAuditReport {
  estimatedPages: number;
  overflowLinesOnLastPage: number;
  readingOrderRisk: 'safe' | 'moderate' | 'high';
  readingOrderNote: string;
  recommendedFix?: string;
}

export interface AtsComparisonResult {
  overallScore: number;
  benchmark: AtsBenchmarkSummary;
  categories: AtsCategoryScore[];
  mistakes: AtsMistakeItem[];
  keywordDetails: AtsKeywordDetail[];
  matchedKeywords: string[];
  missingKeywords: string[];
  partialKeywords: string[];
  listedNotProven: string[];
  skillGapSummary?: AtsSkillGapSummary;
  pdfAudit?: AtsPdfAuditReport;
  parseWarnings?: string[];
  sectionAudits: AtsSectionAudit[];
  readability: AtsReadabilityMetrics;
  parsedEntities: AtsParsedEntities;
  suggestions: AtsSuggestion[];
  plainTextPreview: string;
  analyzedAt: string;
  engineMeta: {
    mode: 'local-preview' | 'ai-backend';
    label: string;
    endpointContract: string;
  };
}

export interface AtsFormValues {
  resumeId: string;
  jobDescription: string;
}

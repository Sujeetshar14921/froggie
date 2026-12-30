import type { AtsMistakeItem, AtsSuggestion } from '@/features/ats/types';
import type { ResumeDocument } from './resume';

export type AiProvider = 'groq';

export type GroqModelId =
  | 'qwen/qwen3.8-27b'
  | 'openai/gpt-oss-20b'
  | 'openai/gpt-oss-120b'
  | (string & {});

export type AiExecutionMode = 'live' | 'preview';

export type LatexDiagnosticSeverity = 'error' | 'warning';

export interface LatexIssueItem {
  id: string;
  filePath: string;
  line: number;
  severity: LatexDiagnosticSeverity;
  title: string;
  description: string;
  fixLabel: string;
}

export interface FixLatexAiRequest {
  filePath: string;
  latexSource: string;
  issueTitle: string;
  issueDescription: string;
  targetLine?: number;
  model: GroqModelId;
}

export interface FixLatexAiResponse {
  mode: AiExecutionMode;
  provider: AiProvider;
  model: GroqModelId;
  fixedSource: string;
  explanation: string;
  summary: string;
  latencyMs: number;
}

export type AtsAiFixTarget = 'mistake' | 'suggestion' | 'optimize-all' | 'keyword';

export interface FixAtsAiRequest {
  target: AtsAiFixTarget;
  doc: ResumeDocument;
  latexSource: string;
  jobDescription: string;
  mistake?: AtsMistakeItem;
  suggestion?: AtsSuggestion;
  targetKeyword?: string;
  targetKeywordStatus?: 'missing' | 'partial' | 'unproven';
  missingKeywords?: string[];
  model: GroqModelId;
}

export interface FixAtsAiResponse {
  mode: AiExecutionMode;
  provider: AiProvider;
  model: GroqModelId;
  updatedDoc: ResumeDocument;
  updatedLatexSource: string;
  summary: string;
  estimatedDelta: number;
  latencyMs: number;
}

export interface TailorResumeAiRequest {
  sourceDoc: ResumeDocument;
  jobDescription: string;
  targetRole?: string;
  model: GroqModelId;
}

export interface TailorResumeAiResponse {
  mode: AiExecutionMode;
  provider: AiProvider;
  model: GroqModelId;
  tailoredTitle: string;
  targetRole: string;
  tailoredDoc: ResumeDocument;
  changesSummary: string[];
  estimatedScoreLiftPct: number;
  latencyMs: number;
}

export interface GenerateCoverLetterAiRequest {
  sourceDoc: ResumeDocument;
  jobDescription: string;
  targetRole?: string;
  companyName?: string;
  tone?: 'professional' | 'enthusiastic' | 'concise';
  model: GroqModelId;
}

export interface GenerateCoverLetterAiResponse {
  mode: AiExecutionMode;
  provider: AiProvider;
  model: GroqModelId;
  targetRole: string;
  companyName: string;
  salutation: string;
  paragraphs: string[];
  closing: string;
  plainText: string;
  latexSource: string;
  referralMessage: string;
  latencyMs: number;
}

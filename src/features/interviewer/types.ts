import type { GroqModelId } from '@/features/studio/types/ai';
import type { ResumeDocument } from '@/features/studio/types/resume';

export type InterviewDifficulty = 'junior' | 'mid' | 'senior';

export type InterviewChannelMode = 'voice-video' | 'text';

export type InterviewTurnChannel = 'voice' | 'text' | 'system';

export type InterviewSpeaker = 'interviewer' | 'candidate' | 'coach';

export type ProctorViolationType =
  | 'tab-switch'
  | 'window-blur'
  | 'paste-detected'
  | 'excessive-movement'
  | 'face-missing'
  | 'looking-away'
  | 'multiple-faces'
  | 'cheating-shortcut'
  | 'camera-away'
  | 'camera-dark'
  | 'camera-denied';

export interface ProctorEventItem {
  id: string;
  timestamp: string;
  type: ProctorViolationType;
  severity: 'warning' | 'critical';
  message: string;
  deductionPct: number;
}

export interface ParsedInterviewResumeProfile {
  candidateName: string;
  headline: string;
  experienceLevel: string;
  extractedSkills: string[];
  keyProjects: string[];
  experienceHighlights: string[];
  focusAreas: string[];
}

export interface InterviewQuestionItem {
  id: string;
  index: number;
  category: string;
  topic: string;
  prompt: string;
  idealKeyPoints: string[];
  modelAnswer: string;
}

export interface PreparedInterviewPlan {
  resumeProfile: ParsedInterviewResumeProfile;
  openingGreeting: string;
  questions: InterviewQuestionItem[];
}

export interface InterviewTranscriptEntry {
  id: string;
  questionId: string;
  speaker: InterviewSpeaker;
  channel: InterviewTurnChannel;
  text: string;
  timestamp: string;
  scoreOutOf10?: number;
  verdictLabel?: string;
  feedbackNote?: string;
}

export interface InterviewSessionSummary {
  id: string;
  resumeTitle: string;
  targetRole: string;
  difficulty: InterviewDifficulty;
  language?: string;
  completedAt: string;
  overallScorePct: number;
  integrityScorePct: number;
  answeredCount: number;
  coachedCount: number;
  weakTopics: string[];
  transcript: InterviewTranscriptEntry[];
  proctorEvents: ProctorEventItem[];
}

export interface DailyPracticeDay {
  dateIso: string;
  dayShort: string;
  practiced: boolean;
  actionsCount: number;
  interviewsCount: number;
  resumeUpdatesCount: number;
}

export interface GrowthAnalyticsSnapshot {
  updatedAt: string;
  currentStreakDays: number;
  longestStreakDays: number;
  practicedToday: boolean;
  todayActionsCount: number;
  dailyGoalActions: number;
  totalActiveDays?: number;
  totalActionsCount?: number;
  resumeInitialAvgScore: number;
  resumeCurrentAvgScore: number;
  resumeFixesAppliedCount: number;
  interviewSessionsCount: number;
  interviewInitialScorePct: number;
  interviewCurrentAvgPct: number;
  averageIntegrityPct: number;
  last7Days: DailyPracticeDay[];
  activityHistory?: DailyPracticeDay[];
  recentSessions: InterviewSessionSummary[];
}

export interface GenerateInterviewRequest {
  resumeTitle: string;
  resumeCorpus: string;
  targetRole?: string;
  jobDescription?: string;
  difficulty: InterviewDifficulty;
  language?: string;
  languageLabel?: string;
  voiceCountry?: string;
  voiceGender?: 'female' | 'male';
  model: GroqModelId;
  sourceDoc?: ResumeDocument;
}

export interface EvaluateInterviewTurnRequest {
  question: InterviewQuestionItem;
  candidateAnswer: string;
  resumeTitle: string;
  resumeCorpus: string;
  difficulty: InterviewDifficulty;
  wantsTeachOrSkip: boolean;
  language?: string;
  languageLabel?: string;
  voiceCountry?: string;
  voiceGender?: 'female' | 'male';
  conversationHistory?: Array<{ speaker: string; text: string }>;
  nextQuestionPrompt?: string;
  model: GroqModelId;
}

export interface EvaluateInterviewTurnResponse {
  mode: 'live' | 'preview';
  speaker: 'interviewer' | 'coach';
  taughtByAi: boolean;
  scoreOutOf10: number;
  verdictLabel: string;
  spokenFeedback: string;
  writtenBreakdown: string;
  weakTopic?: string;
  followUpQuestion?: string;
  latencyMs: number;
}

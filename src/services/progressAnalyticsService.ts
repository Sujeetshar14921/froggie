import type { GrowthAnalyticsSnapshot, InterviewSessionSummary } from '../types/interviewer';
import type { ResumeDocument } from '../types/resume';
import { apiFetchJson } from './apiClient';

export async function fetchGrowthAnalytics(
  _currentResumes: ResumeDocument[] = [],
): Promise<GrowthAnalyticsSnapshot> {
  return apiFetchJson<GrowthAnalyticsSnapshot>('/api/analytics/growth');
}

export async function recordResumePracticeActivity(
  kind: 'resume-edit' | 'ats-fix',
  _resumes: ResumeDocument[] = [],
): Promise<GrowthAnalyticsSnapshot> {
  return apiFetchJson<GrowthAnalyticsSnapshot>('/api/analytics/practice', {
    method: 'POST',
    body: { kind },
  });
}

export async function saveCompletedInterviewSession(
  session: InterviewSessionSummary,
  _resumes: ResumeDocument[] = [],
): Promise<GrowthAnalyticsSnapshot> {
  return apiFetchJson<GrowthAnalyticsSnapshot>('/api/analytics/sessions', {
    method: 'POST',
    body: session,
  });
}

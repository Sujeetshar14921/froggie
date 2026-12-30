import type { GrowthAnalyticsSnapshot, InterviewSessionSummary } from '@/features/interviewer/types';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { apiFetchJson } from '@/shared/api/apiClient';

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

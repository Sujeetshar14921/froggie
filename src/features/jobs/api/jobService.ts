import type {
  CreateJobPayload,
  JobApplication,
  JobListResponse,
  JobTrackerSummary,
  ScheduleRoundPayload,
  UpdateJobPayload,
  UpdateRoundPayload,
} from '@/features/jobs/types';
import { apiFetchJson } from '@/shared/api/apiClient';

export interface JobMutationResponse {
  job: JobApplication;
  summary: JobTrackerSummary;
}

export async function fetchUserJobs(): Promise<JobListResponse> {
  return apiFetchJson<JobListResponse>('/api/jobs');
}

export async function createUserJobRequest(
  payload: CreateJobPayload,
): Promise<JobMutationResponse> {
  return apiFetchJson<JobMutationResponse>('/api/jobs', {
    method: 'POST',
    body: payload,
  });
}

export async function updateUserJobRequest(
  jobId: string,
  payload: UpdateJobPayload,
): Promise<JobMutationResponse> {
  return apiFetchJson<JobMutationResponse>(`/api/jobs/${encodeURIComponent(jobId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function scheduleJobRoundRequest(
  jobId: string,
  payload: ScheduleRoundPayload,
): Promise<JobMutationResponse> {
  return apiFetchJson<JobMutationResponse>(
    `/api/jobs/${encodeURIComponent(jobId)}/rounds`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function updateJobRoundRequest(
  jobId: string,
  roundId: string,
  payload: UpdateRoundPayload,
): Promise<JobMutationResponse> {
  return apiFetchJson<JobMutationResponse>(
    `/api/jobs/${encodeURIComponent(jobId)}/rounds/${encodeURIComponent(roundId)}`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
}

export async function deleteUserJobRequest(
  jobId: string,
): Promise<{ deletedId: string; summary: JobTrackerSummary }> {
  return apiFetchJson<{ deletedId: string; summary: JobTrackerSummary }>(
    `/api/jobs/${encodeURIComponent(jobId)}`,
    { method: 'DELETE' },
  );
}

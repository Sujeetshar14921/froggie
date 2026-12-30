import { baseApi, normalizeApiError } from '@/shared/api/baseApi';
import type {
  CreateJobPayload,
  JobListResponse,
  JobTrackerSummary,
  ScheduleRoundPayload,
  UpdateJobPayload,
  UpdateRoundPayload,
} from '../types';
import {
  createUserJobRequest,
  deleteUserJobRequest,
  fetchUserJobs,
  scheduleJobRoundRequest,
  updateJobRoundRequest,
  updateUserJobRequest,
  type JobMutationResponse,
} from './jobService';

export const jobsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listJobs: builder.query<JobListResponse, void>({
      async queryFn() {
        try {
          const data = await fetchUserJobs();
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to load job applications.') };
        }
      },
      providesTags: ['Jobs'],
    }),

    createJob: builder.mutation<JobMutationResponse, CreateJobPayload>({
      async queryFn(payload) {
        try {
          const data = await createUserJobRequest(payload);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to save job application.') };
        }
      },
      async onQueryStarted(_payload, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            jobsApi.util.updateQueryData('listJobs', undefined, (draft) => {
              draft.jobs = [data.job, ...draft.jobs.filter((j) => j.id !== data.job.id)];
              draft.summary = data.summary;
            }),
          );
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Jobs', 'GrowthAnalytics'],
    }),

    updateJob: builder.mutation<JobMutationResponse, { jobId: string; patch: UpdateJobPayload }>({
      async queryFn({ jobId, patch }) {
        try {
          const data = await updateUserJobRequest(jobId, patch);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to update job application.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            jobsApi.util.updateQueryData('listJobs', undefined, (draft) => {
              draft.jobs = draft.jobs.map((j) => (j.id === data.job.id ? data.job : j));
              draft.summary = data.summary;
            }),
          );
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Jobs'],
    }),

    addJobRound: builder.mutation<
      JobMutationResponse,
      { jobId: string; round: ScheduleRoundPayload }
    >({
      async queryFn({ jobId, round }) {
        try {
          const data = await scheduleJobRoundRequest(jobId, round);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to schedule interview round.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            jobsApi.util.updateQueryData('listJobs', undefined, (draft) => {
              draft.jobs = draft.jobs.map((j) => (j.id === data.job.id ? data.job : j));
              draft.summary = data.summary;
            }),
          );
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Jobs', 'GrowthAnalytics'],
    }),

    updateJobRound: builder.mutation<
      JobMutationResponse,
      { jobId: string; roundId: string; patch: UpdateRoundPayload }
    >({
      async queryFn({ jobId, roundId, patch }) {
        try {
          const data = await updateJobRoundRequest(jobId, roundId, patch);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to update round status.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            jobsApi.util.updateQueryData('listJobs', undefined, (draft) => {
              draft.jobs = draft.jobs.map((j) => (j.id === data.job.id ? data.job : j));
              draft.summary = data.summary;
            }),
          );
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Jobs'],
    }),

    deleteJob: builder.mutation<{ deletedId: string; summary: JobTrackerSummary }, string>({
      async queryFn(jobId) {
        try {
          const data = await deleteUserJobRequest(jobId);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to delete job application.') };
        }
      },
      async onQueryStarted(jobId, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            jobsApi.util.updateQueryData('listJobs', undefined, (draft) => {
              draft.jobs = draft.jobs.filter((j) => j.id !== jobId);
              draft.summary = data.summary;
            }),
          );
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Jobs'],
    }),
  }),
});

export const {
  useListJobsQuery,
  useCreateJobMutation,
  useUpdateJobMutation,
  useAddJobRoundMutation,
  useUpdateJobRoundMutation,
  useDeleteJobMutation,
} = jobsApi;

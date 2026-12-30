import type {
  GrowthAnalyticsSnapshot,
  InterviewSessionSummary,
} from '@/features/interviewer/types';
import { baseApi, normalizeApiError } from '@/shared/api/baseApi';
import {
  fetchGrowthAnalytics,
  recordResumePracticeActivity,
  saveCompletedInterviewSession,
} from './progressAnalyticsService';

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getGrowthAnalytics: builder.query<GrowthAnalyticsSnapshot, void>({
      async queryFn() {
        try {
          const data = await fetchGrowthAnalytics();
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to compute growth analytics.') };
        }
      },
      providesTags: ['GrowthAnalytics'],
    }),

    recordPracticeActivity: builder.mutation<GrowthAnalyticsSnapshot, 'resume-edit' | 'ats-fix'>({
      async queryFn(kind) {
        try {
          const data = await recordResumePracticeActivity(kind);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to record daily practice.') };
        }
      },
      async onQueryStarted(_kind, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(analyticsApi.util.upsertQueryData('getGrowthAnalytics', undefined, data));
        } catch {
          // Ignore error
        }
      },
    }),

    recordInterviewSession: builder.mutation<GrowthAnalyticsSnapshot, InterviewSessionSummary>({
      async queryFn(session) {
        try {
          const data = await saveCompletedInterviewSession(session);
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to save interview session analytics.') };
        }
      },
      async onQueryStarted(_session, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(analyticsApi.util.upsertQueryData('getGrowthAnalytics', undefined, data));
        } catch {
          // Ignore error
        }
      },
    }),
  }),
});

export const {
  useGetGrowthAnalyticsQuery,
  useRecordPracticeActivityMutation,
  useRecordInterviewSessionMutation,
} = analyticsApi;

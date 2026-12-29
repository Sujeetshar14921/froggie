import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';
import {
  createUserJobRequest,
  deleteUserJobRequest,
  fetchUserJobs,
  scheduleJobRoundRequest,
  updateJobRoundRequest,
  updateUserJobRequest,
  type JobMutationResponse,
} from '../../services/jobService';
import {
  fetchGrowthAnalytics,
  recordResumePracticeActivity,
  saveCompletedInterviewSession,
} from '../../services/progressAnalyticsService';
import type {
  CreateJobPayload,
  JobListResponse,
  JobTrackerSummary,
  ScheduleRoundPayload,
  UpdateJobPayload,
  UpdateRoundPayload,
} from '../../types/job';
import {
  createCoverLetterDocInCache,
  createCustomResumeDocInCache,
  createResumeFromServerTemplateInCache,
  createResumeInCache,
  deleteResumeFromCache,
  duplicateResumeInCache,
  fetchAllResumes,
  fetchResumeFromCache,
  importLatexZipInCache,
  persistResumeToCache,
  runLatexCompilation,
  saveResumeVersionInCache,
} from '../../services/resumeStorageService';
import { fetchServerTemplates } from '../../services/templateService';
import type {
  GrowthAnalyticsSnapshot,
  InterviewSessionSummary,
} from '../../types/interviewer';
import type {
  ExportFormat,
  LatexCompileResult,
  ProjectFile,
  ResumeDocument,
  ServerTemplateItem,
  TemplateId,
} from '../../types/resume';
import { performResumeExport } from '../../utils/exportResume';

export interface ResumeApiError {
  status: number;
  message: string;
}

export interface CompileLatexArgs {
  source: string;
  files?: ProjectFile[];
  template: TemplateId;
  entryFile?: string;
  returnPdf?: boolean;
}

export interface ExportResumeArgs {
  format: ExportFormat;
  doc: ResumeDocument;
  latexSource: string;
}

export interface ExportResumeResult {
  filename: string;
  format: ExportFormat;
}

function normalizeErr(err: unknown, fallback: string): ResumeApiError {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status) || 500
      : 500;
  return {
    status,
    message: err instanceof Error ? err.message : fallback,
  };
}

export const resumeApi = createApi({
  reducerPath: 'resumeApi',
  baseQuery: fakeBaseQuery<ResumeApiError>(),
  tagTypes: [
    'Resume',
    'ResumeList',
    'LatexCompile',
    'AtsMatch',
    'ServerTemplates',
    'GrowthAnalytics',
    'Jobs',
  ],
  keepUnusedDataFor: 1800,
  refetchOnMountOrArgChange: false,
  refetchOnFocus: false,
  refetchOnReconnect: false,
  endpoints: (builder) => ({
    listServerTemplates: builder.query<ServerTemplateItem[], void>({
      async queryFn() {
        try {
          const data = await fetchServerTemplates();
          return { data };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to load templates from server.') };
        }
      },
      providesTags: ['ServerTemplates'],
    }),

    listResumes: builder.query<ResumeDocument[], void>({
      async queryFn() {
        try {
          const data = await fetchAllResumes();
          return { data };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to load saved resumes.') };
        }
      },
      providesTags: ['ResumeList'],
    }),

    getResume: builder.query<ResumeDocument, string>({
      async queryFn(resumeId) {
        try {
          const data = await fetchResumeFromCache(resumeId);
          return { data };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to load resume.') };
        }
      },
      providesTags: (_result, _error, resumeId) => [{ type: 'Resume', id: resumeId }],
    }),

    saveResume: builder.mutation<ResumeDocument, ResumeDocument>({
      async queryFn(doc) {
        try {
          const saved = await persistResumeToCache(doc);
          return { data: saved };
        } catch (err) {
          return { error: normalizeErr(err, 'Failed to save resume changes.') };
        }
      },
      async onQueryStarted(doc, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          resumeApi.util.updateQueryData('getResume', doc.id, () => doc),
        );
        const listPatch = dispatch(
          resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
            const idx = draft.findIndex((item) => item.id === doc.id);
            if (idx >= 0) {
              draft[idx] = doc;
            }
          }),
        );
        try {
          const { data: saved } = await queryFulfilled;
          dispatch(resumeApi.util.updateQueryData('getResume', saved.id, () => saved));
        } catch {
          patchResult.undo();
          listPatch.undo();
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    createResume: builder.mutation<ResumeDocument, { title: string; template: TemplateId }>({
      async queryFn(payload) {
        try {
          const created = await createResumeInCache(payload);
          return { data: created };
        } catch (err) {
          return { error: normalizeErr(err, 'Failed to create resume.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(created);
            }),
          );
          dispatch(resumeApi.util.upsertQueryData('getResume', created.id, created));
        } catch {
          // Mutation failed cleanly
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    createResumeFromServerTemplate: builder.mutation<
      ResumeDocument,
      { template: ServerTemplateItem; title?: string }
    >({
      async queryFn(payload) {
        try {
          const created = await createResumeFromServerTemplateInCache(payload);
          return { data: created };
        } catch (err) {
          return { error: normalizeErr(err, 'Failed to create resume from server template.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(created);
            }),
          );
          dispatch(resumeApi.util.upsertQueryData('getResume', created.id, created));
        } catch {
          // Handled via mutation error state
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    createCoverLetterDoc: builder.mutation<
      ResumeDocument,
      { title: string; latexSource: string; linkedResumeId?: string; template?: TemplateId }
    >({
      async queryFn(payload) {
        try {
          const created = await createCoverLetterDocInCache(payload);
          return { data: created };
        } catch (err) {
          return { error: normalizeErr(err, 'Failed to create cover letter document.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(created);
            }),
          );
          dispatch(resumeApi.util.upsertQueryData('getResume', created.id, created));
        } catch {
          // No-op on failure
        }
      },
    }),

    createCustomResumeDoc: builder.mutation<ResumeDocument, ResumeDocument>({
      async queryFn(doc) {
        try {
          const created = await createCustomResumeDocInCache(doc);
          return { data: created };
        } catch (err) {
          return { error: normalizeErr(err, 'Failed to save tailored resume copy.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              const filtered = draft.filter((d) => d.id !== created.id);
              return [created, ...filtered];
            }),
          );
          dispatch(resumeApi.util.upsertQueryData('getResume', created.id, created));
        } catch {
          // Handled via error UI
        }
      },
    }),

    importLatexZip: builder.mutation<ResumeDocument, File>({
      async queryFn(file, api) {
        try {
          const created = await importLatexZipInCache(file);
          api.dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              const filtered = draft.filter((d) => d.id !== created.id);
              return [created, ...filtered];
            }),
          );
          api.dispatch(resumeApi.util.upsertQueryData('getResume', created.id, created));
          return { data: created };
        } catch (err) {
          return { error: normalizeErr(err, 'Failed to import LaTeX .zip archive.') };
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    duplicateResume: builder.mutation<ResumeDocument, string>({
      async queryFn(sourceId) {
        try {
          const copy = await duplicateResumeInCache(sourceId);
          return { data: copy };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to duplicate resume.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: copy } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(copy);
            }),
          );
          dispatch(resumeApi.util.upsertQueryData('getResume', copy.id, copy));
        } catch {
          // Handled by caller toast
        }
      },
    }),

    saveResumeVersion: builder.mutation<ResumeDocument, string>({
      async queryFn(sourceId) {
        try {
          const version = await saveResumeVersionInCache(sourceId);
          return { data: version };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to save resume version snapshot.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: version } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(version);
            }),
          );
          dispatch(resumeApi.util.upsertQueryData('getResume', version.id, version));
        } catch {
          // Handled by caller toast
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    deleteResume: builder.mutation<string[], string>({
      async queryFn(resumeId) {
        try {
          const remainingIds = await deleteResumeFromCache(resumeId);
          return { data: remainingIds };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to delete resume.') };
        }
      },
      async onQueryStarted(resumeId, { dispatch, queryFulfilled }) {
        const listPatch = dispatch(
          resumeApi.util.updateQueryData('listResumes', undefined, (draft) =>
            draft.filter((item) => item.id !== resumeId),
          ),
        );
        try {
          await queryFulfilled;
        } catch {
          listPatch.undo();
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    compileLatex: builder.query<LatexCompileResult, CompileLatexArgs>({
      async queryFn({ source, files, entryFile, returnPdf = true }) {
        try {
          const compiled = await runLatexCompilation(source, entryFile, files, returnPdf);
          return { data: compiled };
        } catch (err) {
          return { error: normalizeErr(err, 'LaTeX compilation check failed.') };
        }
      },
      providesTags: ['LatexCompile'],
    }),

    exportResume: builder.mutation<ExportResumeResult, ExportResumeArgs>({
      async queryFn({ format, doc, latexSource }) {
        try {
          const filename = await performResumeExport(format, doc, latexSource);
          return {
            data: {
              filename,
              format,
            },
          };
        } catch (err) {
          return { error: normalizeErr(err, `Failed to export resume as ${format}.`) };
        }
      },
    }),

    getGrowthAnalytics: builder.query<GrowthAnalyticsSnapshot, void>({
      async queryFn() {
        try {
          const data = await fetchGrowthAnalytics();
          return { data };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to compute growth analytics.') };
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
          return { error: normalizeErr(err, 'Unable to record daily practice.') };
        }
      },
      async onQueryStarted(_kind, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(resumeApi.util.upsertQueryData('getGrowthAnalytics', undefined, data));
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
          return { error: normalizeErr(err, 'Unable to save interview session analytics.') };
        }
      },
      async onQueryStarted(_session, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(resumeApi.util.upsertQueryData('getGrowthAnalytics', undefined, data));
        } catch {
          // Ignore error
        }
      },
    }),

    listJobs: builder.query<JobListResponse, void>({
      async queryFn() {
        try {
          const data = await fetchUserJobs();
          return { data };
        } catch (err) {
          return { error: normalizeErr(err, 'Unable to load job applications.') };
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
          return { error: normalizeErr(err, 'Unable to save job application.') };
        }
      },
      async onQueryStarted(_payload, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listJobs', undefined, (draft) => {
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
          return { error: normalizeErr(err, 'Unable to update job application.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listJobs', undefined, (draft) => {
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
          return { error: normalizeErr(err, 'Unable to schedule interview round.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listJobs', undefined, (draft) => {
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
          return { error: normalizeErr(err, 'Unable to update round status.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listJobs', undefined, (draft) => {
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
          return { error: normalizeErr(err, 'Unable to delete job application.') };
        }
      },
      async onQueryStarted(jobId, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            resumeApi.util.updateQueryData('listJobs', undefined, (draft) => {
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
  useListServerTemplatesQuery,
  useListResumesQuery,
  useGetResumeQuery,
  useSaveResumeMutation,
  useCreateResumeMutation,
  useCreateResumeFromServerTemplateMutation,
  useCreateCoverLetterDocMutation,
  useCreateCustomResumeDocMutation,
  useImportLatexZipMutation,
  useDuplicateResumeMutation,
  useSaveResumeVersionMutation,
  useDeleteResumeMutation,
  useLazyCompileLatexQuery,
  useExportResumeMutation,
  useGetGrowthAnalyticsQuery,
  useRecordPracticeActivityMutation,
  useRecordInterviewSessionMutation,
  useListJobsQuery,
  useCreateJobMutation,
  useUpdateJobMutation,
  useAddJobRoundMutation,
  useUpdateJobRoundMutation,
  useDeleteJobMutation,
} = resumeApi;

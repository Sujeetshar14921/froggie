import type { FixLatexAiRequest, FixLatexAiResponse } from '@/features/studio/types/ai';
import type {
  DocumentKind,
  ExportFormat,
  LatexCompileResult,
  ProjectFile,
  ResumeDocument,
  ServerTemplateItem,
  TemplateId,
} from '@/features/studio/types/resume';
import { performResumeExport } from '@/features/studio/utils/exportResume';
import { baseApi, normalizeApiError } from '@/shared/api/baseApi';
import { requestAiLatexFix } from './latexAiService';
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
} from './resumeStorageService';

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

export const studioApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listResumes: builder.query<ResumeDocument[], void>({
      async queryFn() {
        try {
          const data = await fetchAllResumes();
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to load saved resumes.') };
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
          return { error: normalizeApiError(err, 'Unable to load resume.') };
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
          return { error: normalizeApiError(err, 'Failed to save resume changes.') };
        }
      },
      async onQueryStarted(doc, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          studioApi.util.updateQueryData('getResume', doc.id, () => doc),
        );
        const listPatch = dispatch(
          studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
            const idx = draft.findIndex((item) => item.id === doc.id);
            if (idx >= 0) {
              draft[idx] = doc;
            }
          }),
        );
        try {
          const { data: saved } = await queryFulfilled;
          dispatch(studioApi.util.updateQueryData('getResume', saved.id, () => saved));
        } catch {
          patchResult.undo();
          listPatch.undo();
        }
      },
      invalidatesTags: ['GrowthAnalytics'],
    }),

    createResume: builder.mutation<
      ResumeDocument,
      { title: string; template?: TemplateId; documentKind?: DocumentKind }
    >({
      async queryFn(payload) {
        try {
          const created = await createResumeInCache(payload);
          return { data: created };
        } catch (err) {
          return { error: normalizeApiError(err, 'Failed to create resume.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(created);
            }),
          );
          dispatch(studioApi.util.upsertQueryData('getResume', created.id, created));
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
          return { error: normalizeApiError(err, 'Failed to create resume from server template.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(created);
            }),
          );
          dispatch(studioApi.util.upsertQueryData('getResume', created.id, created));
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
          return { error: normalizeApiError(err, 'Failed to create cover letter document.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(created);
            }),
          );
          dispatch(studioApi.util.upsertQueryData('getResume', created.id, created));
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
          return { error: normalizeApiError(err, 'Failed to save tailored resume copy.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: created } = await queryFulfilled;
          dispatch(
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              const filtered = draft.filter((d) => d.id !== created.id);
              return [created, ...filtered];
            }),
          );
          dispatch(studioApi.util.upsertQueryData('getResume', created.id, created));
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
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              const filtered = draft.filter((d) => d.id !== created.id);
              return [created, ...filtered];
            }),
          );
          api.dispatch(studioApi.util.upsertQueryData('getResume', created.id, created));
          return { data: created };
        } catch (err) {
          return { error: normalizeApiError(err, 'Failed to import LaTeX .zip archive.') };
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
          return { error: normalizeApiError(err, 'Unable to duplicate resume.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: copy } = await queryFulfilled;
          dispatch(
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(copy);
            }),
          );
          dispatch(studioApi.util.upsertQueryData('getResume', copy.id, copy));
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
          return { error: normalizeApiError(err, 'Unable to save resume version snapshot.') };
        }
      },
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data: version } = await queryFulfilled;
          dispatch(
            studioApi.util.updateQueryData('listResumes', undefined, (draft) => {
              draft.unshift(version);
            }),
          );
          dispatch(studioApi.util.upsertQueryData('getResume', version.id, version));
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
          return { error: normalizeApiError(err, 'Unable to delete resume.') };
        }
      },
      async onQueryStarted(resumeId, { dispatch, queryFulfilled }) {
        const listPatch = dispatch(
          studioApi.util.updateQueryData('listResumes', undefined, (draft) =>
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
          return { error: normalizeApiError(err, 'LaTeX compilation check failed.') };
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
          return { error: normalizeApiError(err, `Failed to export resume as ${format}.`) };
        }
      },
    }),

    fixLatexWithAi: builder.mutation<FixLatexAiResponse, FixLatexAiRequest>({
      async queryFn(payload) {
        try {
          const data = await requestAiLatexFix(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to fix LaTeX with AI.',
            },
          };
        }
      },
    }),
  }),
});

export const {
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
  useFixLatexWithAiMutation,
} = studioApi;
